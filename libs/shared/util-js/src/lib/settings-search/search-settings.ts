import { parseSettingsQuery } from './parse-settings-query'
import { type SearchWord, foldKey, splitSearchWords, toSearchWord, wordMatchesTerm } from './settings-search-text'

export interface SearchableSetting {
  key: string
  label?: string
  searchWords?: string[]
  sentence?: string
  details?: string
  useCase?: string
  choiceTexts?: string[]
  topicTitle?: string
  topicSearchWords?: string[]
}

export type SettingsSearchField = keyof SearchableSetting

/** Lower ranks first. A row takes the weakest tier among its terms. */
export const SETTINGS_SEARCH_TIER = {
  exactKey: 0,
  keyPrefix: 1,
  label: 2,
  searchWords: 3,
  sentence: 4,
  other: 5,
  topicSearchWords: 6,
} as const

const FIELD_TIERS: ReadonlyArray<[SettingsSearchField, number]> = [
  ['key', SETTINGS_SEARCH_TIER.label],
  ['label', SETTINGS_SEARCH_TIER.label],
  ['searchWords', SETTINGS_SEARCH_TIER.searchWords],
  ['sentence', SETTINGS_SEARCH_TIER.sentence],
  ['details', SETTINGS_SEARCH_TIER.other],
  ['useCase', SETTINGS_SEARCH_TIER.other],
  ['choiceTexts', SETTINGS_SEARCH_TIER.other],
  ['topicTitle', SETTINGS_SEARCH_TIER.other],
  ['topicSearchWords', SETTINGS_SEARCH_TIER.topicSearchWords],
]

export interface IndexedSettingField {
  field: SettingsSearchField
  tier: number
  words: SearchWord[]
}

export interface IndexedSetting {
  key: string
  position: number
  foldedKey: string
  foldedSearchWords: string[]
  fields: IndexedSettingField[]
}

export interface SettingsIndex {
  settings: IndexedSetting[]
}

export interface SettingsSearchMatch {
  tier: number
  fields: SettingsSearchField[]
  terms: string[]
}

export type SettingsSearchMode = 'all-words' | 'closest' | 'none'

export interface SettingsSearchResult {
  mode: SettingsSearchMode
  matches: Map<string, SettingsSearchMatch>
  /** Matched keys by tier, ties in catalogue order. Consumers keep category and topic order and sort inside a topic. */
  order: string[]
}

function textsOf(setting: SearchableSetting, field: SettingsSearchField): string[] {
  const value = setting[field]
  if (value === undefined) return []
  return Array.isArray(value) ? value : [value]
}

export function buildSettingsIndex(items: SearchableSetting[]): SettingsIndex {
  const seen = new Set<string>()
  const settings: IndexedSetting[] = []
  for (const item of items) {
    if (seen.has(item.key)) continue
    seen.add(item.key)
    settings.push({
      key: item.key,
      position: settings.length,
      foldedKey: foldKey(item.key),
      foldedSearchWords: (item.searchWords ?? []).map(foldKey),
      fields: FIELD_TIERS.map(([field, tier]) => ({
        field,
        tier,
        words: textsOf(item, field).flatMap(splitSearchWords).map(toSearchWord),
      })),
    })
  }
  return { settings }
}

interface TermsMatch {
  matchedTerms: string[]
  tier: number
  fields: SettingsSearchField[]
}

function matchTerms(setting: IndexedSetting, terms: SearchWord[]): TermsMatch {
  const matchedTerms: string[] = []
  const fields = new Set<SettingsSearchField>()
  let tier = -1
  for (const term of terms) {
    let bestTier: number | undefined
    for (const field of setting.fields) {
      if (!field.words.some((word) => wordMatchesTerm(word, term))) continue
      fields.add(field.field)
      bestTier = Math.min(bestTier ?? field.tier, field.tier)
    }
    if (bestTier === undefined) continue
    matchedTerms.push(term.text)
    tier = Math.max(tier, bestTier)
  }
  return { matchedTerms, tier, fields: FIELD_TIERS.map(([field]) => field).filter((field) => fields.has(field)) }
}

function toResult(
  mode: SettingsSearchMode,
  entries: Array<{ setting: IndexedSetting; match: SettingsSearchMatch }>
): SettingsSearchResult {
  const sorted = [...entries].sort((a, b) => a.match.tier - b.match.tier || a.setting.position - b.setting.position)
  return {
    mode: sorted.length > 0 ? mode : 'none',
    matches: new Map(sorted.map(({ setting, match }) => [setting.key, match])),
    order: sorted.map(({ setting }) => setting.key),
  }
}

function searchKeyToken(index: SettingsIndex, keyToken: string, terms: string[]) {
  const token = foldKey(keyToken)
  const exact = index.settings.filter(
    ({ foldedKey, foldedSearchWords }) => foldedKey === token || foldedSearchWords.includes(token)
  )
  const prefixed = exact.length > 0 ? [] : index.settings.filter(({ foldedKey }) => foldedKey.startsWith(token))
  return {
    exact: exact.map((setting) => ({
      setting,
      match: {
        tier: SETTINGS_SEARCH_TIER.exactKey,
        fields: [setting.foldedKey === token ? 'key' : 'searchWords'] as SettingsSearchField[],
        terms,
      },
    })),
    prefixed: new Map(
      prefixed.map((setting) => [
        setting.key,
        { tier: SETTINGS_SEARCH_TIER.keyPrefix, fields: ['key'] as SettingsSearchField[], terms },
      ])
    ),
  }
}

function toMatch(words: TermsMatch, prefixed?: SettingsSearchMatch): SettingsSearchMatch {
  if (!prefixed) return { tier: words.tier, fields: words.fields, terms: words.matchedTerms }
  return { ...prefixed, fields: Array.from(new Set([...prefixed.fields, ...words.fields])) }
}

/**
 * Every term must match, by word start or plural fold. When no setting has every term, the settings with the most
 * matched terms are kept as `closest`, provided they match at least 2 terms and two thirds of them.
 * A blank query (empty, spaces or punctuation only) is not a search: it returns every setting, and callers treat it
 * as no search at all.
 */
export function searchSettings(index: SettingsIndex, query: string): SettingsSearchResult {
  const { keyToken, terms } = parseSettingsQuery(query)
  if (keyToken === undefined && terms.length === 0) {
    return toResult(
      'all-words',
      index.settings.map((setting) => ({
        setting,
        match: { tier: SETTINGS_SEARCH_TIER.exactKey, fields: [], terms: [] },
      }))
    )
  }

  const keyMatches = keyToken === undefined ? undefined : searchKeyToken(index, keyToken, terms)
  if (keyMatches && keyMatches.exact.length > 0) return toResult('all-words', keyMatches.exact)

  const searchTerms = terms.map(toSearchWord)
  const wordMatches = index.settings.map((setting) => ({ setting, words: matchTerms(setting, searchTerms) }))
  const allWords = wordMatches.filter(
    ({ setting, words }) => words.matchedTerms.length === terms.length || keyMatches?.prefixed.has(setting.key)
  )
  if (allWords.length > 0) {
    return toResult(
      'all-words',
      allWords.map(({ setting, words }) => ({
        setting,
        match: toMatch(words, keyMatches?.prefixed.get(setting.key)),
      }))
    )
  }

  const most = Math.max(0, ...wordMatches.map(({ words }) => words.matchedTerms.length))
  if (most < 2 || 3 * most < 2 * terms.length) return toResult('none', [])
  return toResult(
    'closest',
    wordMatches
      .filter(({ words }) => words.matchedTerms.length === most)
      .map(({ setting, words }) => ({ setting, match: toMatch(words) }))
  )
}
