const WORD = /[^\s._\-/:=,;()"'\u2018\u2019\u201c\u201d!?@#&]+/
const COMBINING_MARKS = /[\u0300-\u036f]/g

export const SETTINGS_SEARCH_STOP_WORDS: ReadonlySet<string> = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'for',
  'from',
  'how',
  'i',
  'in',
  'is',
  'it',
  'my',
  'of',
  'on',
  'or',
  'the',
  'to',
  'what',
  'when',
  'why',
  'with',
  'you',
  'your',
])

export interface SearchWord {
  text: string
  forms: string[]
}

export interface PlacedWord {
  original: string
  start: number
}

export function normalizeSearchText(text: string): string {
  return text.normalize('NFD').replace(COMBINING_MARKS, '').toLowerCase()
}

export function placedWords(text: string): PlacedWord[] {
  const words: PlacedWord[] = []
  const pattern = new RegExp(WORD.source, 'g')
  for (let found = pattern.exec(text); found !== null; found = pattern.exec(text)) {
    words.push({ original: found[0], start: found.index })
  }
  return words
}

export function splitSearchWords(text: string): string[] {
  return placedWords(normalizeSearchText(text)).map(({ original }) => original)
}

// An `es` ending also tries dropping the `s` alone: `nodes` folds to `node` as `classes` folds to `class`.
function pluralForms(word: string): string[] {
  if (word.length > 4 && word.endsWith('es')) return [word.slice(0, -2), word.slice(0, -1)]
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return [word.slice(0, -1)]
  return [word]
}

export function toSearchWord(normalizedWord: string): SearchWord {
  return { text: normalizedWord, forms: pluralForms(normalizedWord) }
}

export function wordMatchesTerm(word: SearchWord, term: SearchWord): boolean {
  return word.text.startsWith(term.text) || term.forms.some((form) => word.forms.includes(form))
}

export function foldKey(key: string): string {
  return normalizeSearchText(key).replace(/[._-]/g, '.')
}
