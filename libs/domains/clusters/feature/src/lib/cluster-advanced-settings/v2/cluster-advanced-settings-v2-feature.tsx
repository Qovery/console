import { type UseQueryResult } from '@tanstack/react-query'
import { useBlocker, useLocation, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { type MouseEvent, type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { match } from 'ts-pattern'
import { Button, EmptyState, SettingsCatalog, StickyActionFormToaster, toast } from '@qovery/shared/ui'
import { isForbiddenError, pluralize, scrollToElement } from '@qovery/shared/util-js'
import { useClusterAdvancedSettingsContext } from '../../hooks/use-cluster-advanced-settings-context/use-cluster-advanced-settings-context'
import { useClusterAdvancedSettingsDefinitions } from '../../hooks/use-cluster-advanced-settings-definitions/use-cluster-advanced-settings-definitions'
import { useClusterAdvancedSettings } from '../../hooks/use-cluster-advanced-settings/use-cluster-advanced-settings'
import { useCluster } from '../../hooks/use-cluster/use-cluster'
import { usePatchClusterAdvancedSettings } from '../../hooks/use-patch-cluster-advanced-settings/use-patch-cluster-advanced-settings'
import { ClusterAdvancedSettingsFeature } from '../cluster-advanced-settings-feature'
import {
  ALL_HASH,
  type AdvancedSettingsPageCategory,
  type AdvancedSettingsPageRow,
  POPULAR_CATEGORY_HASH,
  buildAdvancedSettingsPage,
  filterRows,
  popularRows,
} from './build-advanced-settings-page'
import { customizedCount, isShownWhenCustomized, noCustomizedDescription, uncertainDifferCount } from './customized'
import { buildSaveRequest } from './save-request'
import { type DraftAction, type Drafts, discardedDraftMessage, useAdvancedSettingsDrafts } from './setting-drafts'
import { settingFieldNotes } from './setting-field-notes'
import { SettingRow } from './setting-row'

const OTHER_CATEGORY_DESCRIPTION = 'No description yet. Each one is listed by its key.'
const POPULAR_CATEGORY_TITLE = 'Popular'
const POPULAR_CATEGORY_DESCRIPTION = 'What Qovery customers change most often.'
const ALL_TAB_LABEL = 'All'
const ADVANCED_SETTINGS_PATH = '/organization/$organizationId/cluster/$clusterId/settings/advanced-settings'
// Matches SettingsCatalog.Header's sticky `top`, so the catalog lands just under the layout's tab bar.
const CATALOG_SCROLL_MARGIN_CLASS_NAME = 'scroll-mt-[calc(2.75rem+1px)]'
const ADVANCED_SETTINGS_ROUTE_ID =
  '/_authenticated/organization/$organizationId/cluster/$clusterId/settings/advanced-settings'
const LEAVE_UNSAVED_CHANGES_MESSAGE =
  'You have unsaved changes on these advanced settings. Leave the page and discard them?'
const SAVE_FAILED_MESSAGE = "Couldn't save. Your changes are still here."
const SAVE_KEY_SHORTCUTS = 'Control+S Meta+S'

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

function settingField(container: HTMLElement | null, key: string): HTMLElement | null | undefined {
  const fields = container?.querySelectorAll<HTMLElement>('[data-setting-field]') ?? []
  return Array.from(fields)
    .find(({ dataset }) => dataset.settingField === key)
    ?.querySelector<HTMLElement>('button, input')
}

function saveBar(container: HTMLElement | null): HTMLElement | null | undefined {
  return container?.querySelector<HTMLElement>('[data-testid="sticky-action-form-toaster"]')
}

// The bar hides once nothing is left: focus goes to a setting rather than back to <body>.
// A multi-line value has no field, so the next setting with one takes it, or else the first heading.
function keepFocusOnPage(container: HTMLElement | null, rows: AdvancedSettingsPageRow[], keys: string[]) {
  const active = document.activeElement
  if (active && active !== document.body && !saveBar(container)?.contains(active)) return
  const changedRows = rows.filter(({ key }) => keys.includes(key))
  const candidates = [...changedRows, ...rows.slice(Math.max(rows.indexOf(changedRows[0]), 0)), ...rows]
  const target =
    candidates.map(({ key }) => settingField(container, key)).find(Boolean) ??
    container?.querySelector<HTMLElement>('[id$="-heading"][tabindex="-1"]')
  target?.focus({ preventScroll: true })
}

function isSaveShortcut(event: KeyboardEvent): boolean {
  return (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 's'
}

function isModalOpen(): boolean {
  return document.querySelector('[role="dialog"], [role="alertdialog"]') !== null
}

interface SaveBarProps {
  rows: AdvancedSettingsPageRow[]
  drafts: Drafts
  dispatch: (action: DraftAction) => void
  announce: (message: string) => void
  containerRef: RefObject<HTMLDivElement | null>
}

function SaveBar({ rows, drafts, dispatch, announce, containerRef }: SaveBarProps) {
  const { organizationId = '', clusterId = '' } = useParams({ strict: false })
  const { mutate, isLoading } = usePatchClusterAdvancedSettings()
  // `Button loading` still lets Enter through, and Ctrl/Cmd+S never reaches the button.
  const isSavingRef = useRef(false)
  const saveRef = useRef<{ organizationId: string; clusterId: string; save: () => void }>(undefined)
  const focusAfterCommitRef = useRef<string[]>(undefined)
  const count = Object.keys(drafts).length
  const visible = count > 0

  const save = () => {
    if (isSavingRef.current) return
    const request = buildSaveRequest(drafts, rows)
    if (request.type === 'nothing') return
    if (request.type === 'fix') {
      const field = settingField(containerRef.current, request.keys[0])
      scrollToElement(field, 'center')
      field?.focus({ preventScroll: true })
      return
    }
    isSavingRef.current = true
    const sentKeys = Object.keys(request.sent)
    // The toast outlives a move to another cluster: Try again then saves nothing.
    const saveAgain = () => {
      const current = saveRef.current
      if (current?.organizationId === organizationId && current.clusterId === clusterId) current.save()
    }
    mutate(
      { organizationId, clusterId, patchRequest: request.patchRequest },
      {
        onSuccess(stored) {
          dispatch({ type: 'saved', clusterId, sent: request.sent, stored: { ...stored } })
          const title = sentKeys.length === 1 ? 'Setting saved' : `${sentKeys.length} settings saved`
          announce(title)
          toast('success', title, 'Applied at the next cluster update.')
          focusAfterCommitRef.current = sentKeys
        },
        // The error is never read here: it can carry the request, and the generic message fits every failure.
        onError() {
          announce(SAVE_FAILED_MESSAGE)
          toast('error', SAVE_FAILED_MESSAGE, undefined, saveAgain, 'Try again')
        },
        onSettled() {
          isSavingRef.current = false
        },
      }
    )
  }

  const discard = () => {
    const keys = Object.keys(drafts)
    dispatch({ type: 'discard', keys })
    announce('Changes discarded')
    focusAfterCommitRef.current = keys
  }

  // After the commit: a field focused before it can be unmounted by it, as a value turns multi-line again.
  useLayoutEffect(() => {
    const keys = focusAfterCommitRef.current
    if (!keys) return
    focusAfterCommitRef.current = undefined
    keepFocusOnPage(containerRef.current, rows, keys)
  }, [drafts, rows, containerRef])

  // Try again and the shortcut save the drafts as they are now; after leaving the page, they do nothing.
  useEffect(() => {
    saveRef.current = { organizationId, clusterId, save }
    return () => {
      saveRef.current = undefined
    }
  })

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isSaveShortcut(event) || isModalOpen()) return
      event.preventDefault()
      if (!event.repeat) saveRef.current?.save()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  // The bar takes no aria props, so the shortcut goes on its native Save button.
  useEffect(() => {
    if (!visible) return
    saveBar(containerRef.current)
      ?.querySelector('[data-testid="submit-button"]')
      ?.setAttribute('aria-keyshortcuts', SAVE_KEY_SHORTCUTS)
  }, [visible, containerRef])

  return (
    <StickyActionFormToaster
      visible={visible}
      description={`${count} unsaved ${pluralize(count, 'change')}`}
      resetLabel="Discard"
      onReset={discard}
      submitLabel="Save"
      onSubmit={save}
      disabledValidation={false}
      loading={isLoading}
    />
  )
}

interface AdvancedSettingsCategoriesProps {
  categories: AdvancedSettingsPageCategory[]
  popular: AdvancedSettingsPageRow[]
  rows: AdvancedSettingsPageRow[]
  drafts: Drafts
  dispatch: (action: DraftAction) => void
  announce: (message: string) => void
}

function totalCount(categories: AdvancedSettingsPageCategory[]) {
  return categories.reduce((total, { count }) => total + count, 0)
}

function settingsText(count: number) {
  return count === 1 ? ' setting' : ' settings'
}

function CustomizedButton({ on, count, onClick }: { on: boolean; count: number; onClick: () => void }) {
  return (
    <Button
      type="button"
      size="md"
      variant={on ? 'surface' : 'outline'}
      color={on ? 'brand' : 'neutral'}
      className="shrink-0 whitespace-nowrap"
      aria-pressed={on}
      onClick={onClick}
    >
      Customized
      <span className="sr-only">, </span>
      <span className={on ? undefined : 'text-neutral-subtle'}>
        {count}
        <span className="sr-only">{settingsText(count)}</span>
      </span>
    </Button>
  )
}

function AdvancedSettingsCategories({
  categories,
  popular,
  rows,
  drafts,
  dispatch,
  announce,
}: AdvancedSettingsCategoriesProps) {
  const navigate = useNavigate({ from: ADVANCED_SETTINGS_PATH })
  const locationHash = useLocation({ select: ({ hash }) => hash })
  const isCustomizedOn = useSearch({ strict: false, select: ({ customized }) => customized === true })
  const catalogRef = useRef<HTMLDivElement>(null)
  const headerRef = useRef<HTMLDivElement>(null)
  const customizedTotal = useMemo(() => customizedCount(categories), [categories])
  const customizedCategories = useMemo(
    () => filterRows(categories, isShownWhenCustomized(drafts)),
    [categories, drafts]
  )
  const shownCategories = isCustomizedOn ? customizedCategories : categories
  const navItems = useMemo(
    () =>
      isCustomizedOn
        ? [
            { id: ALL_HASH, label: ALL_TAB_LABEL, count: totalCount(customizedCategories) },
            ...customizedCategories.map(({ hash, title, count }) => ({ id: hash, label: title, count })),
          ]
        : [
            ...(popular.length > 0
              ? [{ id: POPULAR_CATEGORY_HASH, label: POPULAR_CATEGORY_TITLE, count: popular.length }]
              : []),
            ...categories.map(({ hash, title, count }) => ({ id: hash, label: title, count })),
          ],
    [isCustomizedOn, categories, customizedCategories, popular]
  )
  const hashes = useMemo(() => navItems.map(({ id }) => id), [navItems])
  const { currentId: spiedId, setCurrentId } = SettingsCatalog.useSettingsScrollSpy({
    ids: isCustomizedOn ? [] : hashes,
    headerRef,
  })
  const narrowedId = customizedCategories.some(({ hash }) => hash === locationHash) ? locationHash : ALL_HASH
  const currentId = isCustomizedOn ? narrowedId : spiedId
  const initialHashRef = useRef(locationHash)
  const notes = settingFieldNotes(
    categories.flatMap(({ topics }) => topics.flatMap(({ rows }) => rows)),
    drafts
  )

  // A passive effect, so it runs after the organization layout's scroll to top (a layout effect).
  useEffect(() => {
    const initialHash = initialHashRef.current
    initialHashRef.current = ''
    if (!isCustomizedOn && initialHash && hashes.includes(initialHash)) {
      document.getElementById(initialHash)?.scrollIntoView({ behavior: 'instant', block: 'start' })
    }
  }, [hashes, isCustomizedOn])

  // A hash with no tab in the narrowed list leaves the URL: a reload must not land on a tab that isn't there.
  const isStaleHash = isCustomizedOn && locationHash !== '' && locationHash !== narrowedId
  useEffect(() => {
    if (isStaleHash) navigate({ search: true, replace: true, hashScrollIntoView: false, resetScroll: false })
  }, [isStaleHash, navigate])

  // The router renders a narrowed tab after the click: a heading it brings back is focused once it is there.
  const pendingFocusRef = useRef<string | undefined>(undefined)
  useEffect(() => {
    const heading = pendingFocusRef.current && document.getElementById(pendingFocusRef.current)
    if (!heading) return
    pendingFocusRef.current = undefined
    heading.focus({ preventScroll: true })
  })

  const focusNarrowedHeading = (hash: string) => {
    const shownHash = hash === ALL_HASH ? customizedCategories[0]?.hash : hash
    if (!shownHash) return
    const headingId = `${shownHash}-heading`
    const heading = document.getElementById(headingId)
    if (heading) heading.focus({ preventScroll: true })
    else pendingFocusRef.current = headingId
  }

  const scrollToCatalogTop = () => {
    const catalog = catalogRef.current
    const header = headerRef.current
    if (!catalog || !header) return
    if (catalog.getBoundingClientRect().top < header.getBoundingClientRect().top) scrollToElement(catalog, 'start')
  }

  const onTabClick = (hash: string, event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    pendingFocusRef.current = undefined
    if (isCustomizedOn) {
      navigate({ hash, search: true, replace: true, hashScrollIntoView: false, resetScroll: false })
      scrollToCatalogTop()
      focusNarrowedHeading(hash)
      return
    }
    setCurrentId(hash)
    scrollToElement(document.getElementById(hash), 'start')
    navigate({ hash, search: true, replace: true, hashScrollIntoView: false, resetScroll: false })
    document.getElementById(`${hash}-heading`)?.focus({ preventScroll: true })
  }

  const toggleCustomized = () => {
    const on = !isCustomizedOn
    pendingFocusRef.current = undefined
    navigate({
      search: (search) => ({ ...search, customized: on ? true : undefined }),
      replace: true,
      hashScrollIntoView: false,
      resetScroll: false,
    })
    const shown = totalCount(customizedCategories)
    announce(on ? `${shown} customized${settingsText(shown)} shown` : 'All settings shown')
    scrollToCatalogTop()
  }

  const visibleCategories =
    isCustomizedOn && narrowedId !== ALL_HASH
      ? shownCategories.filter(({ hash }) => hash === narrowedId)
      : shownCategories

  return (
    <div ref={catalogRef} className={`flex flex-col gap-8 ${CATALOG_SCROLL_MARGIN_CLASS_NAME}`}>
      <SettingsCatalog.Header ref={headerRef}>
        <div className="flex items-center justify-end gap-2 py-1.5">
          <CustomizedButton on={isCustomizedOn} count={customizedTotal} onClick={toggleCustomized} />
        </div>
        <SettingsCatalog.Nav
          ariaLabel="Setting categories"
          currentId={currentId}
          items={navItems}
          onItemClick={onTabClick}
          itemAriaCurrent={isCustomizedOn ? 'true' : 'location'}
        />
      </SettingsCatalog.Header>
      {isCustomizedOn && visibleCategories.length === 0 && (
        <EmptyState
          icon="sliders"
          title="No customized setting"
          description={noCustomizedDescription(uncertainDifferCount(categories))}
        />
      )}
      {!isCustomizedOn && popular.length > 0 && (
        <SettingsCatalog.Category id={POPULAR_CATEGORY_HASH} title={POPULAR_CATEGORY_TITLE}>
          <SettingsCatalog.Topic description={POPULAR_CATEGORY_DESCRIPTION}>
            {popular.map((row) => (
              <SettingRow
                key={row.key}
                row={row}
                draft={drafts[row.key]}
                topicName={row.topicTitle}
                dispatch={dispatch}
                announce={announce}
              />
            ))}
          </SettingsCatalog.Topic>
        </SettingsCatalog.Category>
      )}
      {visibleCategories.map((category) => (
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
                  note={notes[row.key]}
                  dispatch={dispatch}
                  announce={announce}
                />
              ))}
            </SettingsCatalog.Topic>
          ))}
        </SettingsCatalog.Category>
      ))}
      <SaveBar rows={rows} drafts={drafts} dispatch={dispatch} announce={announce} containerRef={catalogRef} />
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
  const hasDrafts = Object.keys(drafts).length > 0

  // Category tabs only change the hash: the same route on the same cluster keeps the drafts.
  useBlocker({
    disabled: !hasDrafts,
    shouldBlockFn: ({ next }) =>
      !(
        next.routeId === ADVANCED_SETTINGS_ROUTE_ID &&
        'clusterId' in next.params &&
        next.params.clusterId === clusterId
      ) && !window.confirm(LEAVE_UNSAVED_CHANGES_MESSAGE),
    enableBeforeUnload: hasDrafts,
  })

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
        rows={rows ?? []}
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
