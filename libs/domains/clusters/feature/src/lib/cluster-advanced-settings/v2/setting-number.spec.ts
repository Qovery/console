import {
  CPU_THRESHOLD,
  FLOW_LOGS_RETENTION,
  IMAGE_RETENTION,
  LOG_RETENTION,
  MAX_REQUEST_HEADERS,
  MIN_INSTANCES,
  NGINX_CPU_THRESHOLD,
  PLECO_TTL,
  PROXY_CPU_REQUEST,
  PROXY_MEMORY_REQUEST,
  REQUEST_TIMEOUT,
  RETRY_TIMEOUT,
} from './number-fixtures'
import {
  NUMBER_ERRORS,
  fieldValueText,
  isNumberField,
  numberInputMode,
  numberMeaning,
  numberText,
  numberValueText,
  parseNumberText,
  unitText,
} from './setting-number'

const ok = (value: number | null) => ({ ok: true, value })
const error = (text: string) => ({ ok: false, error: text })

describe('isNumberField', () => {
  it.each(['NUMBER', 'DURATION', 'PERCENT'])('takes kind %s stored as NUMBER', (kind) => {
    expect(isNumberField({ kind, stored_as: 'NUMBER' })).toBe(true)
  })

  it('leaves a choice stored as a number, and a number kind stored as text, to other fields', () => {
    expect(isNumberField({ kind: 'CHOICE', stored_as: 'NUMBER' })).toBe(false)
    expect(isNumberField({ kind: 'NUMBER', stored_as: 'TEXT' })).toBe(false)
    expect(isNumberField(undefined)).toBe(false)
  })
})

describe('shown unit and conversion', () => {
  it('stores a whole percent as an exact fraction', () => {
    expect(parseNumberText('80', CPU_THRESHOLD)).toEqual(ok(0.8))
    expect(parseNumberText('29', CPU_THRESHOLD)).toEqual(ok(0.29))
    expect(parseNumberText('57', CPU_THRESHOLD)).toEqual(ok(0.57))
    expect(parseNumberText('60%', CPU_THRESHOLD)).toEqual(ok(0.6))
  })

  it('shows a fraction as a percent without float noise', () => {
    expect(numberText(0.57, CPU_THRESHOLD)).toBe('57')
    expect(numberText(0.29, CPU_THRESHOLD)).toBe('29')
    expect(numberText(0.800000011920929, CPU_THRESHOLD)).toBe('80')
    expect(numberText(0.333, CPU_THRESHOLD)).toBe('33.3')
  })

  it('keeps a whole percent unit as it is', () => {
    expect(parseNumberText('80', NGINX_CPU_THRESHOLD)).toEqual(ok(80))
    expect(numberText(80, NGINX_CPU_THRESHOLD)).toBe('80')
  })

  it('types and shows registry.image_retention_time in days, stored in seconds', () => {
    expect(parseNumberText('30', IMAGE_RETENTION)).toEqual(ok(2592000))
    expect(parseNumberText('2w', IMAGE_RETENTION)).toEqual(ok(1209600))
    expect(numberText(2592000, IMAGE_RETENTION)).toBe('30')
    expect(numberText(2635200, IMAGE_RETENTION)).toBe('30.5')
  })

  it('shows a number stored as text as its number, and anything else as it is', () => {
    expect(numberText('300', REQUEST_TIMEOUT)).toBe('300')
    expect(numberText('abc', REQUEST_TIMEOUT)).toBe('abc')
    expect(numberText(null, REQUEST_TIMEOUT)).toBeNull()
  })

  it('never prints an exponent', () => {
    expect(numberText(1e21, MAX_REQUEST_HEADERS)).toBe('1000000000000000000000')
  })
})

describe('parse', () => {
  it.each([
    ['1 000', 1000],
    ['1,000', 1000],
    ['1 000 000', 1000000],
    ['1\u00A0000', 1000],
    ['1\u202F000', 1000],
    ['1\u00A0000\u00A0000', 1000000],
    ['\u00A0300\u202F', 300],
    ['5\u00A0min', 300],
    ['  300  ', 300],
    ['5m', 300],
    ['5 min', 300],
    ['5 Minutes', 300],
    ['1.5m', 90],
    ['2h', 7200],
    ['1 day', 86400],
    ['45s', 45],
    ['0', 0],
  ])('reads %p as %p seconds', (text, value) => {
    expect(parseNumberText(text, REQUEST_TIMEOUT)).toEqual(ok(value))
  })

  it('reads the suffixes of each unit', () => {
    expect(parseNumberText('2 weeks', LOG_RETENTION)).toEqual(ok(2))
    expect(parseNumberText('2w', FLOW_LOGS_RETENTION)).toEqual(ok(14))
    expect(parseNumberText('3 days', FLOW_LOGS_RETENTION)).toEqual(ok(3))
    expect(parseNumberText('1 CPU', PROXY_CPU_REQUEST)).toEqual(ok(1000))
    expect(parseNumberText('1.5 CPU', PROXY_CPU_REQUEST)).toEqual(ok(1500))
    expect(parseNumberText('500m', PROXY_CPU_REQUEST)).toEqual(ok(500))
    expect(parseNumberText('1Gi', PROXY_MEMORY_REQUEST)).toEqual(ok(1024))
    expect(parseNumberText('768 MiB', PROXY_MEMORY_REQUEST)).toEqual(ok(768))
    expect(parseNumberText('-1', PLECO_TTL)).toEqual(ok(-1))
  })

  it.each([
    ['5 MB', PROXY_MEMORY_REQUEST],
    ['1 GB', PROXY_MEMORY_REQUEST],
    ['5 M', REQUEST_TIMEOUT],
    ['5 months', REQUEST_TIMEOUT],
    ['5m', MAX_REQUEST_HEADERS],
    ['abc', REQUEST_TIMEOUT],
    ['1 00', REQUEST_TIMEOUT],
    ['1,000 000', REQUEST_TIMEOUT],
    ['1\u00A0000 000', REQUEST_TIMEOUT],
    ['1\u202F00', REQUEST_TIMEOUT],
    ['5e', REQUEST_TIMEOUT],
  ])('asks for a number for %p, never guessing a unit', (text, definition) => {
    expect(parseNumberText(text, definition)).toEqual(error(NUMBER_ERRORS.notANumber))
  })

  it.each([
    ['1.5', REQUEST_TIMEOUT],
    ['60.', REQUEST_TIMEOUT],
    ['60.0', REQUEST_TIMEOUT],
    ['1,5', REQUEST_TIMEOUT],
    ['1.01m', REQUEST_TIMEOUT],
    ['33.5', CPU_THRESHOLD],
    ['30.5', IMAGE_RETENTION],
  ])('asks for a whole number for %p', (text, definition) => {
    expect(parseNumberText(text, definition)).toEqual(error(NUMBER_ERRORS.notWhole))
  })

  it('reads zero with any exponent as 0, never NaN', () => {
    expect(parseNumberText('0e400', REQUEST_TIMEOUT)).toEqual(ok(0))
    expect(parseNumberText('-0e400', PLECO_TTL)).toEqual(ok(0))
    expect(parseNumberText('0e-400', REQUEST_TIMEOUT)).toEqual(ok(0))
    expect(parseNumberText('1e400', REQUEST_TIMEOUT)).toEqual(error('Must be 9007199254740991 seconds or less.'))
    expect(parseNumberText('1e-400', REQUEST_TIMEOUT)).toEqual(error(NUMBER_ERRORS.notWhole))
  })

  it('refuses a huge number with the maximum, also with no maximum from the API', () => {
    expect(parseNumberText('1e21', REQUEST_TIMEOUT)).toEqual(error('Must be 9007199254740991 seconds or less.'))
    expect(parseNumberText('9'.repeat(400), MIN_INSTANCES)).toEqual(error('Must be 9007199254740991 or less.'))
    expect(parseNumberText('1e21', MAX_REQUEST_HEADERS)).toEqual(error('Must be 500 or less.'))
  })

  it('rounds an API limit inwards in the shown unit, never accepting more than the API', () => {
    expect(parseNumberText('100', { ...CPU_THRESHOLD, max: 0.9995 })).toEqual(error('Must be 99% or less.'))
    expect(parseNumberText('99', { ...CPU_THRESHOLD, max: 0.9995 })).toEqual(ok(0.99))
    expect(parseNumberText('7', { ...CPU_THRESHOLD, min: 0.07 })).toEqual(ok(0.07))
    expect(parseNumberText('0', { ...IMAGE_RETENTION, min: 3600 })).toEqual(error('Must be 1 day or more.'))
  })

  it('keeps a large limit exact on a field with no conversion', () => {
    const large = { ...MAX_REQUEST_HEADERS, min: -123456789012999, max: 123456789012999 }

    expect(parseNumberText('123456789012999', large)).toEqual(ok(123456789012999))
    expect(parseNumberText('123456789013000', large)).toEqual(error('Must be 123456789012999 or less.'))
    expect(parseNumberText('-123456789013000', large)).toEqual(error('Must be -123456789012999 or more.'))
  })

  it('reads no suffix for a unit outside the table', () => {
    const parsecs = { ...MAX_REQUEST_HEADERS, unit: 'parsecs', min: null, max: null }

    expect(parseNumberText('5', parsecs)).toEqual(ok(5))
    expect(parseNumberText('5 parsecs', parsecs)).toEqual(error(NUMBER_ERRORS.notANumber))
    expect(parseNumberText('5 GiB', PROXY_MEMORY_REQUEST)).toEqual(ok(5120))
  })

  it('keeps the shown maximum in range for a display unit', () => {
    expect(parseNumberText('1e21', IMAGE_RETENTION)).toEqual(error('Must be 104249991374 days or less.'))
  })
})

describe('the cluster lines of the error table', () => {
  it('Not a number', () => {
    expect(parseNumberText('6O', RETRY_TIMEOUT)).toEqual(error('Enter a number.'))
  })

  it('Decimals not allowed', () => {
    expect(parseNumberText('2.5', MIN_INSTANCES)).toEqual(error('Enter a whole number.'))
  })

  it('Under the minimum, with the unit', () => {
    expect(parseNumberText('0', MIN_INSTANCES)).toEqual(error('Must be 1 or more.'))
    expect(parseNumberText('0', RETRY_TIMEOUT)).toEqual(error('Must be 1 second or more.'))
    expect(parseNumberText('99', PROXY_CPU_REQUEST)).toEqual(error('Must be 100 mCPU or more.'))
    expect(parseNumberText('100', PROXY_MEMORY_REQUEST)).toEqual(error('Must be 256 MiB or more.'))
    expect(parseNumberText('0', LOG_RETENTION)).toEqual(error('Must be 1 week or more.'))
    expect(parseNumberText('-1', CPU_THRESHOLD)).toEqual(error('Must be 0% or more.'))
    expect(parseNumberText('-2', PLECO_TTL)).toEqual(error('Must be -1 second or more.'))
    expect(parseNumberText('-2', { ...LOG_RETENTION, min: -1 })).toEqual(error('Must be -1 week or more.'))
  })

  it('Above the maximum, with the unit', () => {
    expect(parseNumberText('501', MAX_REQUEST_HEADERS)).toEqual(error('Must be 500 or less.'))
    expect(parseNumberText('101', CPU_THRESHOLD)).toEqual(error('Must be 100% or less.'))
    expect(parseNumberText('4001', PROXY_CPU_REQUEST)).toEqual(error('Must be 4000 mCPU or less.'))
    expect(parseNumberText('9000', PROXY_MEMORY_REQUEST)).toEqual(error('Must be 8192 MiB or less.'))
  })

  it('accepts both limits themselves', () => {
    expect(parseNumberText('100', MAX_REQUEST_HEADERS)).toEqual(ok(100))
    expect(parseNumberText('500', MAX_REQUEST_HEADERS)).toEqual(ok(500))
    expect(parseNumberText('0', CPU_THRESHOLD)).toEqual(ok(0))
    expect(parseNumberText('100', CPU_THRESHOLD)).toEqual(ok(1))
  })

  it('Empty, on a setting that cannot be unset', () => {
    expect(parseNumberText(null, MIN_INSTANCES)).toEqual(error('Enter a value.'))
    expect(parseNumberText('  ', MIN_INSTANCES)).toEqual(error('Enter a value.'))
  })

  it('stores null for an empty setting that can be unset', () => {
    expect(parseNumberText(null, REQUEST_TIMEOUT)).toEqual(ok(null))
    expect(parseNumberText(' ', REQUEST_TIMEOUT)).toEqual(ok(null))
  })
})

describe('numberValueText', () => {
  it.each([
    [REQUEST_TIMEOUT, 300, '300 seconds (5 minutes)'],
    [REQUEST_TIMEOUT, 60, '60 seconds (1 minute)'],
    [REQUEST_TIMEOUT, 90, '90 seconds (1 minute 30 seconds)'],
    [REQUEST_TIMEOUT, 3700, '3700 seconds (about 1 hour)'],
    [REQUEST_TIMEOUT, 5400, '5400 seconds (1 hour 30 minutes)'],
    [REQUEST_TIMEOUT, 7200, '7200 seconds (2 hours)'],
    [REQUEST_TIMEOUT, 129600, '129600 seconds (1 day 12 hours)'],
    [REQUEST_TIMEOUT, 86460, '86460 seconds (about 1 day)'],
    [REQUEST_TIMEOUT, 172800, '172800 seconds (2 days)'],
    [REQUEST_TIMEOUT, 604800, '604800 seconds (1 week)'],
    [REQUEST_TIMEOUT, 694800, '694800 seconds (about 1 week)'],
    [REQUEST_TIMEOUT, 86400, '86400 seconds (1 day)'],
    [REQUEST_TIMEOUT, 59, '59 seconds'],
    [REQUEST_TIMEOUT, 1, '1 second'],
    [REQUEST_TIMEOUT, '300', '300 seconds (5 minutes)'],
    [LOG_RETENTION, 12, '12 weeks (about 3 months)'],
    [LOG_RETENTION, 4, '4 weeks (about 1 month)'],
    [LOG_RETENTION, 52, '52 weeks (about 1 year)'],
    [LOG_RETENTION, 1, '1 week'],
    [FLOW_LOGS_RETENTION, 14, '14 days (2 weeks)'],
    [FLOW_LOGS_RETENTION, 365, '365 days (1 year)'],
    [FLOW_LOGS_RETENTION, 6, '6 days'],
    [IMAGE_RETENTION, 2592000, '30 days (about 1 month)'],
    [IMAGE_RETENTION, 7776000, '90 days (about 3 months)'],
    [IMAGE_RETENTION, 2635200, '30.5 days (about 1 month)'],
    [PROXY_CPU_REQUEST, 1000, '1000 mCPU (1 CPU)'],
    [PROXY_CPU_REQUEST, 1500, '1500 mCPU (1.5 CPU)'],
    [PROXY_CPU_REQUEST, 500, '500 mCPU'],
    [PROXY_MEMORY_REQUEST, 768, '768 MiB'],
    [CPU_THRESHOLD, 0.6, '60%'],
    [CPU_THRESHOLD, 0.800000011920929, '80%'],
    [NGINX_CPU_THRESHOLD, 60, '60%'],
    [MAX_REQUEST_HEADERS, 200, '200'],
    [PLECO_TTL, -1, 'Off'],
    [PLECO_TTL, 3600, '3600 seconds (1 hour)'],
    [{ ...PLECO_TTL, special_values: [] }, -1, '-1 second'],
    [{ ...PLECO_TTL, special_values: [] }, -2, '-2 seconds'],
    [REQUEST_TIMEOUT, null, 'Not set'],
    [REQUEST_TIMEOUT, 'abc', 'abc'],
  ])('formats %#: %p', (definition, value, text) => {
    expect(numberValueText(value, definition)).toBe(text)
  })

  it('formats number fields and leaves every other field to settingValueText', () => {
    expect(fieldValueText(0.8, CPU_THRESHOLD)).toBe('80%')
    expect(fieldValueText(0.8, { ...CPU_THRESHOLD, kind: 'CHOICE' })).toBe('0.8')
  })
})

describe('numberMeaning', () => {
  it('gives the special value label first', () => {
    expect(numberMeaning(-1, PLECO_TTL)).toBe('Off')
  })

  it("gives the API's zero sentence at 0 only", () => {
    expect(numberMeaning(0, FLOW_LOGS_RETENTION)).toBe('Kept forever')
    expect(numberMeaning(0, REQUEST_TIMEOUT)).toBeUndefined()
  })

  it("gives the API's when_unset text for null", () => {
    expect(numberMeaning(null, REQUEST_TIMEOUT)).toBe('Default of the gateway')
    expect(numberMeaning(null, PLECO_TTL)).toBeUndefined()
  })

  it('else gives the plain time, and nothing below its threshold or without one', () => {
    expect(numberMeaning(300, REQUEST_TIMEOUT)).toBe('5 minutes')
    expect(numberMeaning(30, REQUEST_TIMEOUT)).toBeUndefined()
    expect(numberMeaning(1000, PROXY_CPU_REQUEST)).toBe('1 CPU')
    expect(numberMeaning(768, PROXY_MEMORY_REQUEST)).toBeUndefined()
    expect(numberMeaning(0.8, CPU_THRESHOLD)).toBeUndefined()
  })
})

describe('field helpers', () => {
  it('opens the numeric keyboard only where no negative number is allowed', () => {
    expect(numberInputMode(REQUEST_TIMEOUT)).toBe('numeric')
    expect(numberInputMode(PLECO_TTL)).toBe('text')
    expect(numberInputMode({ min: -1 })).toBe('text')
  })

  it('writes the unit in the singular for 1 and -1', () => {
    expect(unitText('seconds', 1)).toBe('second')
    expect(unitText('seconds', -1)).toBe('second')
    expect(unitText('days', -1)).toBe('day')
    expect(unitText('seconds', -2)).toBe('seconds')
    expect(unitText('seconds', 0)).toBe('seconds')
    expect(unitText('seconds', 30)).toBe('seconds')
    expect(unitText('seconds')).toBe('seconds')
    expect(unitText('percent', 1)).toBe('%')
    expect(unitText('mCPU', 1)).toBe('mCPU')
    expect(unitText('parsecs', 2)).toBe('parsecs')
    expect(unitText(null)).toBe('')
  })
})
