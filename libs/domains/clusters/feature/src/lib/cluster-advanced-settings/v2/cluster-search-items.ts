import { type AdvancedSettingChoice, type ClusterAdvancedSettingsDefinitionsResponse } from 'qovery-typescript-axios'
import { type SearchableSetting, type SettingsSearchResult } from '@qovery/shared/util-js'
import { type AdvancedSettingsPageCategory, type AdvancedSettingsPageRow } from './build-advanced-settings-page'

function choiceTexts(choices: AdvancedSettingChoice[]): string[] {
  return choices.flatMap(({ title, value }) => [
    ...(title ? [title] : []),
    ...(['string', 'number', 'boolean'].includes(typeof value) ? [String(value)] : []),
  ])
}

function topicSearchWords(
  definitions: ClusterAdvancedSettingsDefinitionsResponse,
  categoryId: string | undefined,
  topicId: string | undefined
): string[] {
  if (categoryId === undefined || topicId === undefined) return []
  const category = (definitions.categories ?? []).find(({ id }) => id === categoryId)
  return category?.topics?.find(({ id }) => id === topicId)?.search_words ?? []
}

/** The page's rows, in page order, as the settings search reads them. */
export function clusterSearchItems(
  categories: AdvancedSettingsPageCategory[],
  definitions: ClusterAdvancedSettingsDefinitionsResponse
): SearchableSetting[] {
  return categories.flatMap((category) =>
    category.topics.flatMap((topic) => {
      const topicWords = topicSearchWords(definitions, category.id, topic.id)
      return topic.rows.map((row) => ({
        key: row.key,
        label: row.label,
        searchWords: row.definition?.search_words ?? [],
        sentence: row.description,
        details: row.details,
        useCase: row.useCase,
        choiceTexts: choiceTexts(row.definition?.choices ?? []),
        topicTitle: topic.title,
        topicSearchWords: topicWords,
      }))
    })
  )
}

export function matchesSettingsSearch(result: SettingsSearchResult): (row: AdvancedSettingsPageRow) => boolean {
  return (row) => result.matches.has(row.key)
}
