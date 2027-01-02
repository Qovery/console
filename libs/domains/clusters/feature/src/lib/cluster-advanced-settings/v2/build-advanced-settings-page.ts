import equal from 'fast-deep-equal'
import {
  type AdvancedSettingContext,
  type AdvancedSettingLastChange,
  type AdvancedSettingUnmetRequirement,
  type AdvancedSettingsContextResponse,
  type Cluster,
  type ClusterAdvancedSettingDefinition,
  type ClusterAdvancedSettings,
  type ClusterAdvancedSettingsDefinitionsResponse,
} from 'qovery-typescript-axios'
import { match } from 'ts-pattern'
import { clusterKind } from './cluster-kind'
import { type UnsupportedChoice, choiceTitle } from './setting-choices'
import { type SettingDefault, defaultOf, fieldTypeOf, isChoiceDefinition } from './setting-codec'
import { fieldValueText } from './setting-number'
import { NOT_SET, maskSecretFields } from './setting-value-text'

export const OTHER_CATEGORY_HASH = 'other'
export const OTHER_CATEGORY_TITLE = 'Other'
export const POPULAR_CATEGORY_HASH = 'popular'
export const ALL_HASH = 'all'

const RESERVED_HASHES = [POPULAR_CATEGORY_HASH, ALL_HASH, OTHER_CATEGORY_HASH]
const MAX_POPULAR_ROWS = 10
const MIN_POPULAR_ROWS = 3

export interface AdvancedSettingsPageRow {
  key: string
  label: string
  description?: string
  valueText: string
  unsupported: boolean
  unsupportedReason?: string
  unsupportedChoices: UnsupportedChoice[]
  docsUrl?: string
  saved: unknown
  default: SettingDefault
  definition?: ClusterAdvancedSettingDefinition
  editable: boolean
  lockedReason?: string
  details?: string
  useCase?: string
  topicTitle?: string
  popularRank?: number
  unmetRequirements?: AdvancedSettingUnmetRequirement[]
  lastChange?: AdvancedSettingLastChange
  /** Both sides of each pair, whichever definition declares it. */
  conflictsWith?: string[]
}

export interface AdvancedSettingsPageTopic {
  id?: string
  title?: string
  description?: string
  rows: AdvancedSettingsPageRow[]
}

export interface AdvancedSettingsPageCategory {
  id?: string
  title: string
  hash: string
  isOther: boolean
  count: number
  topics: AdvancedSettingsPageTopic[]
}

export interface BuildAdvancedSettingsPageInput {
  definitions: ClusterAdvancedSettingsDefinitionsResponse
  context: AdvancedSettingsContextResponse
  values: ClusterAdvancedSettings
  cluster: Pick<Cluster, 'cloud_provider' | 'kubernetes'>
}

interface PlacedRow {
  row: AdvancedSettingsPageRow
  position?: number
}

// Computed over every API category, so a category's hash doesn't change when another one has no rows.
export function categoryHashes(categoryIds: string[]): string[] {
  const taken = new Set(RESERVED_HASHES)
  return categoryIds.map((categoryId) => {
    const base = categoryId.replace(/_/g, '-')
    let hash = base
    for (let suffix = 2; taken.has(hash); suffix++) hash = `${base}-${suffix}`
    taken.add(hash)
    return hash
  })
}

function topicKey(categoryId: string | undefined, topicId: string | undefined): string {
  return `${categoryId ?? ''}/${topicId ?? ''}`
}

function pushTo(rowsById: Map<string, PlacedRow[]>, id: string, placed: PlacedRow) {
  rowsById.set(id, [...(rowsById.get(id) ?? []), placed])
}

function byPosition(a: PlacedRow, b: PlacedRow): number {
  return (a.position ?? Infinity) - (b.position ?? Infinity) || a.row.key.localeCompare(b.row.key)
}

function isExcludedByClusterKind(definition: ClusterAdvancedSettingDefinition | undefined, kind: string | undefined) {
  const kinds = definition?.cluster_kinds ?? []
  return kind !== undefined && kinds.length > 0 && !kinds.includes(kind)
}

function conflictPartners(definitions: ClusterAdvancedSettingDefinition[]): Map<string, Set<string>> {
  const partners = new Map<string, Set<string>>()
  const add = (key: string, other: string) => partners.set(key, new Set([...(partners.get(key) ?? []), other]))
  for (const { key, conflicts_with = [] } of definitions) {
    for (const other of conflicts_with) {
      add(key, other)
      add(other, key)
    }
  }
  return partners
}

function buildRow({
  key,
  definition,
  context,
  values,
  kind,
  inOther,
  topicTitle,
  popularRank,
  conflictsWith,
}: {
  key: string
  definition?: ClusterAdvancedSettingDefinition
  context?: AdvancedSettingContext
  values: Record<string, unknown>
  kind?: string
  inOther: boolean
  topicTitle?: string
  popularRank?: number
  conflictsWith: string[]
}): AdvancedSettingsPageRow | undefined {
  const defaultValue = context?.default ?? definition?.default ?? null
  const hasValue = values[key] !== undefined
  const value = hasValue ? values[key] : defaultValue
  const unsupported = context?.supported === false || isExcludedByClusterKind(definition, kind)

  if (unsupported && equal(value, defaultValue)) return undefined

  const valueText = match({ locked: !hasValue && context?.editable === false, choice: isChoiceDefinition(definition) })
    .with({ locked: true }, () => NOT_SET)
    .with({ choice: true }, () => choiceTitle(value, { key, definition }))
    .otherwise(() => fieldValueText(value, definition))

  return {
    key,
    label: inOther ? key : definition?.label || key,
    description: definition?.summary || undefined,
    valueText,
    unsupported,
    unsupportedReason: (unsupported && context?.unsupported_reason) || undefined,
    unsupportedChoices: (context?.unsupported_choices ?? []).map(({ value: choice, unsupported_reason }) => ({
      value: choice ?? null,
      reason: unsupported_reason ?? '',
    })),
    docsUrl: definition?.docs_url ?? undefined,
    // Secret fields only exist on object settings, which stay read only: the masked value is enough.
    saved: maskSecretFields(value, definition?.secret_fields ?? []),
    default: defaultOf(definition, context),
    definition,
    editable: context?.editable !== false && !unsupported && fieldTypeOf(definition) !== undefined,
    lockedReason: context?.locked_reason || undefined,
    details: definition?.details || undefined,
    useCase: definition?.use_case || undefined,
    topicTitle,
    popularRank,
    unmetRequirements: context?.unmet_requirements ?? [],
    lastChange: context?.last_change ?? undefined,
    conflictsWith,
  }
}

// The cap applies to the API's ranks: a ranked key this cluster doesn't show leaves its place empty.
function topPopularRanks(definitions: ClusterAdvancedSettingDefinition[]): Map<string, number> {
  return new Map(
    definitions
      .flatMap(({ key, popular_rank }) => (popular_rank == null ? [] : [{ key, rank: popular_rank }]))
      .sort((a, b) => a.rank - b.rank || a.key.localeCompare(b.key))
      .slice(0, MAX_POPULAR_ROWS)
      .map(({ key, rank }) => [key, rank])
  )
}

function toTopic(topic: Omit<AdvancedSettingsPageTopic, 'rows'>, placed: PlacedRow[]): AdvancedSettingsPageTopic {
  return { ...topic, rows: [...placed].sort(byPosition).map(({ row }) => row) }
}

function toCategory(
  category: Omit<AdvancedSettingsPageCategory, 'count' | 'topics'>,
  topics: AdvancedSettingsPageTopic[]
): AdvancedSettingsPageCategory | undefined {
  const shownTopics = topics.filter(({ rows }) => rows.length > 0)
  const count = shownTopics.reduce((total, { rows }) => total + rows.length, 0)
  return count > 0 ? { ...category, count, topics: shownTopics } : undefined
}

export function buildAdvancedSettingsPage({
  definitions,
  context,
  values,
  cluster,
}: BuildAdvancedSettingsPageInput): AdvancedSettingsPageCategory[] {
  const kind = clusterKind(cluster)
  const valuesByKey: Record<string, unknown> = { ...values }
  const categories = definitions.categories ?? []
  const definitionsByKey = new Map((definitions.settings ?? []).map((definition) => [definition.key, definition]))
  const contextByKey = new Map((context.settings ?? []).map((setting) => [setting.key, setting]))
  const keys = new Set([...definitionsByKey.keys(), ...Object.keys(valuesByKey)])
  const popularRanks = topPopularRanks(definitions.settings ?? [])
  const partnersByKey = conflictPartners(definitions.settings ?? [])

  const rowsByTopic = new Map<string, PlacedRow[]>()
  const untitledRowsByCategory = new Map<string, PlacedRow[]>()
  const otherRows: PlacedRow[] = []

  for (const key of keys) {
    const definition = definitionsByKey.get(key)
    const category = categories.find(({ id }) => id !== undefined && id === definition?.category)
    const topic = category?.topics?.find(({ id }) => id !== undefined && id === definition?.topic)
    const row = buildRow({
      key,
      definition,
      context: contextByKey.get(key),
      values: valuesByKey,
      kind,
      inOther: !category,
      topicTitle: topic?.title || category?.title || undefined,
      popularRank: popularRanks.get(key),
      conflictsWith: [...(partnersByKey.get(key) ?? [])],
    })
    if (!row) continue

    const placed = { row, position: definition?.position }
    if (!category) otherRows.push(placed)
    else if (topic?.id) pushTo(rowsByTopic, topicKey(category.id, topic.id), placed)
    else pushTo(untitledRowsByCategory, category.id ?? '', placed)
  }

  const hashes = categoryHashes(categories.map(({ id }) => id ?? ''))
  const apiCategories = categories.map((category, index) =>
    toCategory({ id: category.id, title: category.title ?? '', hash: hashes[index], isOther: false }, [
      ...(category.topics ?? []).map((topic) =>
        toTopic(
          { id: topic.id, title: topic.title, description: topic.description || undefined },
          rowsByTopic.get(topicKey(category.id, topic.id)) ?? []
        )
      ),
      toTopic({}, untitledRowsByCategory.get(category.id ?? '') ?? []),
    ])
  )
  const otherCategory = toCategory({ title: OTHER_CATEGORY_TITLE, hash: OTHER_CATEGORY_HASH, isOther: true }, [
    toTopic({}, otherRows),
  ])

  return [...apiCategories, otherCategory].filter(
    (category): category is AdvancedSettingsPageCategory => category !== undefined
  )
}

export function filterRows(
  categories: AdvancedSettingsPageCategory[],
  predicate: (row: AdvancedSettingsPageRow) => boolean
): AdvancedSettingsPageCategory[] {
  return categories.flatMap(
    (category) =>
      toCategory(
        category,
        category.topics.map((topic) => ({ ...topic, rows: topic.rows.filter(predicate) }))
      ) ?? []
  )
}

export function popularRows(categories: AdvancedSettingsPageCategory[]): AdvancedSettingsPageRow[] {
  const ranked = categories
    .filter(({ isOther }) => !isOther)
    .flatMap(({ topics }) => topics.flatMap(({ rows }) => rows))
    .filter(
      (row): row is AdvancedSettingsPageRow & { popularRank: number } =>
        !row.unsupported && row.popularRank !== undefined
    )
    .sort((a, b) => a.popularRank - b.popularRank || a.key.localeCompare(b.key))
  return ranked.length < MIN_POPULAR_ROWS ? [] : ranked
}
