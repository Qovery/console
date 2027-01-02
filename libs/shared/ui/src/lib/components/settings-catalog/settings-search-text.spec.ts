import { noSearchResultTitle, searchCountText, searchResultText } from './settings-search-text'

describe('searchCountText', () => {
  it.each([
    [1, false, '1 setting matches'],
    [3, false, '3 settings match'],
    [1, true, '1 setting matches some of your words'],
    [3, true, '3 settings match some of your words'],
  ])('says %p with closest %p as "%s"', (count, closest, text) => {
    expect(searchCountText(count, closest)).toBe(text)
  })
})

describe('noSearchResultTitle', () => {
  it('names the Customized filter when it is on', () => {
    expect(noSearchResultTitle()).toBe('No setting matches your search')
    expect(noSearchResultTitle(true)).toBe('No customized setting matches your search')
  })
})

describe('searchResultText', () => {
  it('gives the count, or the no-result title at 0', () => {
    expect(searchResultText(2, { closest: true })).toBe('2 settings match some of your words')
    expect(searchResultText(0, { closest: true })).toBe('No setting matches your search')
    expect(searchResultText(0, { customized: true })).toBe('No customized setting matches your search')
  })
})
