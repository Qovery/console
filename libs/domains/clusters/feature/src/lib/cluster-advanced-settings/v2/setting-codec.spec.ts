import {
  type CodecDefinition,
  ENTER_A_NUMBER,
  ENTER_A_VALUE,
  decode,
  defaultOf,
  fieldTypeOf,
  isSame,
  parse,
} from './setting-codec'

function storedAs(stored_as: string, overrides: Partial<CodecDefinition> = {}): CodecDefinition {
  return { stored_as, boolean_texts: null, can_be_unset: false, ...overrides }
}

const BOOLEAN = storedAs('BOOLEAN')
const POLICY_EVENT_LOGS = storedAs('BOOLEAN_TEXT', { boolean_texts: { on: 'true', off: 'false' } })
const PROXY_BUFFERING = storedAs('BOOLEAN_TEXT', { boolean_texts: { on: 'on', off: 'off' } })
const DEFAULT_BACKEND_ENABLED = storedAs('BOOLEAN', { can_be_unset: true })
const NUMBER = storedAs('NUMBER')
const NULLABLE_NUMBER = storedAs('NUMBER', { can_be_unset: true })
const TEXT = storedAs('TEXT')
const NULLABLE_TEXT = storedAs('TEXT', { can_be_unset: true })
const COMMA_TEXT = storedAs('COMMA_TEXT')

const on = { type: 'toggle', on: true } as const
const off = { type: 'toggle', on: false } as const
const text = (value: string | null) => ({ type: 'text', text: value }) as const

describe('fieldTypeOf', () => {
  it.each([
    ['BOOLEAN', 'toggle'],
    ['BOOLEAN_TEXT', 'toggle'],
    ['NUMBER', 'text'],
    ['TEXT', 'text'],
    ['COMMA_TEXT', 'text'],
    ['TEXT_LIST', undefined],
    ['NUMBER_LIST', undefined],
    ['MAP', undefined],
    ['OBJECT', undefined],
    ['OBJECT_LIST', undefined],
    ['FUTURE_STORAGE', undefined],
  ])('gives %s the field %p', (storage, type) => {
    expect(fieldTypeOf(storedAs(storage))).toBe(type)
  })

  it('gives a key without a definition no field', () => {
    expect(fieldTypeOf(undefined)).toBeUndefined()
  })
})

describe('storage table', () => {
  it('BOOLEAN reads and stores true and false', () => {
    expect(decode(true, BOOLEAN)).toEqual(on)
    expect(decode(false, BOOLEAN)).toEqual(off)
    expect(parse(on, BOOLEAN)).toEqual({ ok: true, value: true })
    expect(parse(off, BOOLEAN)).toEqual({ ok: true, value: false })
  })

  it('BOOLEAN_TEXT "true"/"false" reads and stores the texts, never booleans', () => {
    expect(decode('true', POLICY_EVENT_LOGS)).toEqual(on)
    expect(decode('false', POLICY_EVENT_LOGS)).toEqual(off)
    expect(parse(on, POLICY_EVENT_LOGS)).toEqual({ ok: true, value: 'true' })
    expect(parse(off, POLICY_EVENT_LOGS)).toEqual({ ok: true, value: 'false' })
  })

  it('BOOLEAN_TEXT "on"/"off" reads and stores its own texts', () => {
    expect(decode('on', PROXY_BUFFERING)).toEqual(on)
    expect(decode('off', PROXY_BUFFERING)).toEqual(off)
    expect(parse(on, PROXY_BUFFERING)).toEqual({ ok: true, value: 'on' })
    expect(parse(off, PROXY_BUFFERING)).toEqual({ ok: true, value: 'off' })
  })

  it('BOOLEAN_TEXT without both texts stores nothing', () => {
    const noTexts = storedAs('BOOLEAN_TEXT')
    const onTextOnly = storedAs('BOOLEAN_TEXT', { boolean_texts: { on: 'on' } as CodecDefinition['boolean_texts'] })

    expect(parse(on, noTexts)).toEqual({ ok: false, error: ENTER_A_VALUE })
    expect(parse(off, noTexts)).toEqual({ ok: false, error: ENTER_A_VALUE })
    expect(parse(on, onTextOnly)).toEqual({ ok: false, error: ENTER_A_VALUE })
  })

  it('a nullable BOOLEAN reads null as off, with no unknown text', () => {
    expect(decode(null, DEFAULT_BACKEND_ENABLED)).toEqual(off)
    expect(decode(undefined, DEFAULT_BACKEND_ENABLED)).toEqual(off)
    expect(parse(on, DEFAULT_BACKEND_ENABLED)).toEqual({ ok: true, value: true })
  })

  it('NUMBER reads a number as its text and stores the number', () => {
    expect(decode(60, NUMBER)).toEqual(text('60'))
    expect(decode(0, NUMBER)).toEqual(text('0'))
    expect(parse(text('90'), NUMBER)).toEqual({ ok: true, value: 90 })
    expect(parse(text(' -1.5 '), NUMBER)).toEqual({ ok: true, value: -1.5 })
    expect(parse(text('0'), NUMBER)).toEqual({ ok: true, value: 0 })
  })

  it('TEXT keeps "1.10" as text, and "" as an empty text', () => {
    expect(decode('1.10', TEXT)).toEqual(text('1.10'))
    expect(parse(text('1.10'), TEXT)).toEqual({ ok: true, value: '1.10' })
    expect(decode('', TEXT)).toEqual(text(''))
    expect(parse(text(''), TEXT)).toEqual({ ok: true, value: '' })
  })

  it('COMMA_TEXT stores the text as typed', () => {
    expect(decode('a,b', COMMA_TEXT)).toEqual(text('a,b'))
    expect(parse(text('a, b'), COMMA_TEXT)).toEqual({ ok: true, value: 'a, b' })
  })
})

describe('rule 3: null, an empty text and 0 are different values', () => {
  it('decodes null as no text, and "" and 0 as texts', () => {
    expect(decode(null, NULLABLE_TEXT)).toEqual(text(null))
    expect(decode('', NULLABLE_TEXT)).toEqual(text(''))
    expect(decode(0, NULLABLE_NUMBER)).toEqual(text('0'))
  })

  it('never reads one as another', () => {
    expect(isSame(null, '', TEXT)).toBe(false)
    expect(isSame(null, 0, NUMBER)).toBe(false)
    expect(isSame('', 0, TEXT)).toBe(false)
    expect(isSame(null, undefined, TEXT)).toBe(true)
  })
})

describe('rule 8: clearing and invalid text', () => {
  it('stores null when a nullable field is cleared', () => {
    expect(parse(text(null), NULLABLE_TEXT)).toEqual({ ok: true, value: null })
    expect(parse(text(null), NULLABLE_NUMBER)).toEqual({ ok: true, value: null })
    expect(parse(text('  '), NULLABLE_NUMBER)).toEqual({ ok: true, value: null })
  })

  it('asks for a value when a field that cannot be unset is cleared', () => {
    expect(parse(text(null), TEXT)).toEqual({ ok: false, error: ENTER_A_VALUE })
    expect(parse(text(null), NUMBER)).toEqual({ ok: false, error: ENTER_A_VALUE })
    expect(parse(text(''), NUMBER)).toEqual({ ok: false, error: ENTER_A_VALUE })
  })

  it.each(['abc', '12abc', '1e3', '.', '1,5'])('asks for a number for %p on NUMBER', (input) => {
    expect(parse(text(input), NUMBER)).toEqual({ ok: false, error: ENTER_A_NUMBER })
  })

  it('asks for a number when the digits overflow to Infinity', () => {
    expect(parse(text('9'.repeat(400)), NUMBER)).toEqual({ ok: false, error: ENTER_A_NUMBER })
  })
})

describe('rule 9: an unknown stored toggle value', () => {
  it('reads it as off and keeps the raw value as text', () => {
    expect(decode('yes', POLICY_EVENT_LOGS)).toEqual({ type: 'toggle', on: false, unknownText: 'yes' })
    expect(decode('on', POLICY_EVENT_LOGS)).toEqual({ type: 'toggle', on: false, unknownText: 'on' })
    expect(decode('', PROXY_BUFFERING)).toEqual({ type: 'toggle', on: false, unknownText: '' })
  })

  it('never guesses a boolean from a text or a number on BOOLEAN', () => {
    expect(decode('true', BOOLEAN)).toEqual({ type: 'toggle', on: false, unknownText: 'true' })
    expect(decode(1, BOOLEAN)).toEqual({ type: 'toggle', on: false, unknownText: '1' })
  })
})

describe('isSame', () => {
  it('compares lists item by item, in order', () => {
    const list = storedAs('TEXT_LIST')
    expect(isSame(['api', 'audit'], ['api', 'audit'], list)).toBe(true)
    expect(isSame(['api', 'audit'], ['audit', 'api'], list)).toBe(false)
    expect(isSame([], null, list)).toBe(false)
    expect(isSame([30, 60], [30, 60], storedAs('NUMBER_LIST'))).toBe(true)
  })

  it('compares objects without key order, also inside lists', () => {
    expect(
      isSame(
        { cpu: '100m', limits: { memory: '1Gi', cpu: '1' } },
        { limits: { cpu: '1', memory: '1Gi' }, cpu: '100m' },
        storedAs('OBJECT')
      )
    ).toBe(true)
    expect(isSame({ a: '1' }, { a: '2' }, storedAs('MAP'))).toBe(false)
    expect(isSame([{ a: 1, b: 2 }], [{ b: 2, a: 1 }], storedAs('OBJECT_LIST'))).toBe(true)
  })

  it('compares comma text without the spaces around items', () => {
    expect(isSame('a, b ,c', 'a,b,c', COMMA_TEXT)).toBe(true)
    expect(isSame('a,b', 'b,a', COMMA_TEXT)).toBe(false)
    expect(isSame('a,b', null, COMMA_TEXT)).toBe(false)
    expect(isSame(null, undefined, COMMA_TEXT)).toBe(true)
  })

  it('keeps spaces in a plain text', () => {
    expect(isSame('a, b', 'a,b', TEXT)).toBe(false)
  })

  it('never takes a text for a boolean', () => {
    expect(isSame('true', true, POLICY_EVENT_LOGS)).toBe(false)
  })
})

describe('defaultOf', () => {
  it("takes the context's default over the definition's", () => {
    expect(defaultOf({ default: 60, can_be_unset: false }, { default: 120 })).toEqual({
      known: true,
      value: 120,
      uncertain: false,
    })
    expect(defaultOf({ default: true, can_be_unset: false }, { default: false })).toEqual({
      known: true,
      value: false,
      uncertain: false,
    })
  })

  it("falls back to the definition's default", () => {
    expect(defaultOf({ default: 60, can_be_unset: false }, { default: null })).toEqual({
      known: true,
      value: 60,
      uncertain: false,
    })
    expect(defaultOf({ default: 60, can_be_unset: false }, undefined)).toEqual({
      known: true,
      value: 60,
      uncertain: false,
    })
  })

  it('marks a default that changed over time as uncertain', () => {
    expect(defaultOf({ default: false, can_be_unset: false }, { default: true, default_uncertain: true })).toEqual({
      known: true,
      value: true,
      uncertain: true,
    })
  })

  it('knows null is the default of a setting that can be unset', () => {
    expect(defaultOf({ default: null, can_be_unset: true }, undefined)).toEqual({
      known: true,
      value: null,
      uncertain: false,
    })
  })

  it('has no known default when Qovery sets the value per cluster', () => {
    expect(defaultOf({ default: null, can_be_unset: false }, { default: null })).toEqual({ known: false })
    expect(defaultOf(undefined, undefined)).toEqual({ known: false })
  })
})
