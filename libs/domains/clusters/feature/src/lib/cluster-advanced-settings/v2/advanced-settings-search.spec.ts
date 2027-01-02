import { validateAdvancedSettingsSearch as validateSearch } from './advanced-settings-search'

describe('validateSearch', () => {
  it.each([[true], ['true']])('turns the Customized filter on for %p', (customized) => {
    expect(validateSearch({ customized })).toEqual({ customized: true })
  })

  it.each([[false], ['false'], ['1'], [1], ['yes'], [undefined]])('drops customized=%p', (customized) => {
    const search = validateSearch({ customized })

    expect(search).toEqual({ customized: undefined })
    expect(search).toHaveProperty('customized', undefined)
  })

  it.each([
    ['with', { tab: 'x', customized: 'true' }, { tab: 'x', customized: true, q: undefined }],
    ['without', { tab: 'x' }, { tab: 'x', customized: undefined, q: undefined }],
    ['with a dropped', { tab: 'x', customized: 'yes' }, { tab: 'x', customized: undefined, q: undefined }],
  ])('keeps an unrelated parameter as it is, %s customized', (_, search, expected) => {
    expect(validateSearch(search)).toStrictEqual(expected)
  })

  it.each([
    ['a text', 'idle timeout', 'idle timeout'],
    ['a number the router parsed', 504, '504'],
    ['a boolean the router parsed', true, 'true'],
    ['an encoded slash, never decoded', '%252F', '%252F'],
    ['an empty text', '', ''],
  ])('reads the search from %s', (_, q, expected) => {
    expect(validateSearch({ q })).toStrictEqual({ customized: undefined, q: expected })
  })

  it.each([
    ['an object', { a: 1 }],
    ['a list', ['a', 'b']],
    ['no value', undefined],
  ])('drops a search made of %s', (_, q) => {
    const search = validateSearch({ q })

    expect(search).toStrictEqual({ customized: undefined, q: undefined })
    expect(search).toHaveProperty('q', undefined)
  })

  it.each([
    ['on', { q: '504', customized: 'true' }, { q: '504', customized: true }],
    ['off', { q: 504, customized: 'no' }, { q: '504', customized: undefined }],
  ])('reads the search and the Customized filter together, the filter %s', (_, search, expected) => {
    expect(validateSearch(search)).toStrictEqual(expected)
  })
})
