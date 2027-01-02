import { SETTINGS_JSON_LANGUAGE } from '@qovery/shared/ui'
import { ENTER_A_VALUE } from '../setting-codec'
import { VALID_JSON, jsonTextMode } from './json-text'
import { LOG_FORMAT, TYPING_BUDGET_MS, modeRow, validationTime } from './mode-fixtures'

const LOG_LINE = '{\n  "path": "%REQ(:PATH)%",\n  "code": "%RESPONSE_CODE%"\n}'
const VALID = { errors: [], status: VALID_JSON }

describe('jsonTextMode', () => {
  const mode = jsonTextMode(modeRow(LOG_FORMAT, LOG_LINE))

  it("uses the settings' JSON language, never Monaco's own json", () => {
    expect(mode.language).toBe(SETTINGS_JSON_LANGUAGE)
    expect(mode.language).not.toBe('json')
  })

  it('accepts a JSON object', () => {
    expect(mode.validate(LOG_LINE)).toEqual(VALID)
  })

  describe("the engine's tolerance: a value the engine deploys is never refused", () => {
    it('unwraps a value saved as a quoted JSON string', () => {
      expect(mode.validate(JSON.stringify('{"path": "%REQ(:PATH)%"}'))).toEqual(VALID)
    })

    it('drops double quotes around the object', () => {
      expect(mode.validate('"{"path": "%REQ(:PATH)%"}"')).toEqual(VALID)
    })

    it('drops several pairs of double quotes, as the engine does', () => {
      expect(mode.validate('""{"path": "%REQ(:PATH)%"}""')).toEqual(VALID)
    })

    it('keeps a quote with no match at the other end, as the engine does', () => {
      expect(mode.validate('"{"path": "%REQ(:PATH)%"}""')).toEqual({
        errors: [{ line: 1, message: 'Column 26: this text has no closing ". Add " at its end.' }],
        status: '1 error to fix',
      })
      expect(mode.validate('""{"path": "%REQ(:PATH)%"}"').errors).toHaveLength(1)
    })

    it('keeps quotes that are not at the very ends, as the engine does', () => {
      expect(mode.validate(' "{"path": "%REQ(:PATH)%"}"').errors).toHaveLength(1)
    })

    it('reads raw line breaks and tabs inside a text as spaces', () => {
      expect(mode.validate('{"path": "%REQ(:PATH)%\n%RESPONSE_CODE%\t"}')).toEqual(VALID)
    })

    it('names the line of a quoted string that holds a mistake', () => {
      expect(mode.validate(`\n${JSON.stringify('{"path": "a",}')}`)).toEqual({
        errors: [{ line: 2, message: 'Trailing comma before }. Remove it.' }],
        status: '1 error to fix',
      })
    })
  })

  it('names each mistake with its line and column', () => {
    const text = ['{', "  'path': 'a',", '  // the code', '  "code": "b",', '}'].join('\n')
    expect(mode.validate(text)).toEqual({
      errors: [
        { line: 2, message: 'Column 3: single quotes are not JSON. Use double quotes.' },
        { line: 3, message: 'Column 3: comments are not JSON. Remove the comment.' },
        { line: 4, message: 'Column 14: trailing comma before }. Remove it.' },
      ],
      status: '3 errors to fix',
    })
    expect(mode.validate('{\n  "path": [1,\n}').errors).toEqual([
      { line: 2, message: 'Column 11: this [ is never closed. Add ] after its last entry.' },
    ])
  })

  it('refuses a key that is twice', () => {
    const text = ['{', '  "path": "a",', '  "code": "b",', '  "path": "c"', '}'].join('\n')
    expect(mode.validate(text)).toEqual({
      errors: [{ line: 4, message: '"path" is twice; the first value would be lost' }],
      status: '1 error to fix',
    })
  })

  it('refuses JSON that is not an object', () => {
    expect(mode.validate('\n["%REQ(:PATH)%"]').errors).toEqual([
      { line: 2, message: 'The log format is a JSON object. Start it with { and end it with }.' },
    ])
  })

  it('sends the text as typed', () => {
    const typed = '{ "path":"%REQ(:PATH)%" }\r\n'
    expect(mode.toValue(typed)).toBe(typed)
  })

  describe('an empty text', () => {
    it('is "Empty" and unsets a setting that can be unset', () => {
      expect(mode.validate(' \n\t ')).toEqual({ errors: [], status: 'Empty' })
      expect(mode.toValue(' \n\t ')).toBeNull()
    })

    it('stays "" when "" is saved', () => {
      expect(jsonTextMode(modeRow(LOG_FORMAT, '')).toValue('  ')).toBe('')
    })

    it('asks for a value on a setting that can not be unset', () => {
      const required = jsonTextMode(modeRow({ ...LOG_FORMAT, can_be_unset: false }, LOG_LINE))
      expect(required.validate('')).toEqual({ errors: [{ line: 1, message: ENTER_A_VALUE }], status: '1 error to fix' })
    })
  })

  it('takes a reformatted or reordered object for the same value', () => {
    const reordered = '{"code":"%RESPONSE_CODE%","path":"%REQ(:PATH)%"}'
    expect(mode.isSame(mode.toValue(reordered), LOG_LINE)).toBe(true)
    expect(mode.isSame(mode.toValue('{"path":"%REQ(:PATH)%"}'), LOG_LINE)).toBe(false)
  })

  it('compares deeply nested objects without overflowing the stack', () => {
    const depth = 20_000
    const nested = (leaf: string, space = '') =>
      `{"a":${space}${'['.repeat(depth)}"${leaf}"${']'.repeat(depth)},${space}"b":${space}1}`

    expect(() => mode.isSame(nested('x'), nested('x', ' '))).not.toThrow()
    expect(mode.isSame(nested('x'), nested('x', ' '))).toBe(true)
    expect(mode.isSame(nested('x'), nested('y', ' '))).toBe(false)
  })

  it('refuses a number too large to read, so it never passes for null', () => {
    expect(mode.validate('{"size": 1e400}').errors).toEqual([
      { line: 1, message: 'Column 10: 1e400 is too large a number. Write a smaller one, such as 503.' },
    ])
    expect(mode.isSame('{"size": 1e400}', '{"size": null}')).toBe(false)
  })

  it('validates several hundred lines while the person types', () => {
    const fields = Array.from({ length: 600 }, (_, index) => `  "field_${index}": "%REQ(X-HEADER-${index})%"`)
    const text = `{\n${fields.join(',\n')}\n}`
    expect(mode.validate(text)).toEqual(VALID)
    expect(validationTime(() => mode.validate(text))).toBeLessThan(TYPING_BUDGET_MS)
  })
})
