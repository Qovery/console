import equal from 'fast-deep-equal'
import { type AdvancedSettingContext, type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'

export const ENTER_A_VALUE = 'Enter a value'
export const ENTER_A_NUMBER = 'Enter a number'

export type FieldInput =
  | { type: 'toggle'; on: boolean; unknownText?: string }
  | { type: 'text'; text: string | null }
  | { type: 'choice'; value: unknown }
export type Parsed = { ok: true; value: unknown } | { ok: false; error: string }
export type SettingDefault = { known: true; value: unknown; uncertain: boolean } | { known: false }

export type CodecDefinition = Pick<ClusterAdvancedSettingDefinition, 'stored_as' | 'boolean_texts' | 'can_be_unset'> &
  Partial<Pick<ClusterAdvancedSettingDefinition, 'key' | 'kind' | 'choices'>>

export type SameDefinition = Partial<Pick<ClusterAdvancedSettingDefinition, 'stored_as' | 'key'>>

// q-core accepts these keys in any case: a stored `LB-S` is the `lb-s` choice.
export const CASE_FOLDED_KEYS = ['load_balancer.size']

const TOGGLE_STORAGE = ['BOOLEAN', 'BOOLEAN_TEXT']
const TEXT_STORAGE = ['NUMBER', 'TEXT', 'COMMA_TEXT']
const NUMBER_PATTERN = /^[-+]?(\d+\.?\d*|\.\d+)$/

export function isChoiceDefinition(definition: Pick<CodecDefinition, 'kind' | 'choices'> | undefined): boolean {
  return definition?.kind === 'CHOICE' && (definition.choices?.length ?? 0) > 0
}

export function fieldTypeOf(definition: CodecDefinition | undefined): FieldInput['type'] | undefined {
  if (isChoiceDefinition(definition)) return 'choice'
  const storedAs = definition?.stored_as ?? ''
  if (TOGGLE_STORAGE.includes(storedAs)) return 'toggle'
  if (TEXT_STORAGE.includes(storedAs)) return 'text'
  return undefined
}

function toggleValue(on: boolean, definition: CodecDefinition): unknown {
  if (definition.stored_as !== 'BOOLEAN_TEXT') return on
  return on ? definition.boolean_texts?.on : definition.boolean_texts?.off
}

function rawText(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value)
}

function decodeToggle(value: unknown, definition: CodecDefinition): FieldInput {
  if (value === null || value === undefined) return { type: 'toggle', on: false }
  if (value === toggleValue(true, definition)) return { type: 'toggle', on: true }
  if (value === toggleValue(false, definition)) return { type: 'toggle', on: false }
  return { type: 'toggle', on: false, unknownText: rawText(value) }
}

export function decode(value: unknown, definition: CodecDefinition): FieldInput {
  const fieldType = fieldTypeOf(definition)
  if (fieldType === 'toggle') return decodeToggle(value, definition)
  if (fieldType === 'choice') return { type: 'choice', value: value ?? null }
  return { type: 'text', text: value === null || value === undefined ? null : rawText(value) }
}

function parseNumber(text: string): Parsed {
  const trimmed = text.trim()
  const value = Number(trimmed)
  return NUMBER_PATTERN.test(trimmed) && Number.isFinite(value)
    ? { ok: true, value }
    : { ok: false, error: ENTER_A_NUMBER }
}

function hasToggleTexts(definition: CodecDefinition): boolean {
  if (definition.stored_as !== 'BOOLEAN_TEXT') return true
  return (definition.boolean_texts?.on ?? null) !== null && (definition.boolean_texts?.off ?? null) !== null
}

export function parse(input: FieldInput, definition: CodecDefinition): Parsed {
  if (input.type === 'toggle') {
    if (!hasToggleTexts(definition)) return { ok: false, error: ENTER_A_VALUE }
    return { ok: true, value: toggleValue(input.on, definition) }
  }
  if (input.type === 'choice') {
    if (input.value === null && !definition.can_be_unset) return { ok: false, error: ENTER_A_VALUE }
    return { ok: true, value: input.value }
  }
  const isNumber = definition.stored_as === 'NUMBER'
  // A blank number field has nothing to parse: it reads as cleared, like a null text.
  const cleared = input.text === null || (isNumber && input.text.trim() === '')
  if (cleared) return definition.can_be_unset ? { ok: true, value: null } : { ok: false, error: ENTER_A_VALUE }
  if (isNumber) return parseNumber(input.text ?? '')
  return { ok: true, value: input.text }
}

function commaItems(value: unknown): unknown {
  if (value === null || value === undefined) return null
  return String(value)
    .split(',')
    .map((item) => item.trim())
}

export function isCaseFoldedMatch(a: unknown, b: unknown, key: string | undefined): boolean {
  return (
    key !== undefined &&
    CASE_FOLDED_KEYS.includes(key) &&
    typeof a === 'string' &&
    typeof b === 'string' &&
    a.toLowerCase() === b.toLowerCase()
  )
}

export function isSame(a: unknown, b: unknown, definition: SameDefinition | undefined): boolean {
  if (definition?.stored_as === 'COMMA_TEXT') return equal(commaItems(a), commaItems(b))
  if (isCaseFoldedMatch(a, b, definition?.key)) return true
  return equal(a ?? null, b ?? null)
}

export function defaultOf(
  definition: Pick<ClusterAdvancedSettingDefinition, 'default' | 'can_be_unset'> | undefined,
  context: Pick<AdvancedSettingContext, 'default' | 'default_uncertain'> | undefined
): SettingDefault {
  const value = context?.default ?? definition?.default ?? null
  // A null default on a setting that can't be unset means Qovery picks the value per cluster.
  if (value === null && !definition?.can_be_unset) return { known: false }
  return { known: true, value, uncertain: context?.default_uncertain === true }
}
