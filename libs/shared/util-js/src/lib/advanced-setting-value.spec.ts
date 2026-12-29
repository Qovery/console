import { normalizeAdvancedSettingValue } from './advanced-setting-value'

describe('normalizeAdvancedSettingValue', () => {
  it.each(['false', 'true', '1.0', 'null', '1e3', '{"a":1}'])(
    'should keep %s as text for a string default',
    (value) => {
      expect(normalizeAdvancedSettingValue(value, 'lb-s')).toBe(value)
    }
  )

  it('should parse JSON text for an empty-object default', () => {
    expect(normalizeAdvancedSettingValue('{"X-Foo":"bar"}', {})).toEqual({ 'X-Foo': 'bar' })
  })

  it.each([
    ['true', true],
    ['false', false],
  ])('should parse %s for a boolean default', (value, expected) => {
    expect(normalizeAdvancedSettingValue(value, true)).toBe(expected)
  })

  it.each(['30', '1.0', '1.'])('should return a number for %s with a number default', (value) => {
    expect(normalizeAdvancedSettingValue(value, 10)).toBe(Number(value))
  })

  it('should parse JSON text for array and object defaults', () => {
    expect(normalizeAdvancedSettingValue('["a","b"]', ['a'])).toEqual(['a', 'b'])
    expect(normalizeAdvancedSettingValue('{"k":"v"}', { k: 'x' })).toEqual({ k: 'v' })
  })

  it('should keep the text when a list is not valid JSON', () => {
    expect(normalizeAdvancedSettingValue('a,b', ['a'])).toBe('a,b')
  })

  it('should follow the saved string when the default is null', () => {
    expect(normalizeAdvancedSettingValue('503', null, '503')).toBe('503')
  })

  it.each(['503', 'null', 30, undefined])(
    'should unset the setting on null when the default is null and %p is saved',
    (saved) => {
      expect(normalizeAdvancedSettingValue('null', null, saved)).toBeNull()
    }
  )

  it('should follow the saved number when the default is null', () => {
    expect(normalizeAdvancedSettingValue('45', null, 30)).toBe(45)
  })

  it('should follow a non-null default over a saved value of another type', () => {
    expect(normalizeAdvancedSettingValue('30', 'x', 30)).toBe('30')
  })

  it('should keep a whitespace-only text as is for a number default', () => {
    expect(normalizeAdvancedSettingValue('  ', 30)).toBe('  ')
  })

  it('should return a number when the default is null and nothing is saved', () => {
    expect(normalizeAdvancedSettingValue('503', null)).toBe(503)
  })

  it('should return the default for an empty string', () => {
    expect(normalizeAdvancedSettingValue('', 'lb-s')).toBe('lb-s')
    expect(normalizeAdvancedSettingValue('', null)).toBeNull()
    expect(normalizeAdvancedSettingValue('', undefined)).toBe('')
  })

  it('should return a value that is not a string unchanged', () => {
    const list = ['a']
    expect(normalizeAdvancedSettingValue(list, 'x')).toBe(list)
    expect(normalizeAdvancedSettingValue(3, 'x')).toBe(3)
    expect(normalizeAdvancedSettingValue(false, 'x')).toBe(false)
  })
})
