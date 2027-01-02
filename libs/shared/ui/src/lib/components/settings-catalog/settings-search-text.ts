export interface SearchResultTextOptions {
  /** No setting has every word: these match the most of them. */
  closest?: boolean
  /** The Customized filter is on too. */
  customized?: boolean
}

export function searchCountText(count: number, closest = false): string {
  const matches = count === 1 ? '1 setting matches' : `${count} settings match`
  return closest ? `${matches} some of your words` : matches
}

export function noSearchResultTitle(customized = false): string {
  return customized ? 'No customized setting matches your search' : 'No setting matches your search'
}

/** What the page says of a search's results: its count, or that nothing matches. */
export function searchResultText(
  count: number,
  { closest = false, customized = false }: SearchResultTextOptions = {}
): string {
  return count === 0 ? noSearchResultTitle(customized) : searchCountText(count, closest)
}
