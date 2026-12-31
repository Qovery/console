import { type UseQueryResult } from '@tanstack/react-query'
import { useLocation, useNavigate, useParams } from '@tanstack/react-router'
import { type MouseEvent, useEffect, useMemo, useRef } from 'react'
import { match } from 'ts-pattern'
import { Badge, Button, Callout, EmptyState, Icon, SettingsCatalog } from '@qovery/shared/ui'
import { generateAdvancedSettingDocUrl, isForbiddenError, scrollToElement } from '@qovery/shared/util-js'
import { useClusterAdvancedSettingsContext } from '../../hooks/use-cluster-advanced-settings-context/use-cluster-advanced-settings-context'
import { useClusterAdvancedSettingsDefinitions } from '../../hooks/use-cluster-advanced-settings-definitions/use-cluster-advanced-settings-definitions'
import { useClusterAdvancedSettings } from '../../hooks/use-cluster-advanced-settings/use-cluster-advanced-settings'
import { useCluster } from '../../hooks/use-cluster/use-cluster'
import { ClusterAdvancedSettingsFeature } from '../cluster-advanced-settings-feature'
import { type AdvancedSettingsPageCategory, buildAdvancedSettingsPage } from './build-advanced-settings-page'

const OTHER_CATEGORY_DESCRIPTION = 'No description yet. Each one is listed by its key.'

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

function AdvancedSettingsCategories({ categories }: { categories: AdvancedSettingsPageCategory[] }) {
  const navigate = useNavigate()
  const locationHash = useLocation({ select: ({ hash }) => hash })
  const headerRef = useRef<HTMLDivElement>(null)
  const hashes = useMemo(() => categories.map(({ hash }) => hash), [categories])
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
          items={categories.map(({ hash, title, count }) => ({ id: hash, label: title, count }))}
          onItemClick={onTabClick}
        />
      </SettingsCatalog.Header>
      {categories.map((category) => (
        <SettingsCatalog.Category key={category.hash} id={category.hash} title={category.title}>
          {category.topics.map((topic, index) => (
            <SettingsCatalog.Topic
              key={topic.id ?? index}
              title={topic.title}
              description={category.isOther ? OTHER_CATEGORY_DESCRIPTION : topic.description}
            >
              {topic.rows.map((row) => (
                <SettingsCatalog.Row
                  key={row.key}
                  label={row.label}
                  settingKey={category.isOther ? undefined : row.key}
                  description={row.description}
                  details={row.details}
                  useCase={row.useCase}
                  field={row.valueText}
                  fieldNote={row.unsupportedReason}
                  badge={
                    row.unsupported && (
                      <Badge size="sm" variant="surface" color="neutral" className="font-medium">
                        Not supported
                      </Badge>
                    )
                  }
                  // The API can send an empty `docs_url`: it falls back like a missing one.
                  docsUrl={row.docsUrl || generateAdvancedSettingDocUrl(row.key, 'cluster')}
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

  const layoutQueries: UseQueryResult[] = [definitionsQuery, contextQuery, clusterQuery]
  const allQueries: UseQueryResult[] = [valuesQuery, ...layoutQueries]

  const settledStateRef = useRef<PageState | undefined>(undefined)

  const state: PageState = (() => {
    if (allQueries.some(isFirstLoad)) return 'loading'
    // Keeps today's form, and its unsaved edits, mounted while a failed query is fetched again.
    if (allQueries.some(isRetryingAfterError)) return settledStateRef.current ?? 'loading'
    if (valuesQuery.isLoadingError) {
      return isForbiddenError(valuesQuery.error) ? 'values-forbidden' : 'values-failed'
    }
    if (!categories) return 'layout-failed'
    return categories.length === 0 ? 'empty' : 'ready'
  })()

  useEffect(() => {
    settledStateRef.current = state
  }, [state])

  return match(state)
    .with('loading', () => <SettingsCatalog.Skeleton />)
    .with('values-forbidden', () => <ClusterAdvancedSettingsFeature />)
    .with('values-failed', () => (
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
    .with('layout-failed', () => (
      <div className="flex flex-col gap-8">
        <Callout.Root color="neutral">
          <Callout.Icon>
            <Icon iconName="circle-info" iconStyle="regular" />
          </Callout.Icon>
          <Callout.Text>This page's new layout couldn't load. Here are your settings as a list, by key.</Callout.Text>
          <Button
            size="sm"
            variant="plain"
            color="brand"
            className="-my-1"
            loading={isRefetchingFailed(layoutQueries)}
            onClick={() => refetchFailed(layoutQueries)}
          >
            Try again
          </Button>
        </Callout.Root>
        <ClusterAdvancedSettingsFeature />
      </div>
    ))
    .with('empty', () => <EmptyState icon="sliders" title="No advanced settings for this cluster" />)
    .with('ready', () => <AdvancedSettingsCategories categories={categories ?? []} />)
    .exhaustive()
}

export default ClusterAdvancedSettingsV2Feature
