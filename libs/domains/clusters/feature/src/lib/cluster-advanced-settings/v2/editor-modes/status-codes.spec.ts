import { ENTER_A_VALUE } from '../setting-codec'
import { STATUS_CODES, TYPING_BUDGET_MS, modeRow, validationTime } from './mode-fixtures'
import { COMMENT_ERROR, statusCodesMode } from './status-codes'

const valid = (status: string) => ({ errors: [], status })
const notAStatusCode = (code: string) => `${code} is not a status code. Expected a number from 100 to 599, such as 503.`

describe('statusCodesMode', () => {
  const mode = statusCodesMode(modeRow(STATUS_CODES, '502, 503,504'))

  it('opens the saved codes one per line', () => {
    expect(mode.initialText('502, 503,504')).toBe('502\n503\n504')
    expect(mode.initialText(null)).toBe('')
  })

  it('splits on line breaks, commas, spaces and semicolons, and writes back comma-joined in order', () => {
    expect(mode.validate('502, 503 504')).toEqual(valid('3 status codes'))
    expect(mode.toValue('502, 503 504')).toBe('502,503,504')
    expect(mode.validate('504\n502;503,404')).toEqual(valid('4 status codes'))
    expect(mode.toValue('504\n502;503,404')).toBe('504,502,503,404')
    expect(mode.validate('503')).toEqual(valid('1 status code'))
  })

  it('cleans a BOM, CRLF, tabs and empty lines', () => {
    const text = `${String.fromCharCode(0xfeff)}502\r\n\r\n\t503\t\r\n\n`
    expect(mode.validate(text)).toEqual(valid('2 status codes'))
    expect(mode.toValue(text)).toBe('502,503')
  })

  it('counts and removes duplicates', () => {
    expect(mode.validate('502\n503\n502\n504\n404')).toEqual(valid('4 status codes, 1 duplicate will be removed'))
    expect(mode.validate('502 502 502 503')).toEqual(valid('2 status codes, 2 duplicates will be removed'))
    expect(mode.toValue('502\n503\n502')).toBe('502,503')
  })

  it('names the line of a number that is not a status code', () => {
    expect(mode.validate('502\n503\n6000')).toEqual({
      errors: [{ line: 3, message: notAStatusCode('6000') }],
      status: '1 error to fix',
    })
    expect(mode.validate('99\n100\n599\n600\n5xx\n-1').errors).toEqual([
      { line: 1, message: notAStatusCode('99') },
      { line: 4, message: notAStatusCode('600') },
      { line: 5, message: notAStatusCode('"5xx"') },
      { line: 6, message: notAStatusCode('"-1"') },
    ])
  })

  it('refuses a status code written with a leading zero', () => {
    expect(mode.validate('0502\n503\n00503')).toEqual({
      errors: [
        { line: 1, message: notAStatusCode('0502') },
        { line: 3, message: notAStatusCode('00503') },
      ],
      status: '2 errors to fix',
    })
  })

  it('shortens a long pasted word or number in the error', () => {
    const shortened = `${'5'.repeat(20)}…`
    expect(mode.validate('5'.repeat(40)).errors).toEqual([{ line: 1, message: notAStatusCode(shortened) }])
    expect(mode.validate('x'.repeat(40)).errors).toEqual([{ line: 1, message: notAStatusCode(`"${'x'.repeat(20)}…"`) }])
  })

  it('names the first mistake of a line only', () => {
    expect(mode.validate('6000 7000\n8000')).toEqual({
      errors: [
        { line: 1, message: notAStatusCode('6000') },
        { line: 2, message: notAStatusCode('8000') },
      ],
      status: '2 errors to fix',
    })
  })

  it('refuses a # comment on its line', () => {
    expect(mode.validate('502\n503 # bad gateway').errors).toEqual([{ line: 2, message: COMMENT_ERROR }])
  })

  it("narrows the range to the definition's min and max", () => {
    const narrow = statusCodesMode(modeRow({ ...STATUS_CODES, min: 500, max: 502 }))
    expect(narrow.validate('500\n503').errors).toEqual([
      { line: 2, message: '503 is not accepted here. Expected a number from 500 to 502, such as 500.' },
    ])
    expect(narrow.validate('700').errors[0].message).toBe(
      '700 is not a status code. Expected a number from 500 to 502, such as 500.'
    )
    const unbounded = statusCodesMode(modeRow({ ...STATUS_CODES, min: null, max: null }))
    expect(unbounded.validate('600').errors[0].message).toBe(notAStatusCode('600'))
  })

  describe('an empty text', () => {
    it('is "Empty" and unsets a setting that can be unset', () => {
      expect(mode.validate('\n \n')).toEqual(valid('Empty'))
      expect(mode.toValue('\n \n')).toBeNull()
    })

    it('stays "" when "" is saved', () => {
      expect(statusCodesMode(modeRow(STATUS_CODES, '')).toValue('')).toBe('')
    })

    it('asks for a value on a setting that can not be unset', () => {
      const required = statusCodesMode(modeRow({ ...STATUS_CODES, can_be_unset: false }, '502'))
      expect(required.validate('')).toEqual({ errors: [{ line: 1, message: ENTER_A_VALUE }], status: '1 error to fix' })
    })
  })

  it('gives back the saved value when nothing changed', () => {
    for (const saved of ['502, 503,504', '502,503']) {
      expect(mode.isSame(mode.toValue(mode.initialText(saved)), saved)).toBe(true)
    }
    expect(mode.isSame(mode.toValue('503\n502'), '502,503')).toBe(false)
  })

  it('validates several hundred lines while the person types', () => {
    const text = Array.from({ length: 600 }, (_, index) => `${100 + (index % 500)}, ${599 - (index % 500)}`).join('\n')
    expect(mode.validate(text).errors).toEqual([])
    expect(validationTime(() => mode.validate(text))).toBeLessThan(TYPING_BUDGET_MS)
  })
})
