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

  it.each(['NUMBER', 'DURATION', 'PERCENT'])('gives kind %s stored as NUMBER the number field', (kind) => {
    expect(fieldTypeOf(storedAs('NUMBER', { kind }))).toBe('number')
    expect(fieldTypeOf(storedAs('TEXT', { kind }))).toBe('text')
  })

  it.each(['cluster.zones_count', 'aws.cloudwatch.eks_logs_retention_days'])(
    'leaves the choice %s, stored as a number, out of the number field',
    (key) => {
      expect(fieldTypeOf(storedAs('NUMBER', { key, kind: 'CHOICE', unit: 'days' }))).toBe('text')
    }
  )

  it('reads the kind before the storage: a CHOICE with choices is a choice field', () => {
    const choices = [{ value: 3, title: '3' }]

    expect(fieldTypeOf(storedAs('NUMBER', { kind: 'CHOICE', choices }))).toBe('choice')
    expect(fieldTypeOf(storedAs('TEXT', { kind: 'CHOICE', choices }))).toBe('choice')
    expect(fieldTypeOf(storedAs('TEXT', { kind: 'CHOICE', choices: [] }))).toBe('text')
    expect(fieldTypeOf(storedAs('TEXT', { kind: 'CHOICE' }))).toBe('text')
  })

  it('gives a MULTI_CHOICE with choices the multi field on a list or comma text storage', () => {
    const choices = [{ value: 'api', title: 'api' }]

    expect(fieldTypeOf(storedAs('TEXT_LIST', { kind: 'MULTI_CHOICE', choices }))).toBe('multi')
    expect(fieldTypeOf(storedAs('COMMA_TEXT', { kind: 'MULTI_CHOICE', choices }))).toBe('multi')
  })

  it('keeps a MULTI_CHOICE without choices, or on a storage it cannot write, as its storage maps it', () => {
    expect(fieldTypeOf(storedAs('TEXT_LIST', { kind: 'MULTI_CHOICE', choices: [] }))).toBeUndefined()
    expect(fieldTypeOf(storedAs('COMMA_TEXT', { kind: 'MULTI_CHOICE' }))).toBe('text')
    expect(fieldTypeOf(storedAs('NUMBER_LIST', { kind: 'MULTI_CHOICE', choices: [{ value: 1 }] }))).toBeUndefined()
  })
})

describe('choice storage', () => {
  const ZONES = storedAs('NUMBER', { kind: 'CHOICE', choices: [{ value: 1 }, { value: 2 }, { value: 3 }] })
  const RETENTION = storedAs('NUMBER', { kind: 'CHOICE', choices: [{ value: 90 }, { value: 365 }] })
  const TRANSITION = storedAs('TEXT', { kind: 'CHOICE', choices: [{ value: 'AFTER_7_DAYS' }, { value: '' }] })
  const NULLABLE = storedAs('TEXT', { kind: 'CHOICE', can_be_unset: true, choices: [{ value: 'a' }] })
  const choice = (value: unknown) => ({ type: 'choice', value }) as const

  it('keeps a number choice a number', () => {
    expect(decode(3, ZONES)).toEqual(choice(3))
    expect(parse(choice(3), ZONES)).toEqual({ ok: true, value: 3 })
    expect(parse(choice(365), RETENTION)).toEqual({ ok: true, value: 365 })
  })

  it('keeps the "" choice as "", never null', () => {
    expect(decode('', TRANSITION)).toEqual(choice(''))
    expect(parse(choice(''), TRANSITION)).toEqual({ ok: true, value: '' })
  })

  it('keeps a stored value as stored: no trim, no re-spelling', () => {
    expect(decode(' Forbidden ', TRANSITION)).toEqual(choice(' Forbidden '))
    expect(parse(choice(' Forbidden '), TRANSITION)).toEqual({ ok: true, value: ' Forbidden ' })
    expect(parse(choice('LB-S'), TRANSITION)).toEqual({ ok: true, value: 'LB-S' })
  })

  it('takes null as a value only when the setting can be unset', () => {
    expect(decode(null, TRANSITION)).toEqual(choice(null))
    expect(decode(undefined, TRANSITION)).toEqual(choice(null))
    expect(parse(choice(null), TRANSITION)).toEqual({ ok: false, error: ENTER_A_VALUE })
    expect(parse(choice(null), NULLABLE)).toEqual({ ok: true, value: null })
  })
})

describe('multi-choice storage', () => {
  const choices = [{ value: 'connect-failure' }, { value: 'reset' }]
  const LOG_TYPES = storedAs('TEXT_LIST', { kind: 'MULTI_CHOICE', choices: [{ value: 'api' }, { value: 'audit' }] })
  const NULLABLE_LIST = { ...LOG_TYPES, can_be_unset: true }
  const RETRY_ON = storedAs('COMMA_TEXT', { kind: 'MULTI_CHOICE', can_be_unset: true, choices })
  const REQUIRED_COMMA = { ...RETRY_ON, can_be_unset: false }
  const multi = (values: unknown[] | null) => ({ type: 'multi', values }) as const

  it('TEXT_LIST reads the list and sends an array, [] for none', () => {
    expect(decode(['audit', 'api'], LOG_TYPES)).toEqual(multi(['audit', 'api']))
    expect(decode([], LOG_TYPES)).toEqual(multi([]))
    expect(parse(multi(['api', 'audit']), LOG_TYPES)).toEqual({ ok: true, value: ['api', 'audit'] })
    expect(parse(multi([]), LOG_TYPES)).toEqual({ ok: true, value: [] })
  })

  it('TEXT_LIST keeps null apart from [], and takes null only when the setting can be unset', () => {
    expect(decode(null, NULLABLE_LIST)).toEqual(multi(null))
    expect(parse(multi(null), NULLABLE_LIST)).toEqual({ ok: true, value: null })
    expect(parse(multi(null), LOG_TYPES)).toEqual({ ok: false, error: ENTER_A_VALUE })
  })

  it('COMMA_TEXT reads the items and sends them joined with no space, null for none', () => {
    expect(decode('connect-failure, reset', RETRY_ON)).toEqual(multi(['connect-failure', 'reset']))
    expect(decode('', RETRY_ON)).toEqual(multi([]))
    expect(decode(null, RETRY_ON)).toEqual(multi(null))
    expect(parse(multi(['connect-failure', 'reset']), RETRY_ON)).toEqual({ ok: true, value: 'connect-failure,reset' })
    expect(parse(multi([]), RETRY_ON)).toEqual({ ok: true, value: null })
    expect(parse(multi(null), RETRY_ON)).toEqual({ ok: true, value: null })
  })

  it('COMMA_TEXT asks for a value when none is checked and the setting cannot be unset', () => {
    expect(parse(multi([]), REQUIRED_COMMA)).toEqual({ ok: false, error: ENTER_A_VALUE })
    expect(parse(multi(null), REQUIRED_COMMA)).toEqual({ ok: false, error: ENTER_A_VALUE })
  })

  it('compares as sets: the same items in another order are the same value', () => {
    expect(isSame(['api', 'audit'], ['audit', 'api'], LOG_TYPES)).toBe(true)
    expect(isSame('reset,connect-failure', 'connect-failure, reset', RETRY_ON)).toBe(true)
    expect(isSame(['api'], ['api', 'audit'], LOG_TYPES)).toBe(false)
    expect(isSame('reset', 'reset,connect-failure', RETRY_ON)).toBe(false)
  })

  it('keeps null and [] different on both storages', () => {
    expect(isSame(null, [], NULLABLE_LIST)).toBe(false)
    expect(isSame([], [], LOG_TYPES)).toBe(true)
    expect(isSame(null, '', RETRY_ON)).toBe(false)
    expect(isSame(null, undefined, RETRY_ON)).toBe(true)
  })
})

describe('number field', () => {
  it('decodes the shown text and parses it back to the stored value', () => {
    const percent = storedAs('NUMBER', { kind: 'PERCENT', min: 0, max: 1 })

    expect(decode(0.8, percent)).toEqual({ type: 'number', text: '80' })
    expect(decode(null, percent)).toEqual({ type: 'number', text: null })
    expect(parse({ type: 'number', text: '80' }, percent)).toEqual({ ok: true, value: 0.8 })
    expect(parse({ type: 'number', text: '1.5' }, percent)).toEqual({ ok: false, error: 'Enter a whole number.' })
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

  it('folds the case only on the keys q-core reads in any case', () => {
    expect(isSame('LB-S', 'lb-s', { stored_as: 'TEXT', key: 'load_balancer.size' })).toBe(true)
    expect(isSame('LB-S', 'lb-gp-m', { stored_as: 'TEXT', key: 'load_balancer.size' })).toBe(false)
    expect(isSame('Medium', 'medium', { stored_as: 'TEXT', key: 'cluster.profile' })).toBe(false)
    expect(isSame('LB-S', 'lb-s', TEXT)).toBe(false)
  })

  it('compares the Envoy log format as the object it parses to, and only that key', () => {
    const LOG_FORMAT = { stored_as: 'TEXT', key: 'envoy.log_format' }
    const saved = '{"path": "%REQ(:PATH)%", "code": "%RESPONSE_CODE%"}'
    const reformatted = '{\n  "code": "%RESPONSE_CODE%",\n  "path": "%REQ(:PATH)%"\n}'
    expect(isSame(reformatted, saved, LOG_FORMAT)).toBe(true)
    expect(isSame(JSON.stringify(saved), saved, LOG_FORMAT)).toBe(true)
    expect(isSame('{"path": "%REQ(:PATH)%"}', saved, LOG_FORMAT)).toBe(false)
    expect(isSame('{"path": ', '{"path":', LOG_FORMAT)).toBe(false)
    expect(isSame('{"path": ', '{"path": ', LOG_FORMAT)).toBe(true)
    expect(isSame(null, saved, LOG_FORMAT)).toBe(false)
    expect(isSame(reformatted, saved, { stored_as: 'TEXT', key: 'nginx.controller.log_format_upstream' })).toBe(false)
    expect(isSame(reformatted, saved, TEXT)).toBe(false)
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
