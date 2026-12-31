import {
  SETTINGS_SEARCH_STOP_WORDS,
  type SearchWord,
  normalizeSearchText,
  placedWords,
  splitSearchWords,
  toSearchWord,
  wordMatchesTerm,
} from './settings-search-text'

export type HighlightRange = [start: number, end: number]

function normalizedLength(word: SearchWord, terms: SearchWord[]): number {
  return terms.reduce((longest, term) => {
    if (word.text.startsWith(term.text)) return Math.max(longest, term.text.length)
    return wordMatchesTerm(word, term) ? word.text.length : longest
  }, 0)
}

function originalLength(original: string, length: number): number {
  let normalized = 0
  let consumed = 0
  for (const character of Array.from(original)) {
    const characterLength = normalizeSearchText(character).length
    if (normalized >= length && characterLength > 0) break
    normalized += characterLength
    consumed += character.length
  }
  return consumed
}

/** Ranges of `text` the search terms match, as `[start, end)` offsets in the original text. Stop words never count. */
export function highlightRanges(text: string, terms: string[]): HighlightRange[] {
  const searchTerms = Array.from(new Set(terms.flatMap(splitSearchWords)))
    .filter((term) => !SETTINGS_SEARCH_STOP_WORDS.has(term))
    .map(toSearchWord)
  if (searchTerms.length === 0) return []

  return placedWords(text).flatMap(({ original, start }): HighlightRange[] => {
    const length = normalizedLength(toSearchWord(normalizeSearchText(original)), searchTerms)
    return length > 0 ? [[start, start + originalLength(original, length)]] : []
  })
}
