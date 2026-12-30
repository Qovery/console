export const NOT_SET = 'Not set'
export const MASKED_SECRET = '••••••••'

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
  return String(value)
}

export function settingValueText(
  value: unknown,
  { unit, secretFields = [] }: { unit?: string | null; secretFields?: string[] } = {}
): string {
  const masked = maskSecretFields(value, secretFields)
  if (isEmpty(masked)) return NOT_SET
  if (Array.isArray(masked)) {
    return masked.some((item) => typeof item === 'object' && item !== null)
      ? JSON.stringify(masked)
      : masked.map((item) => scalarText(item, unit)).join(', ')
  }
  if (isPlainObject(masked)) return JSON.stringify(masked)
  return scalarText(masked, unit)
}
