import equal from 'fast-deep-equal'
import { type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import { DISPLAY_UNITS } from './number-rules'
import { NOT_SET, type ValueTextDefinition, settingValueText } from './setting-value-text'

export const NUMBER_ERRORS = {
  notANumber: 'Enter a number.',
  notWhole: 'Enter a whole number.',
  empty: 'Enter a value.',
} as const

export type NumberDefinition = Pick<
  ClusterAdvancedSettingDefinition,
  'kind' | 'stored_as' | 'unit' | 'min' | 'max' | 'can_be_unset' | 'special_values' | 'when_zero' | 'when_unset'
> &
  Partial<Pick<ClusterAdvancedSettingDefinition, 'key'>>

export type NumberParsed = { ok: true; value: number | null } | { ok: false; error: string }

const NUMBER_KINDS = ['NUMBER', 'DURATION', 'PERCENT']
const PERCENT = 'percent'

const MINUTE = 60
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const WEEK = 7 * DAY
const MONTH = 30 * DAY
const YEAR = 365 * DAY

const UNIT_WORDS: Readonly<Record<string, readonly [string, string]>> = {
  seconds: ['second', 'seconds'],
  days: ['day', 'days'],
  weeks: ['week', 'weeks'],
}

const TIME_WORDS: Readonly<Record<number, readonly [string, string]>> = {
  1: ['second', 'seconds'],
  [MINUTE]: ['minute', 'minutes'],
  [HOUR]: ['hour', 'hours'],
  [DAY]: ['day', 'days'],
  [WEEK]: ['week', 'weeks'],
  [MONTH]: ['month', 'months'],
  [YEAR]: ['year', 'years'],
}

const SECONDS_PER_UNIT: Readonly<Record<string, number>> = { seconds: 1, days: DAY, weeks: WEEK }
const PLAIN_TIME_FROM: Readonly<Record<string, number>> = { seconds: MINUTE, days: WEEK, weeks: 4 * WEEK }

const SECOND_SUFFIXES = { s: 1, sec: 1, second: 1, seconds: 1 }
const MINUTE_SUFFIXES = { m: MINUTE, min: MINUTE, minute: MINUTE, minutes: MINUTE }
const HOUR_SUFFIXES = { h: HOUR, hour: HOUR, hours: HOUR }
const DAY_SUFFIXES = { d: 1, day: 1, days: 1 }
const WEEK_SUFFIXES = { w: 1, week: 1, weeks: 1 }

const SUFFIXES: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  seconds: { ...SECOND_SUFFIXES, ...MINUTE_SUFFIXES, ...HOUR_SUFFIXES, d: DAY, day: DAY, days: DAY },
  days: { ...DAY_SUFFIXES, w: 7, week: 7, weeks: 7 },
  weeks: WEEK_SUFFIXES,
  mCPU: { m: 1, mCPU: 1, CPU: 1000 },
  MiB: { Mi: 1, MiB: 1, Gi: 1024, GiB: 1024 },
  [PERCENT]: { '%': 1 },
}
const CASE_FREE_UNITS = ['seconds', 'days', 'weeks']

// Groups of three digits split by one same separator ("1 000 000", "1,000"), then an optional decimal and exponent.
// A pasted number may group with a no-break space (U+00A0) or a narrow no-break space (U+202F).
const NUMBER_TEXT =
  /^([-+]?)(\d{1,3}(?:([ ,\u00A0\u202F])\d{3})(?:\3\d{3})*|\d+)(?:\.(\d*))?(?:e([-+]?\d+))?\s*([a-z%]*)$/i
const GROUP_SEPARATOR = /[ ,\u00A0\u202F]/g
const DECIMAL_COMMA = /^[-+]?\d+,\d+$/

interface Scale {
  unit: string | null
  scaled: boolean
  toShown: (stored: number) => number
  toStored: (shown: number) => number
}

export function isNumberField(definition: Pick<NumberDefinition, 'kind' | 'stored_as'> | undefined): boolean {
  return definition?.stored_as === 'NUMBER' && NUMBER_KINDS.includes(definition.kind ?? '')
}

function scaleOf(definition: NumberDefinition): Scale {
  // A PERCENT kind is a fraction: 0.8 is 80%. Dividing by 100 gives the double closest to the typed percent.
  if (definition.kind === 'PERCENT') {
    return { unit: PERCENT, scaled: true, toShown: (stored) => stored * 100, toStored: (shown) => shown / 100 }
  }
  const display = definition.key ? DISPLAY_UNITS[definition.key] : undefined
  if (display) {
    return {
      unit: display.unit,
      scaled: true,
      toShown: (stored) => stored / display.storedPerShown,
      toStored: (shown) => shown * display.storedPerShown,
    }
  }
  return { unit: definition.unit ?? null, scaled: false, toShown: (stored) => stored, toStored: (shown) => shown }
}

export function shownUnitOf(definition: NumberDefinition): string | null {
  return scaleOf(definition).unit
}

function roundForDisplay(value: number): number {
  return Math.round(value * 10) / 10 || 0
}

function formatNumber(value: number, maximumFractionDigits = 20): string {
  return value.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits })
}

export function unitText(unit: string | null, value?: number): string {
  if (unit === null) return ''
  if (unit === PERCENT) return '%'
  const words = UNIT_WORDS[unit]
  if (!words) return unit
  return value !== undefined && Math.abs(value) === 1 ? words[0] : words[1]
}

function withUnit(value: number, unit: string | null): string {
  const text = formatNumber(value)
  if (unit === null) return text
  if (unit === PERCENT) return `${text}%`
  return `${text} ${unitText(unit, value)}`
}

export function storedNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value === 'string' && /^[-+]?\d+(\.\d+)?$/.test(value.trim())) return Number(value)
  return undefined
}

export function rawText(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value)
}

export function numberText(stored: unknown, definition: NumberDefinition): string | null {
  if (stored === null || stored === undefined) return null
  const value = storedNumber(stored)
  if (value === undefined) return rawText(stored)
  return formatNumber(roundForDisplay(scaleOf(definition).toShown(value)))
}

function timeWord(unitSeconds: number, count: number): string {
  const [one, many] = TIME_WORDS[unitSeconds]
  return `${formatNumber(count)} ${count === 1 ? one : many}`
}

function plainTime(shown: number, unit: string): string | undefined {
  const perUnit = SECONDS_PER_UNIT[unit]
  if (perUnit === undefined) return undefined
  const seconds = shown * perUnit
  if (seconds < PLAIN_TIME_FROM[unit]) return undefined

  const exact = [YEAR, WEEK, DAY].find((size) => size > perUnit && seconds % size === 0)
  if (exact) return timeWord(exact, seconds / exact)

  // Below a week, a day, an hour or a minute reads with the next unit down: "1 hour 30 minutes".
  const pairs: [number, number][] = [
    [DAY, HOUR],
    [HOUR, MINUTE],
    [MINUTE, 1],
  ]
  const pair = pairs.find(([size, part]) => size > perUnit && part >= perUnit && seconds >= size)
  if (pair && seconds < WEEK) {
    const [size, part] = pair
    const count = Math.floor(seconds / size)
    const rest = seconds - count * size
    if (rest === 0) return timeWord(size, count)
    if (rest % part === 0) return `${timeWord(size, count)} ${timeWord(part, rest / part)}`
  }

  const sizes = [YEAR, MONTH, WEEK, DAY, HOUR, MINUTE].filter((size) => size > perUnit)
  const size = sizes.find((candidate) => seconds >= candidate) ?? sizes[sizes.length - 1]
  const count = Math.round(seconds / size)
  if (size === MONTH && count >= 12) return `about ${timeWord(YEAR, Math.round(seconds / YEAR))}`
  return `about ${timeWord(size, count)}`
}

function plainValue(shown: number, unit: string | null): string | undefined {
  if (unit === 'mCPU') return shown >= 1000 ? `${formatNumber(shown / 1000, 3)} CPU` : undefined
  return unit === null ? undefined : plainTime(shown, unit)
}

export function specialMeaning(value: unknown, definition: NumberDefinition): string | undefined {
  return definition.special_values?.find((special) => equal(special.value ?? null, value))?.meaning || undefined
}

export function numberValueText(value: unknown, definition: NumberDefinition): string {
  const special = specialMeaning(value ?? null, definition)
  if (special) return special
  if (value === null || value === undefined) return NOT_SET
  const stored = storedNumber(value)
  if (stored === undefined) return settingValueText(value)
  const { unit, toShown } = scaleOf(definition)
  const shown = roundForDisplay(toShown(stored))
  const plain = plainValue(shown, unit)
  return plain ? `${withUnit(shown, unit)} (${plain})` : withUnit(shown, unit)
}

export function numberMeaning(value: unknown, definition: NumberDefinition): string | undefined {
  const special = specialMeaning(value, definition)
  if (special) return special
  if (value === null) return definition.when_unset || undefined
  const stored = storedNumber(value)
  if (stored === undefined) return undefined
  if (stored === 0 && definition.when_zero) return definition.when_zero
  const { unit, toShown } = scaleOf(definition)
  return plainValue(roundForDisplay(toShown(stored)), unit)
}

export function numberInputMode(definition: Pick<NumberDefinition, 'min'>): 'numeric' | 'text' {
  return typeof definition.min === 'number' && definition.min >= 0 ? 'numeric' : 'text'
}

function suffixFactor(suffix: string, unit: string | null): number | undefined {
  if (suffix === '') return 1
  if (unit === null || !(unit in SUFFIXES)) return undefined
  const table = SUFFIXES[unit]
  if (table[suffix] !== undefined) return table[suffix]
  // A one-letter suffix stays case-sensitive: "M" could be months.
  return CASE_FREE_UNITS.includes(unit) && suffix.length > 1 ? table[suffix.toLowerCase()] : undefined
}

type ShownParsed = { ok: true; value: number } | { ok: false; error: string }

function parseShown(text: string, unit: string | null): ShownParsed {
  const match = NUMBER_TEXT.exec(text)
  if (!match) {
    return { ok: false, error: DECIMAL_COMMA.test(text) ? NUMBER_ERRORS.notWhole : NUMBER_ERRORS.notANumber }
  }
  const [, sign, whole, , fraction, exponent, suffix] = match
  const factor = suffixFactor(suffix, unit)
  if (factor === undefined) return { ok: false, error: NUMBER_ERRORS.notANumber }
  if (fraction !== undefined && suffix === '') return { ok: false, error: NUMBER_ERRORS.notWhole }

  // Kept as digits over a power of ten, so "1.5m" gives exactly 90 and "1.01m" is refused.
  const digits = Number(whole.replace(GROUP_SEPARATOR, '') + (fraction ?? '')) * factor
  // Zero first: a huge exponent would turn it into 0 * Infinity, which is NaN.
  if (digits === 0) return { ok: true, value: 0 }
  const places = (fraction ?? '').length - Number(exponent ?? 0)
  if (places > 0 && digits % 10 ** places !== 0) return { ok: false, error: NUMBER_ERRORS.notWhole }
  const magnitude = places > 0 ? digits / 10 ** places : digits * 10 ** -places
  return { ok: true, value: sign === '-' ? -magnitude : magnitude }
}

// Typed values are whole numbers: a limit rounds inwards, so a shown limit never accepts more than the API does.
function limitsOf(definition: NumberDefinition, { scaled, toShown }: Scale): { min: number; max: number } {
  // A scaled limit drops the float noise of its conversion first: 0.07 is 7%, not 7.000000000000001%.
  const shown = (limit: number) => (scaled ? Number(toShown(limit).toPrecision(12)) : limit)
  return {
    min:
      typeof definition.min === 'number'
        ? Math.ceil(shown(definition.min))
        : Math.max(-Number.MAX_SAFE_INTEGER, Math.ceil(toShown(-Number.MAX_SAFE_INTEGER))),
    max:
      typeof definition.max === 'number'
        ? Math.floor(shown(definition.max))
        : Math.min(Number.MAX_SAFE_INTEGER, Math.floor(toShown(Number.MAX_SAFE_INTEGER))),
  }
}

export function parseNumberText(text: string | null, definition: NumberDefinition): NumberParsed {
  const trimmed = text?.trim() ?? ''
  if (trimmed === '')
    return definition.can_be_unset ? { ok: true, value: null } : { ok: false, error: NUMBER_ERRORS.empty }

  const scale = scaleOf(definition)
  const shown = parseShown(trimmed, scale.unit)
  if (!shown.ok) return shown

  const { min, max } = limitsOf(definition, scale)
  if (shown.value < min) return { ok: false, error: `Must be ${withUnit(min, scale.unit)} or more.` }
  if (shown.value > max) return { ok: false, error: `Must be ${withUnit(max, scale.unit)} or less.` }
  return { ok: true, value: scale.toStored(shown.value) }
}

export function numberWithUnitText(stored: number, definition: NumberDefinition | undefined): string {
  if (!definition) return formatNumber(stored)
  const { unit, toShown } = scaleOf(definition)
  return withUnit(roundForDisplay(toShown(stored)), unit)
}

export function aboveHighError(highName: string, highText: string): string {
  return `Must not be above the ${highName} (${highText}).`
}

export function belowLowError(lowName: string, lowText: string): string {
  return `Must not be below the ${lowName} (${lowText}).`
}

export function fieldValueText(
  value: unknown,
  definition: (NumberDefinition & ValueTextDefinition) | undefined
): string {
  return definition && isNumberField(definition)
    ? numberValueText(value, definition)
    : settingValueText(value, definition)
}
