import { type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'

export const NOT_SET = 'Not set'
export const MASKED_SECRET = '••••••••'

export type ValueTextDefinition = Pick<
  ClusterAdvancedSettingDefinition,
  'unit' | 'secret_fields' | 'stored_as' | 'boolean_texts'
>

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isEmpty(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return true
  if (Array.isArray(value)) return value.length === 0
  if (isPlainObject(value)) return Object.keys(value).length === 0
  return false
}

export function maskSecretFields(value: unknown, secretFields: string[]): unknown {
  if (secretFields.length === 0) return value
  if (Array.isArray(value)) return value.map((item) => maskSecretFields(item, secretFields))
  if (!isPlainObject(value)) return value
  return Object.fromEntries(
    Object.entries(value).map(([field, fieldValue]) => [
      field,
      secretFields.includes(field) && !isEmpty(fieldValue) ? MASKED_SECRET : maskSecretFields(fieldValue, secretFields),
    ])
  )
}

function scalarText(value: unknown, unit?: string | null): string {
  if (typeof value === 'boolean') return value ? 'On' : 'Off'
  if (typeof value === 'number') return unit ? `${value} ${unit}` : String(value)
  if (value === '') return '""'
  return String(value)
}

export function settingValueText(value: unknown, definition?: ValueTextDefinition): string {
  if (value === null || value === undefined) return NOT_SET
  if (definition?.stored_as === 'BOOLEAN_TEXT') {
    if (value === definition.boolean_texts?.on) return 'On'
    if (value === definition.boolean_texts?.off) return 'Off'
  }
  const unit = definition?.unit
  const masked = maskSecretFields(value, definition?.secret_fields ?? [])
  if (Array.isArray(masked)) {
    return masked.length === 0 || masked.some((item) => typeof item === 'object' && item !== null)
      ? JSON.stringify(masked)
      : masked.map((item) => scalarText(item, unit)).join(', ')
  }
  if (isPlainObject(masked)) return JSON.stringify(masked)
  return scalarText(masked, unit)
}

const LINE_BREAK = /\r?\n/

export function textLines(value: unknown): string[] | undefined {
  return typeof value === 'string' && LINE_BREAK.test(value) ? value.split(LINE_BREAK) : undefined
}

export function linesText(lines: string[]): string {
  return `${lines.length} lines`
}

export function settingSummaryText(value: unknown, definition?: ValueTextDefinition): string {
  const lines = textLines(value)
  return lines ? linesText(lines) : settingValueText(value, definition)
}
