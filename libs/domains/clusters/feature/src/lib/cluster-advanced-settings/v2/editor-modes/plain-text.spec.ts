import { ENTER_A_VALUE } from '../setting-codec'
import { type DraftRow, draftsReducer } from '../setting-drafts'
import { LONG_TEXT, NO_DEFAULT, modeRow } from './mode-fixtures'
import { plainTextMode } from './plain-text'

const COREFILE = 'example.org {\r\n\tforward . 10.0.0.1\r\n\r\n    log\r\n}'

describe('plainTextMode', () => {
  const mode = plainTextMode(modeRow(LONG_TEXT, COREFILE))

  it('counts the lines', () => {
    expect(mode.validate('location /health {')).toEqual({ errors: [], status: '1 line' })
    expect(mode.validate(Array.from({ length: 14 }, (_, index) => `line ${index}`).join('\n'))).toEqual({
      errors: [],
      status: '14 lines',
    })
    expect(mode.validate(COREFILE).status).toBe('5 lines')
  })

  it('opens the saved text as it is', () => {
    expect(mode.initialText(COREFILE)).toBe(COREFILE)
    expect(mode.initialText(null)).toBe('')
  })

  it('sends a changed text as typed, with CRLF line breaks turned into LF', () => {
    const typed = `${COREFILE}\r\n  `
    expect(mode.toValue(typed)).toBe('example.org {\n\tforward . 10.0.0.1\n\n    log\n}\n  ')
    expect(mode.toValue('  ')).toBe('  ')
  })

  it('turns a lone CR line break into LF in a changed text', () => {
    expect(mode.toValue('example.org {\r\tlog\r\n}\r')).toBe('example.org {\n\tlog\n}\n')
  })

  describe('an empty text', () => {
    it('is "Empty" and unsets a setting that can be unset', () => {
      expect(mode.validate('')).toEqual({ errors: [], status: 'Empty' })
      expect(mode.toValue('')).toBeNull()
    })

    it('is "" when "" is saved, or the only default of a setting that can not be unset', () => {
      expect(plainTextMode(modeRow(LONG_TEXT, '')).toValue('')).toBe('')
      const fallsBackToEmpty = modeRow({ ...LONG_TEXT, can_be_unset: false }, 'a', {
        known: true,
        value: '',
        uncertain: false,
      })
      expect(plainTextMode(fallsBackToEmpty).validate('')).toEqual({ errors: [], status: 'Empty' })
      expect(plainTextMode(fallsBackToEmpty).toValue('')).toBe('')
    })

    it('asks for a value on a setting that can not be unset', () => {
      const required = plainTextMode(modeRow({ ...LONG_TEXT, can_be_unset: false }, 'a'))
      expect(required.validate('')).toEqual({ errors: [{ line: 1, message: ENTER_A_VALUE }], status: '1 error to fix' })
      expect(required.toValue('')).toBeNull()
    })
  })

  describe('from the editor to the draft', () => {
    const definition = { ...modeRow(LONG_TEXT).definition, key: 'dns.coredns.extra_config' }
    const row: DraftRow = { key: definition.key, saved: COREFILE, default: NO_DEFAULT, definition }
    const confirmed = (text: string) => draftsReducer({}, { type: 'edit', row, input: { type: 'text', text } })

    it('leaves no draft for a saved CRLF text opened and confirmed untouched', () => {
      const opened = mode.initialText(COREFILE)
      expect(opened).toBe(COREFILE)
      expect(confirmed(opened)).toEqual({})
    })

    it('drafts the LF text once the text changed', () => {
      const value = mode.toValue(`${COREFILE}\r\n`)
      expect(mode.isSame(value, COREFILE)).toBe(false)
      expect(confirmed(value as string)[row.key].parsed).toEqual({
        ok: true,
        value: `${COREFILE.replace(/\r\n/g, '\n')}\n`,
      })
    })
  })
})
