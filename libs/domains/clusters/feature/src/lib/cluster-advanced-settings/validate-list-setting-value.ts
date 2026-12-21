export const LIST_SETTING_VALUE_ERROR = 'Enter a JSON list, for example ["10.0.0.0/8"].'

export function validateListSettingValue(value: string): true | string {
  if (value === '') {
    return true
  }

  try {
    return Array.isArray(JSON.parse(value)) || LIST_SETTING_VALUE_ERROR
  } catch {
    return LIST_SETTING_VALUE_ERROR
  }
}
