import { LIST_SETTING_VALUE_ERROR, validateListSettingValue } from './validate-list-setting-value'

describe('validateListSettingValue', () => {
  it.each(['', '[]', '["a"]', '["10.0.0.0/8", "192.168.0.0/16"]', ' [ "a" ] '])('accepts %p', (value) => {
    expect(validateListSettingValue(value)).toBe(true)
  })

  it.each(['10.0.0.0/8', '"10.0.0.0/8"', '["a"', '{}', '1', 'null', ' '])('refuses %p', (value) => {
    expect(validateListSettingValue(value)).toBe(LIST_SETTING_VALUE_ERROR)
  })
})
