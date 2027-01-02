import { SETTINGS_SEARCH_STOP_WORDS, normalizeSearchText, splitSearchWords } from './settings-search-text'

const KEY_SHAPE = /^[a-z0-9]+(?:[._-][a-z0-9]+)+$/
const SURROUNDING_BRACES = /^[\s{]+|[\s},]+$/g
const TRAILING_VALUE = /[:=][\s\S]*$/
// `= 30` or `= "30 seconds"` closing a query: one value. A colon stays a separator, as errors put words after it.
const TRAILING_ASSIGNED_VALUE =
  /\s*=\s*(?:"[^"]*"|'[^']*'|`[^`]*`|\u201c[^\u201d]*\u201d|\u2018[^\u2019]*\u2019|[^\s:=]+)\s*$/
const SURROUNDING_QUOTES = /^["'`\u2018\u2019\u201c\u201d\s]+|["'`\u2018\u2019\u201c\u201d\s]+$/g

export interface ParsedSettingsQuery {
  keyToken?: string
  terms: string[]
}

function keyTokenOf(raw: string): string | undefined {
  const candidate = normalizeSearchText(
    raw.replace(SURROUNDING_BRACES, '').replace(TRAILING_VALUE, '').replace(SURROUNDING_QUOTES, '')
  )
  return KEY_SHAPE.test(candidate) ? candidate : undefined
}

function withoutTrailingValue(raw: string): string {
  const stripped = raw.replace(TRAILING_ASSIGNED_VALUE, '')
  return splitSearchWords(stripped).length > 0 ? stripped : raw
}

function withoutStopWords(words: string[]): string[] {
  const kept = words.filter((word) => !SETTINGS_SEARCH_STOP_WORDS.has(word))
  return kept.length > 0 ? kept : words
}

export function parseSettingsQuery(raw: string): ParsedSettingsQuery {
  const keyToken = keyTokenOf(raw)
  if (keyToken !== undefined) return { keyToken, terms: Array.from(new Set(splitSearchWords(keyToken))) }
  return { terms: withoutStopWords(Array.from(new Set(splitSearchWords(withoutTrailingValue(raw))))) }
}
