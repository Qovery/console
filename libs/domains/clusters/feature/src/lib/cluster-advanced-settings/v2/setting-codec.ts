import equal from 'fast-deep-equal'
import { type AdvancedSettingContext, type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import { isSameLogFormat } from './editor-modes/envoy-log-format'
import { type NumberDefinition, isNumberField, numberText, parseNumberText, rawText } from './setting-number'

export const ENTER_A_VALUE = 'Enter a value'
export const ENTER_A_NUMBER = 'Enter a number'

export type FieldInput =
  | { type: 'toggle'; on: boolean; unknownText?: string }
  | { type: 'text'; text: string | null }
  | { type: 'choice'; value: unknown }
  | { type: 'multi'; values: unknown[] | null }
  | { type: 'number'; text: string | null }
export type Parsed = { ok: true; value: unknown } | { ok: false; error: string }
export type SettingDefault = { known: true; value: unknown; uncertain: boolean } | { known: false }

export type CodecDefinition = Pick<ClusterAdvancedSettingDefinition, 'stored_as' | 'boolean_texts' | 'can_be_unset'> &
  Partial<Pick<ClusterAdvancedSettingDefinition, 'kind' | 'choices'>> &
  Partial<NumberDefinition>

export type SameDefinition = Partial<Pick<ClusterAdvancedSettingDefinition, 'stored_as' | 'key' | 'kind'>>

// q-core accepts these keys in any case: a stored `LB-S` is the `lb-s` choice.
export const CASE_FOLDED_KEYS = ['load_balancer.size']

// No definition field says a text holds JSON: these texts are compared as the object they parse to.
export const JSON_TEXT_KEYS = ['envoy.log_format']

const TOGGLE_STORAGE = ['BOOLEAN', 'BOOLEAN_TEXT']
const TEXT_STORAGE = ['NUMBER', 'TEXT', 'COMMA_TEXT']
const MULTI_STORAGE = ['TEXT_LIST', 'COMMA_TEXT']
const NUMBER_PATTERN = /^[-+]?(\d+\.?\d*|\.\d+)$/

export function isChoiceDefinition(definition: Pick<CodecDefinition, 'kind' | 'choices'> | undefined): boolean {
  return definition?.kind === 'CHOICE' && (definition.choices?.length ?? 0) > 0
}

// Only the storages it can write: any other MULTI_CHOICE stays read only.
export function isMultiChoiceDefinition(
  definition: Pick<CodecDefinition, 'kind' | 'choices' | 'stored_as'> | undefined
): boolean {
  return (
    definition?.kind === 'MULTI_CHOICE' &&
    (definition.choices?.length ?? 0) > 0 &&
    MULTI_STORAGE.includes(definition.stored_as ?? '')
  )
}

export function fieldTypeOf(definition: CodecDefinition | undefined): FieldInput['type'] | undefined {
  if (isChoiceDefinition(definition)) return 'choice'
  if (isMultiChoiceDefinition(definition)) return 'multi'
  const storedAs = definition?.stored_as ?? ''
  if (isNumberField(definition)) return 'number'
  if (TOGGLE_STORAGE.includes(storedAs)) return 'toggle'
  if (TEXT_STORAGE.includes(storedAs)) return 'text'
  return undefined
}

function toggleValue(on: boolean, definition: CodecDefinition): unknown {
  if (definition.stored_as !== 'BOOLEAN_TEXT') return on
  return on ? definition.boolean_texts?.on : definition.boolean_texts?.off
}

function decodeToggle(value: unknown, definition: CodecDefinition): FieldInput {
  if (value === null || value === undefined) return { type: 'toggle', on: false }
  if (value === toggleValue(true, definition)) return { type: 'toggle', on: true }
  if (value === toggleValue(false, definition)) return { type: 'toggle', on: false }
  return { type: 'toggle', on: false, unknownText: rawText(value) }
}

// The items of a multi-choice value: `null` (not set) and `[]` (none) stay apart.
export function multiItems(
  value: unknown,
  definition: Partial<Pick<ClusterAdvancedSettingDefinition, 'stored_as'>> | undefined
): unknown[] | null {
  if (value === null || value === undefined) return null
  if (Array.isArray(value)) return value
  if (definition?.stored_as !== 'COMMA_TEXT') return [value]
  const text = String(value)
  return text.trim() === '' ? [] : text.split(',').map((item) => item.trim())
}

export function decode(value: unknown, definition: CodecDefinition): FieldInput {
  const fieldType = fieldTypeOf(definition)
  if (fieldType === 'toggle') return decodeToggle(value, definition)
  if (fieldType === 'choice') return { type: 'choice', value: value ?? null }
  if (fieldType === 'multi') return { type: 'multi', values: multiItems(value, definition) }
  if (fieldType === 'number') return { type: 'number', text: numberText(value, definition) }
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

function parseMulti(values: unknown[] | null, definition: CodecDefinition): Parsed {
  const isComma = definition.stored_as === 'COMMA_TEXT'
  const none = values === null || (isComma && values.length === 0)
  if (none) return definition.can_be_unset ? { ok: true, value: null } : { ok: false, error: ENTER_A_VALUE }
  return { ok: true, value: isComma ? values.map(rawText).join(',') : values }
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
  if (input.type === 'multi') return parseMulti(input.values, definition)
  if (input.type === 'number') return parseNumberText(input.text, definition)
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

export function isJsonTextKey(key: string | undefined): boolean {
  return key !== undefined && JSON_TEXT_KEYS.includes(key)
}

function isSameSet(a: unknown[] | null, b: unknown[] | null): boolean {
  if (a === null || b === null) return a === b
  return (
    a.every((item) => b.some((other) => equal(item, other))) && b.every((item) => a.some((other) => equal(item, other)))
  )
}

export function isSame(a: unknown, b: unknown, definition: SameDefinition | undefined): boolean {
  if (definition?.kind === 'MULTI_CHOICE') return isSameSet(multiItems(a, definition), multiItems(b, definition))
  if (definition?.stored_as === 'COMMA_TEXT') return equal(commaItems(a), commaItems(b))
  if (isCaseFoldedMatch(a, b, definition?.key)) return true
  if (isJsonTextKey(definition?.key) && isSameLogFormat(a, b)) return true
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
