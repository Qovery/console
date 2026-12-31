import { type UseQueryResult } from '@tanstack/react-query'
import { useLocation, useNavigate, useParams } from '@tanstack/react-router'
import { type MouseEvent, useEffect, useMemo, useRef, useState } from 'react'
import { match } from 'ts-pattern'
import { Button, EmptyState, SettingsCatalog } from '@qovery/shared/ui'
import { isForbiddenError, scrollToElement } from '@qovery/shared/util-js'
import { useClusterAdvancedSettingsContext } from '../../hooks/use-cluster-advanced-settings-context/use-cluster-advanced-settings-context'
import { useClusterAdvancedSettingsDefinitions } from '../../hooks/use-cluster-advanced-settings-definitions/use-cluster-advanced-settings-definitions'
import { useClusterAdvancedSettings } from '../../hooks/use-cluster-advanced-settings/use-cluster-advanced-settings'
import { useCluster } from '../../hooks/use-cluster/use-cluster'
import { ClusterAdvancedSettingsFeature } from '../cluster-advanced-settings-feature'
import {
  type AdvancedSettingsPageCategory,
  type AdvancedSettingsPageRow,
  POPULAR_CATEGORY_HASH,
  buildAdvancedSettingsPage,
  popularRows,
} from './build-advanced-settings-page'
import { type DraftAction, type Drafts, discardedDraftMessage, useAdvancedSettingsDrafts } from './setting-drafts'
import { SettingRow } from './setting-row'

const OTHER_CATEGORY_DESCRIPTION = 'No description yet. Each one is listed by its key.'
const POPULAR_CATEGORY_TITLE = 'Popular'
const POPULAR_CATEGORY_DESCRIPTION = 'What Qovery customers change most often.'

type PageState = 'loading' | 'values-forbidden' | 'values-failed' | 'layout-failed' | 'empty' | 'ready'

// A settled query without data failed too: the cluster list can load without this cluster.
function failedQueries(queries: UseQueryResult[]) {
  return queries.filter(({ data }) => data === undefined)
}

function refetchFailed(queries: UseQueryResult[]) {
  failedQueries(queries).forEach(({ refetch }) => refetch())
}

function isRefetchingFailed(queries: UseQueryResult[]) {
  return failedQueries(queries).some(({ isFetching }) => isFetching)
}

// Refetching a query that never had data puts it back to `loading` and clears its error.
function isRetryingAfterError({ isLoading, errorUpdateCount }: UseQueryResult) {
  return isLoading && errorUpdateCount > 0
}

function isFirstLoad(query: UseQueryResult) {
  return query.isLoading && !isRetryingAfterError(query)
}

interface AdvancedSettingsCategoriesProps {
  categories: AdvancedSettingsPageCategory[]
  popular: AdvancedSettingsPageRow[]
  drafts: Drafts
  dispatch: (action: DraftAction) => void
  announce: (message: string) => void
}

function AdvancedSettingsCategories({
  categories,
  popular,
  drafts,
  dispatch,
  announce,
}: AdvancedSettingsCategoriesProps) {
  const navigate = useNavigate()
  const locationHash = useLocation({ select: ({ hash }) => hash })
  const headerRef = useRef<HTMLDivElement>(null)
  const navItems = useMemo(
    () => [
      ...(popular.length > 0
        ? [{ id: POPULAR_CATEGORY_HASH, label: POPULAR_CATEGORY_TITLE, count: popular.length }]
        : []),
      ...categories.map(({ hash, title, count }) => ({ id: hash, label: title, count })),
    ],
    [categories, popular]
  )
  const hashes = useMemo(() => navItems.map(({ id }) => id), [navItems])
  const { currentId, setCurrentId } = SettingsCatalog.useSettingsScrollSpy({ ids: hashes, headerRef })
  const initialHashRef = useRef(locationHash)

  // A passive effect, so it runs after the organization layout's scroll to top (a layout effect).
  useEffect(() => {
    const initialHash = initialHashRef.current
    initialHashRef.current = ''
    if (initialHash && hashes.includes(initialHash)) {
      document.getElementById(initialHash)?.scrollIntoView({ behavior: 'instant', block: 'start' })
    }
  }, [hashes])

  const onTabClick = (hash: string, event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    setCurrentId(hash)
    scrollToElement(document.getElementById(hash), 'start')
    navigate({ hash, search: true, replace: true, hashScrollIntoView: false, resetScroll: false })
    document.getElementById(`${hash}-heading`)?.focus({ preventScroll: true })
  }

  return (
    <div className="flex flex-col gap-8">
      <SettingsCatalog.Header ref={headerRef}>
        <SettingsCatalog.Nav
          ariaLabel="Setting categories"
          currentId={currentId}
          items={navItems}
          onItemClick={onTabClick}
        />
      </SettingsCatalog.Header>
      {popular.length > 0 && (
        <SettingsCatalog.Category id={POPULAR_CATEGORY_HASH} title={POPULAR_CATEGORY_TITLE}>
          <SettingsCatalog.Topic description={POPULAR_CATEGORY_DESCRIPTION}>
            {popular.map((row) => (
              <SettingRow
                key={row.key}
                row={row}
                draft={drafts[row.key]}
                context={row.topicTitle}
                dispatch={dispatch}
                announce={announce}
              />
            ))}
          </SettingsCatalog.Topic>
        </SettingsCatalog.Category>
      )}
      {categories.map((category) => (
        <SettingsCatalog.Category key={category.hash} id={category.hash} title={category.title}>
          {category.topics.map((topic, index) => (
            <SettingsCatalog.Topic
              key={topic.id ?? index}
              title={topic.title}
              description={category.isOther ? OTHER_CATEGORY_DESCRIPTION : topic.description}
            >
              {topic.rows.map((row) => (
                <SettingRow
                  key={row.key}
                  row={row}
                  draft={drafts[row.key]}
                  showKey={!category.isOther}
                  dispatch={dispatch}
                  announce={announce}
                />
              ))}
            </SettingsCatalog.Topic>
          ))}
        </SettingsCatalog.Category>
      ))}
    </div>
  )
}

export function ClusterAdvancedSettingsV2Feature() {
  const { organizationId = '', clusterId = '' } = useParams({ strict: false })

  const valuesQuery = useClusterAdvancedSettings({ organizationId, clusterId })
  const definitionsQuery = useClusterAdvancedSettingsDefinitions()
  const contextQuery = useClusterAdvancedSettingsContext({ organizationId, clusterId })
  const clusterQuery = useCluster({ organizationId, clusterId })
  const [announcement, setAnnouncement] = useState('')

  const { data: values } = valuesQuery
  const { data: definitions } = definitionsQuery
  const { data: context } = contextQuery
  const { data: cluster } = clusterQuery

  const categories = useMemo(
    () =>
      values && definitions && context && cluster
        ? buildAdvancedSettingsPage({ definitions, context, values, cluster })
        : undefined,
    [values, definitions, context, cluster]
  )
  const rows = useMemo(() => categories?.flatMap(({ topics }) => topics.flatMap((topic) => topic.rows)), [categories])
  const [drafts, dispatch, discarded] = useAdvancedSettingsDrafts(clusterId, rows)
  const popular = useMemo(() => (categories ? popularRows(categories) : []), [categories])

  const layoutQueries: UseQueryResult[] = [definitionsQuery, contextQuery, clusterQuery]
  const allQueries: UseQueryResult[] = [valuesQuery, ...layoutQueries]

  const settledStateRef = useRef<PageState | undefined>(undefined)

  const state: PageState = (() => {
    if (allQueries.some(isFirstLoad)) return 'loading'
    // Keeps the settled page, today's form and its unsaved edits included, mounted while a failed query is fetched again.
    if (allQueries.some(isRetryingAfterError)) return settledStateRef.current ?? 'loading'
    if (valuesQuery.isLoadingError) {
      return isForbiddenError(valuesQuery.error) ? 'values-forbidden' : 'values-failed'
    }
    if (!categories) return 'layout-failed'
    return categories.length === 0 ? 'empty' : 'ready'
  })()

  // Clears before announcing: effects run in order, and a discard can come with the return to `ready`.
  useEffect(() => {
    if (state === 'ready' && settledStateRef.current !== 'ready') setAnnouncement('')
    settledStateRef.current = state
  }, [state])

  useEffect(() => {
    setAnnouncement('')
  }, [clusterId])

  useEffect(() => {
    if (discarded.length > 0) setAnnouncement(discarded.map(discardedDraftMessage).join('. '))
  }, [discarded])

  const content = match(state)
    .with('loading', () => <SettingsCatalog.Skeleton />)
    .with('values-forbidden', () => <ClusterAdvancedSettingsFeature />)
    .with('values-failed', 'layout-failed', () => (
      <EmptyState
        icon="cloud-exclamation"
        title="Advanced settings couldn't load"
        description="Your settings are safe. Try again in a moment."
      >
        <Button
          size="md"
          variant="outline"
          color="neutral"
          loading={isRefetchingFailed(allQueries)}
          onClick={() => refetchFailed(allQueries)}
        >
          Try again
        </Button>
      </EmptyState>
    ))
    .with('empty', () => <EmptyState icon="sliders" title="No advanced settings for this cluster" />)
    .with('ready', () => (
      <AdvancedSettingsCategories
        categories={categories ?? []}
        popular={popular}
        drafts={drafts}
        dispatch={dispatch}
        announce={setAnnouncement}
      />
    ))
    .exhaustive()

  return (
    <>
      {/* Outside the state match: a dropped draft can empty the page, and its announcement must still be read. */}
      <div role="status" className="sr-only">
        {announcement}
      </div>
      {content}
    </>
  )
}

export default ClusterAdvancedSettingsV2Feature
