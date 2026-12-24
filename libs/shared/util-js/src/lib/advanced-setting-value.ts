export function normalizeAdvancedSettingValue(value: unknown, defaultValue: unknown, savedValue?: unknown): unknown {
  if (typeof value !== 'string') {
    return value
  }

  if (value === '') {
    return typeof defaultValue === 'object' ? defaultValue : defaultValue ?? ''
  }

  const typeSource = defaultValue ?? savedValue
  if (typeof typeSource === 'string') {
    return value
  }

  try {
    return JSON.parse(value)
  } catch {
    const numericValue = Number(value)
    if (value.trim() !== '' && Number.isFinite(numericValue)) {
      return numericValue
    }
  }

  return value
}
