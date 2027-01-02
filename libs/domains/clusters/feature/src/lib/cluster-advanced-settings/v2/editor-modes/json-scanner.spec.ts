import { scanJson } from './json-scanner'
import { TYPING_BUDGET_MS, validationTime } from './mode-fixtures'

const lines = (...textLines: string[]) => textLines.join('\n')

describe('scanJson', () => {
  it('reads a valid object, nested values included', () => {
    expect(scanJson('{"a": "b", "n": -1.5e3, "list": [1, true, null], "o": {"x": "\\"y\\" \\u00e9"}}')).toEqual({
      problems: [],
      value: { a: 'b', n: -1500, list: [1, true, null], o: { x: '"y" é' } },
    })
  })

  it('reads raw line breaks and tabs inside a text as spaces', () => {
    expect(scanJson('{"a": "one\ntwo\r\nthree\tfour"}')).toEqual({ problems: [], value: { a: 'one two  three four' } })
  })

  it('keeps a `__proto__` key as an own key', () => {
    const { value } = scanJson('{"__proto__": "x"}')
    expect(Object.keys(value as object)).toEqual(['__proto__'])
    expect(Object.getPrototypeOf(value)).toBe(Object.prototype)
  })

  it('names a trailing comma in an object and in a list, at the comma', () => {
    expect(scanJson(lines('{', '  "a": "b",', '}')).problems).toEqual([
      { line: 2, column: 11, message: 'trailing comma before }. Remove it.' },
    ])
    expect(scanJson('{"a": [1, 2,]}').problems).toEqual([
      { line: 1, column: 12, message: 'trailing comma before ]. Remove it.' },
    ])
  })

  it('names single quotes', () => {
    expect(scanJson("{'a': 'b'}").problems).toEqual([
      { line: 1, column: 2, message: 'single quotes are not JSON. Use double quotes.' },
    ])
  })

  it('names line and block comments', () => {
    expect(scanJson(lines('{', '  // the path', '  "a": "b" /* why */', '}')).problems).toEqual([
      { line: 2, column: 3, message: 'comments are not JSON. Remove the comment.' },
      { line: 3, column: 12, message: 'comments are not JSON. Remove the comment.' },
    ])
  })

  it('names an unclosed bracket at the line that opens it', () => {
    expect(scanJson(lines('{', '  "a": [1, 2', '}')).problems).toEqual([
      { line: 2, column: 8, message: 'this [ is never closed. Add ] after its last entry.' },
    ])
    expect(scanJson('{"a": [1}').problems).toEqual([
      { line: 1, column: 7, message: 'this [ is never closed. Add ] after its last entry.' },
    ])
    expect(scanJson('[1}').problems).toEqual([{ line: 1, column: 3, message: 'this } closes a [. Use ] instead.' }])
    expect(scanJson(lines('{', '  "a": "b"')).problems).toEqual([
      { line: 1, column: 1, message: 'this { is never closed. Add } after its last entry.' },
    ])
  })

  it('names a text with no closing quote', () => {
    expect(scanJson('{"a": "b}').problems).toEqual([
      { line: 1, column: 7, message: 'this text has no closing ". Add " at its end.' },
    ])
  })

  it('names a key that is twice, without a column', () => {
    expect(scanJson(lines('{', '  "path": "a",', '  "method": "b",', '  "path": "c"', '}')).problems).toEqual([
      { line: 4, message: '"path" is twice; the first value would be lost' },
    ])
  })

  it('names a missing comma, colon, value or key', () => {
    expect(scanJson(lines('{', '  "a": "b"', '  "c": "d"', '}')).problems).toEqual([
      { line: 3, column: 3, message: 'a comma is missing. Add , before this entry.' },
    ])
    expect(scanJson('{"a" "b"}').problems).toEqual([
      { line: 1, column: 6, message: 'a colon is missing. Add : after the key.' },
    ])
    expect(scanJson('{"a": }').problems).toEqual([
      { line: 1, column: 7, message: 'a value is missing. Add one after the key, such as "text".' },
    ])
    expect(scanJson('{1: "a"}').problems).toEqual([
      { line: 1, column: 2, message: 'a key is missing. Add one in double quotes, such as "path".' },
    ])
  })

  it('names a bare word, a wrong number, a wrong escape and text after the end', () => {
    expect(scanJson('{"a": undefined}').problems).toEqual([
      {
        line: 1,
        column: 7,
        message: 'undefined is not a JSON value. Put text in double quotes, such as "undefined".',
      },
    ])
    expect(scanJson('{"a": 01}').problems).toEqual([
      { line: 1, column: 7, message: '01 is not a JSON number. Write numbers such as 503 or 0.5.' },
    ])
    expect(scanJson('{"a": "\\x"}').problems).toEqual([
      { line: 1, column: 8, message: '\\x is not a JSON escape. Write \\\\ for a backslash.' },
    ])
    expect(scanJson('{"a": 1}}').problems).toEqual([
      { line: 1, column: 9, message: 'there is text after the end of the JSON. Remove it.' },
    ])
  })

  it('names a number too large to read', () => {
    expect(scanJson('{"a": 1e400, "b": -1e400}').problems).toEqual([
      { line: 1, column: 7, message: '1e400 is too large a number. Write a smaller one, such as 503.' },
    ])
    expect(scanJson('{"b": -1e400}').problems).toEqual([
      { line: 1, column: 7, message: '-1e400 is too large a number. Write a smaller one, such as 503.' },
    ])
  })

  it('reads 20,000 nested brackets while the person types', () => {
    const depth = 20_000
    const balanced = `${'['.repeat(depth)}${']'.repeat(depth)}`
    const closedByAnOuterBrace = `{"a":${'['.repeat(depth)}}`

    expect(scanJson(balanced).problems).toEqual([])
    expect(scanJson(closedByAnOuterBrace).problems).toEqual([
      { line: 1, column: depth + 5, message: 'this [ is never closed. Add ] after its last entry.' },
    ])
    expect(validationTime(() => scanJson(balanced))).toBeLessThan(TYPING_BUDGET_MS)
    expect(validationTime(() => scanJson(closedByAnOuterBrace))).toBeLessThan(TYPING_BUDGET_MS)
  })

  it('keeps the first error of each line and goes on to the next lines', () => {
    const { problems, value } = scanJson(lines('{', "  'a': 'b',,", '  "c": "d",', '  "e": x,', '}'))
    expect(problems.map(({ line, message }) => [line, message])).toEqual([
      [2, 'single quotes are not JSON. Use double quotes.'],
      [4, 'x is not a JSON value. Put text in double quotes, such as "x".'],
    ])
    expect(value).toBeUndefined()
  })
})
