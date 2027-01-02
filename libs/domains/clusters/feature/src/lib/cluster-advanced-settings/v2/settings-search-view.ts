import {
  type HighlightRange,
  type SettingsSearchField,
  type SettingsSearchMatch,
  highlightRanges,
} from '@qovery/shared/util-js'
import {
  type AdvancedSettingsPageCategory,
  type AdvancedSettingsPageRow,
  filterRows,
} from './build-advanced-settings-page'

const SHOWN_FIELDS: SettingsSearchField[] = ['key', 'label', 'sentence']
const DETAILS_FIELDS: SettingsSearchField[] = ['details', 'useCase']
const TOPIC_FIELDS: SettingsSearchField[] = ['topicTitle', 'topicSearchWords']

export function settingRowId(key: string): string {
  return `setting-${key}`
}

/** The rows that pass, each topic's rows by search rank; categories and topics keep page order. */
export function searchView(
  categories: AdvancedSettingsPageCategory[],
  predicate: (row: AdvancedSettingsPageRow) => boolean,
  order: readonly string[]
): AdvancedSettingsPageCategory[] {
  const rank = new Map(order.map((key, index) => [key, index]))
  const byRank = (a: AdvancedSettingsPageRow, b: AdvancedSettingsPageRow) =>
    (rank.get(a.key) ?? Infinity) - (rank.get(b.key) ?? Infinity)
  return filterRows(categories, predicate).map((category) => ({
    ...category,
    topics: category.topics.map((topic) => ({ ...topic, rows: [...topic.rows].sort(byRank) })),
  }))
}

/** A match hidden under Details, with nothing shown on the row that explains it. */
export function opensDetails({ fields }: SettingsSearchMatch): boolean {
  return fields.some((field) => DETAILS_FIELDS.includes(field)) && !fields.some((field) => SHOWN_FIELDS.includes(field))
}

// A row found through its topic alone marks the topic heading: its title's words, or the whole title for topic words.
export function topicTitleRanges(
  title: string | undefined,
  rows: AdvancedSettingsPageRow[],
  matches: ReadonlyMap<string, SettingsSearchMatch>
): HighlightRange[] | undefined {
  if (!title) return undefined
  const topicOnly = rows.flatMap(({ key }) => {
    const match = matches.get(key)
    return match && match.fields.length > 0 && match.fields.every((field) => TOPIC_FIELDS.includes(field))
      ? [match]
      : []
  })
  if (topicOnly.length === 0) return undefined
  if (topicOnly.some(({ fields }) => !fields.includes('topicTitle'))) return [[0, title.length]]
  return highlightRanges(
    title,
    topicOnly.flatMap(({ terms }) => terms)
  )
}
