import { settingsSearchParam } from './settings-search-param'

describe('settingsSearchParam', () => {
  it.each([
    ['a number the router parsed', 504, '504'],
    ['a boolean the router parsed', true, 'true'],
    ['text', 'idle timeout', 'idle timeout'],
    ['an encoded slash, never decoded', '%252F', '%252F'],
  ])('reads %s as text', (_, value, expected) => {
    expect(settingsSearchParam.parse(value)).toBe(expected)
  })

  it.each([
    ['an object', { a: 1 }],
    ['a list', ['504']],
    ['null', null],
  ])('drops %s', (_, value) => {
    expect(settingsSearchParam.parse(value)).toBeUndefined()
  })

  it('stays undefined when the param is missing', () => {
    expect(settingsSearchParam.parse(undefined)).toBeUndefined()
  })
})
