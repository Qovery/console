import { type UseQueryResult, useQueryClient } from '@tanstack/react-query'
import { useBlocker, useLocation, useNavigate, useParams, useRouter, useSearch } from '@tanstack/react-router'
import { type ClusterAdvancedSettings, type ClusterAdvancedSettingsDefinitionsResponse } from 'qovery-typescript-axios'
import {
  type FocusEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { match } from 'ts-pattern'
import {
  Button,
  Callout,
  EmptyState,
  HighlightText,
  Icon,
  SettingsCatalog,
  StickyActionFormToaster,
  toast,
} from '@qovery/shared/ui'
import {
  buildSettingsIndex,
  isForbiddenError,
  pluralize,
  scrollToElement,
  searchSettings,
} from '@qovery/shared/util-js'
import { queries } from '@qovery/state/util-queries'
import { useClusterAdvancedSettingsContext } from '../../hooks/use-cluster-advanced-settings-context/use-cluster-advanced-settings-context'
import { useClusterAdvancedSettingsDefinitions } from '../../hooks/use-cluster-advanced-settings-definitions/use-cluster-advanced-settings-definitions'
import { useClusterAdvancedSettings } from '../../hooks/use-cluster-advanced-settings/use-cluster-advanced-settings'
import { useCluster } from '../../hooks/use-cluster/use-cluster'
import { usePatchClusterAdvancedSettings } from '../../hooks/use-patch-cluster-advanced-settings/use-patch-cluster-advanced-settings'
import { ClusterAdvancedSettingsFeature } from '../cluster-advanced-settings-feature'
import { afterRouterHashScroll } from './after-router-hash-scroll'
import {
  ALL_HASH,
  type AdvancedSettingsPageCategory,
  type AdvancedSettingsPageRow,
  POPULAR_CATEGORY_HASH,
  buildAdvancedSettingsPage,
  filterRows,
  popularRows,
} from './build-advanced-settings-page'
import { clusterSearchItems, matchesSettingsSearch } from './cluster-search-items'
import { type ClusterUpdateLine } from './cluster-update-line'
import { customizedCount, isShownWhenCustomized, noCustomizedDescription, uncertainDifferCount } from './customized'
import {
  type PageProblem,
  type RowConflict,
  type RowProblem,
  type SaveProblem,
  openConflicts,
  openRowProblems,
  saveProblem,
  settingsToFix,
} from './save-problem'
import { buildSaveRequest, isSaveShortcut } from './save-request'
import {
  type DraftAction,
  type Drafts,
  changedDraftCount,
  discardedDraftMessage,
  hasChange,
  ownValue,
  pairErrors,
  pairRowsByKey,
  useAdvancedSettingsDrafts,
} from './setting-drafts'
import { settingFieldNotes } from './setting-field-notes'
import { type SettingNoteTarget, buildSettingNotes, effectiveValueOf } from './setting-notes'
import { SettingRow } from './setting-row'
import { opensDetails, searchView, settingRowId, topicTitleRanges } from './settings-search-view'
import { type ClusterUpdate, useClusterUpdate } from './use-cluster-update'
import { whenScrollLands } from './when-scroll-lands'

const OTHER_CATEGORY_DESCRIPTION = 'No description yet. Each one is listed by its key.'
const POPULAR_CATEGORY_TITLE = 'Popular'
const POPULAR_CATEGORY_DESCRIPTION = 'What Qovery customers change most often.'
const HIGHLIGHT_DURATION_MS = 2000
const ALL_TAB_LABEL = 'All'
const POPULAR_SUGGESTION_COUNT = 5
const SEARCH_DOCS_URL = 'https://www.qovery.com/docs/configuration/cluster-advanced-settings'
const NO_KEYS: string[] = []
const ADVANCED_SETTINGS_PATH = '/organization/$organizationId/cluster/$clusterId/settings/advanced-settings'
// Matches SettingsCatalog.Header's sticky `top`, so the catalog lands just under the layout's tab bar.
const CATALOG_SCROLL_MARGIN_CLASS_NAME = 'scroll-mt-[calc(2.75rem+1px)]'
const ADVANCED_SETTINGS_ROUTE_ID =
  '/_authenticated/organization/$organizationId/cluster/$clusterId/settings/advanced-settings'
const LEAVE_UNSAVED_CHANGES_MESSAGE =
  'You have unsaved changes on these advanced settings. Leave the page and discard them?'
const SAVE_FAILED_MESSAGE = "Couldn't save. Your changes are still here."
const SAVE_BUSY_MESSAGE = "Couldn't save: these settings are being saved elsewhere. Try again in a few seconds."
const SAVE_FORBIDDEN_MESSAGE = 'You no longer have the right to change these settings.'
const SAVED_MESSAGE = 'Applied at the next cluster update.'
const SAVED_DURING_UPDATE_MESSAGE = "The update running now doesn't include it. Update the cluster again once it ends."
const UPDATE_LINE_TEXT: Record<ClusterUpdateLine, { text: string; description?: string; canAct: boolean }> = {
  waiting: {
    text: 'Saved changes are waiting for the next cluster update.',
    description: 'Some settings also reach your services at their next deploy.',
    canAct: true,
  },
  updating: {
    text: 'A cluster update is running. Changes saved after it started wait for the next one.',
    canAct: false,
  },
  'never-deployed': { text: 'Applied when the cluster is installed.', canAct: false },
  stopped: { text: 'Applied when the cluster is started.', canAct: false },
  failed: { text: 'The last cluster update failed, so saved changes may not be applied.', canAct: true },
}
// The API asks for 2 s, but CORS hides its `Retry-After` from the browser.
const BUSY_RETRY_DELAY_MS = 2000
const SAVE_KEY_SHORTCUTS = 'Control+S Meta+S'
// API messages can quote a whole setting key, which has no break point.
const CALLOUT_TEXT_WRAP = 'min-w-0 [overflow-wrap:anywhere]'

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

function settingContainer(container: HTMLElement | null, key: string): HTMLElement | undefined {
  const fields = container?.querySelectorAll<HTMLElement>('[data-setting-field]') ?? []
  return Array.from(fields).find(({ dataset }) => dataset.settingField === key)
}

function fieldIn(copy: HTMLElement | null | undefined): HTMLElement | null | undefined {
  return copy?.querySelector<HTMLElement>('button, input')
}

function settingField(container: HTMLElement | null, key: string): HTMLElement | null | undefined {
  return fieldIn(settingContainer(container, key))
}

// A value on several lines with no editor has no field: the page still scrolls to its row.
function focusSetting(container: HTMLElement | null, key: string) {
  const field = settingField(container, key)
  scrollToElement(field ?? settingContainer(container, key), 'center')
  field?.focus({ preventScroll: true })
}

// A row with no control (locked) takes focus on its label, which SettingsCatalog.Row makes focusable.
function focusRow(rowElement: HTMLElement) {
  const target =
    fieldIn(rowElement.querySelector<HTMLElement>('[data-setting-field]')) ??
    document.getElementById(`${rowElement.id}-label`)
  target?.focus({ preventScroll: true })
}

function showResultsLine(resultsRef: RefObject<HTMLElement | null>) {
  resultsRef.current?.scrollIntoView({ behavior: 'instant', block: 'start' })
}

function firstInPageOrder(pageOrder: string[], keys: string[]): string | undefined {
  return pageOrder.find((key) => keys.includes(key))
}

function saveBar(container: HTMLElement | null): HTMLElement | null | undefined {
  return container?.querySelector<HTMLElement>('[data-testid="sticky-action-form-toaster"]')
}

// The bar hides once nothing is left, and a conflict's choices once answered: focus goes to a setting, not <body>.
// A multi-line value with no editor has no field, so the next setting with one takes it, or else the first heading.
function keepFocusOnPage(
  container: HTMLElement | null,
  rows: AdvancedSettingsPageRow[],
  keys: string[],
  usedCopy?: HTMLElement | null
) {
  const active = document.activeElement
  if (active && active !== document.body && active.isConnected && !saveBar(container)?.contains(active)) return
  const changedRows = rows.filter(({ key }) => keys.includes(key))
  const candidates = [...changedRows, ...rows.slice(Math.max(rows.indexOf(changedRows[0]), 0)), ...rows]
  const target =
    (usedCopy?.isConnected ? fieldIn(usedCopy) : undefined) ??
    candidates.map(({ key }) => settingField(container, key)).find(Boolean) ??
    container?.querySelector<HTMLElement>('[id$="-heading"][tabindex="-1"]')
  target?.focus({ preventScroll: true })
}

// A dropdown or check box popover is a `dialog` too, but inside a Radix popper: only other dialogs are modals.
function isModalOpen(): boolean {
  return Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"]')).some(
    (dialog) => !dialog.closest('[data-radix-popper-content-wrapper]')
  )
}

interface SaveAnswer {
  organizationId: string
  clusterId: string
  problem: SaveProblem
  // The values query's `dataUpdateCount` when the answer arrived: a higher count means fresher data landed since.
  valuesUpdateCount: number
}

function SaveProblemCallout({ children }: { children: ReactNode }) {
  return (
    <Callout.Root color="red" role="alert" tabIndex={-1} className="w-full max-w-2xl">
      <Callout.Icon>
        <Icon iconName="circle-exclamation" iconStyle="regular" />
      </Callout.Icon>
      {children}
    </Callout.Root>
  )
}

function PageProblems({ problems }: { problems: PageProblem[] }) {
  return (
    <SaveProblemCallout>
      <Callout.Text className={`${CALLOUT_TEXT_WRAP} flex flex-col gap-1`}>
        {problems.map(({ key, message }, index) => (
          <p key={`${key}-${index}`}>{message}</p>
        ))}
      </Callout.Text>
    </SaveProblemCallout>
  )
}

function BusyProblem({ onTryAgain }: { onTryAgain: () => void }) {
  const [canRetry, setCanRetry] = useState(false)

  useEffect(() => {
    const timeout = setTimeout(() => setCanRetry(true), BUSY_RETRY_DELAY_MS)
    return () => clearTimeout(timeout)
  }, [])

  return (
    <SaveProblemCallout>
      <Callout.Text className={CALLOUT_TEXT_WRAP}>{SAVE_BUSY_MESSAGE}</Callout.Text>
      <Button type="button" variant="outline" color="neutral" size="sm" disabled={!canRetry} onClick={onTryAgain}>
        Try again
      </Button>
    </SaveProblemCallout>
  )
}

function ForbiddenProblem() {
  return (
    <SaveProblemCallout>
      <Callout.Text className={CALLOUT_TEXT_WRAP}>
        <Callout.TextHeading>{SAVE_FAILED_MESSAGE}</Callout.TextHeading>
        <Callout.TextDescription>{SAVE_FORBIDDEN_MESSAGE}</Callout.TextDescription>
      </Callout.Text>
    </SaveProblemCallout>
  )
}

function ClusterUpdateCallout({
  line,
  canUpdate,
  onUpdate,
}: {
  line: ClusterUpdateLine
  canUpdate: boolean
  onUpdate: () => void
}) {
  const { text, description, canAct } = UPDATE_LINE_TEXT[line]
  return (
    <Callout.Root color="yellow" tabIndex={-1} className="w-full" data-cluster-update-line>
      <Callout.Icon>
        <Icon iconName="triangle-exclamation" iconStyle="regular" />
      </Callout.Icon>
      {description ? (
        <Callout.Text className={CALLOUT_TEXT_WRAP}>
          <Callout.TextHeading>{text}</Callout.TextHeading>
          <Callout.TextDescription>{description}</Callout.TextDescription>
        </Callout.Text>
      ) : (
        <Callout.Text className={CALLOUT_TEXT_WRAP}>{text}</Callout.Text>
      )}
      {canAct && canUpdate && (
        <Button type="button" variant="outline" color="neutral" size="sm" onClick={onUpdate}>
          Update cluster
        </Button>
      )}
    </Callout.Root>
  )
}

interface SaveBarProps {
  rows: AdvancedSettingsPageRow[]
  // Row keys in the order their first copy shows on the page, Popular first.
  pageOrder: string[]
  revealSetting: (key: string) => void
  drafts: Drafts
  problem?: SaveProblem
  // Keys the callouts, so each answer remounts them.
  answerId: number
  rowProblems: Readonly<Record<string, RowProblem>>
  conflicts: Readonly<Record<string, RowConflict>>
  onAnswer: (answer?: SaveAnswer) => void
  dispatch: (action: DraftAction) => void
  announce: (message: string) => void
  containerRef: RefObject<HTMLDivElement | null>
  clusterUpdate: Pick<ClusterUpdate, 'openUpdate' | 'toastAfterSave'>
}

function SaveBar({
  rows,
  pageOrder,
  revealSetting,
  drafts,
  problem,
  answerId,
  rowProblems,
  conflicts,
  onAnswer,
  dispatch,
  announce,
  containerRef,
  clusterUpdate,
}: SaveBarProps) {
  const { organizationId = '', clusterId = '' } = useParams({ strict: false })
  const queryClient = useQueryClient()
  const { mutate, isLoading } = usePatchClusterAdvancedSettings()
  // `Button loading` still lets Enter through, and Ctrl/Cmd+S never reaches the button.
  const isSavingRef = useRef(false)
  const saveRef = useRef<{ organizationId: string; clusterId: string; drafts: Drafts; save: () => void }>(undefined)
  const focusAfterCommitRef = useRef<string[]>(undefined)
  const focusProblemAfterCommitRef = useRef(false)
  const focusAnswerAfterCommitRef = useRef(false)
  const stickyRef = useRef<HTMLDivElement>(null)
  const count = changedDraftCount(drafts, rows)
  const visible = count > 0
  const forbidden = problem?.type === 'forbidden'
  const toFix = match(problem)
    .with({ type: 'refused' }, ({ page }) => settingsToFix(rowProblems, page))
    .with({ type: 'conflict' }, () => Object.keys(conflicts).length)
    .otherwise(() => 0)

  const save = () => {
    if (isSavingRef.current || forbidden) return
    const request = buildSaveRequest(drafts, rows)
    if (request.type === 'nothing') return
    // Ctrl/Cmd+S can come before the blur or the pause that would show why the save is blocked.
    if (request.type === 'fix') {
      const pairs = pairRowsByKey(rows)
      request.keys.forEach((key) => dispatch({ type: 'reveal', key, pair: ownValue(pairs, key) }))
    }
    const refusedKeys = Object.keys(rowProblems).filter((key) => rowProblems[key].blocksSave)
    const toFocus = firstInPageOrder(pageOrder, [
      ...(request.type === 'fix' ? request.keys : []),
      ...refusedKeys,
      ...Object.keys(conflicts),
    ])
    if (toFocus !== undefined) {
      revealSetting(toFocus)
      return
    }
    if (request.type !== 'send') return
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
          onAnswer(undefined)
          const title = sentKeys.length === 1 ? 'Setting saved' : `${sentKeys.length} settings saved`
          announce(title)
          const saved = { organizationId, clusterId }
          const { variant, canUpdate } = clusterUpdate.toastAfterSave(saved)
          if (variant === 'update-running') {
            toast('success', title, SAVED_DURING_UPDATE_MESSAGE)
          } else if (canUpdate) {
            toast('success', title, SAVED_MESSAGE, () => clusterUpdate.openUpdate(saved), 'Update cluster now')
          } else {
            toast('success', title, SAVED_MESSAGE)
          }
          focusAfterCommitRef.current = sentKeys
        },
        // The error can carry the request: only its status, `errors`, `conflicts` and `detail` are read, and it is never logged.
        onError(error) {
          const answer = saveProblem(error, rows, request.sent)
          const { queryKey } = queries.clusters.advancedSettings({ organizationId, clusterId })
          const valuesUpdateCount = queryClient.getQueryState(queryKey)?.dataUpdateCount ?? 0
          onAnswer({ organizationId, clusterId, problem: answer, valuesUpdateCount })
          const current = saveRef.current
          // Once the page shows another cluster, this answer is neither announced nor focused there.
          if (current?.organizationId !== organizationId || current.clusterId !== clusterId) {
            if (answer.type === 'network' || answer.type === 'server') {
              toast('error', SAVE_FAILED_MESSAGE, undefined, saveAgain, 'Try again')
            }
            return
          }
          // The row-focus effect runs first: this one only catches a focus left on <body> or a disabled button.
          focusAnswerAfterCommitRef.current = true
          match(answer)
            .with({ type: 'refused' }, ({ rows: refused, page }) => {
              const settings = settingsToFix(openRowProblems(refused, drafts), page)
              announce(settings > 0 ? `${settings} ${pluralize(settings, 'setting')} to fix` : '')
              focusProblemAfterCommitRef.current = true
            })
            .with({ type: 'conflict' }, ({ conflicts: found }) => {
              // A change edited again during the save already answers its conflict, as the bar counts it.
              const settings = Object.keys(openConflicts(found, current.drafts)).length
              announce(settings > 0 ? `${settings} ${pluralize(settings, 'setting')} to fix` : '')
              focusProblemAfterCommitRef.current = true
            })
            .with({ type: 'network' }, { type: 'server' }, () => {
              announce(SAVE_FAILED_MESSAGE)
              toast('error', SAVE_FAILED_MESSAGE, undefined, saveAgain, 'Try again')
            })
            // Their callout above the bar is an alert.
            .with({ type: 'busy' }, { type: 'forbidden' }, () => announce(''))
            .exhaustive()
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
    // A lost right stays lost after a discard.
    if (!forbidden) onAnswer(undefined)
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

  useLayoutEffect(() => {
    if (!focusProblemAfterCommitRef.current) return
    focusProblemAfterCommitRef.current = false
    const first = firstInPageOrder(pageOrder, [...Object.keys(rowProblems), ...Object.keys(conflicts)])
    if (first !== undefined) revealSetting(first)
  }, [answerId, pageOrder, rowProblems, conflicts, revealSetting])

  // A 403 disables the Save just pressed, and the next answer replaces the busy callout's Try again.
  useLayoutEffect(() => {
    if (!focusAnswerAfterCommitRef.current) return
    focusAnswerAfterCommitRef.current = false
    const active = document.activeElement
    if (active && active !== document.body && !active.matches(':disabled')) return
    const wrapper = stickyRef.current
    const target =
      wrapper?.querySelector<HTMLElement>('[role="alert"]') ??
      wrapper?.querySelector<HTMLElement>('button:not([data-testid="submit-button"]):not(:disabled)')
    target?.focus({ preventScroll: true })
  }, [answerId])

  // Try again and the shortcut save the drafts as they are now; after leaving the page, they do nothing.
  useEffect(() => {
    saveRef.current = { organizationId, clusterId, drafts, save }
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

  const callout =
    visible &&
    match(problem)
      .with({ type: 'refused' }, ({ page }) => page.length > 0 && <PageProblems key={answerId} problems={page} />)
      .with({ type: 'busy' }, () => <BusyProblem key={answerId} onTryAgain={() => saveRef.current?.save()} />)
      .with({ type: 'forbidden' }, () => <ForbiddenProblem key={answerId} />)
      .otherwise(() => null)

  return (
    // One sticky wrapper, so the callout and the bar don't stack as two sticky elements.
    <div ref={stickyRef} className="sticky bottom-4 z-toast flex flex-col items-center gap-2 empty:hidden">
      {callout}
      <StickyActionFormToaster
        className="static"
        visible={visible}
        description={
          toFix > 0
            ? `${toFix} ${pluralize(toFix, 'setting')} to fix`
            : `${count} unsaved ${pluralize(count, 'change')}`
        }
        resetLabel="Discard"
        onReset={discard}
        submitLabel="Save"
        onSubmit={save}
        disabledValidation={forbidden}
        loading={isLoading}
      />
    </div>
  )
}

interface AdvancedSettingsCategoriesProps {
  categories: AdvancedSettingsPageCategory[]
  definitions: ClusterAdvancedSettingsDefinitionsResponse
  popular: AdvancedSettingsPageRow[]
  rows: AdvancedSettingsPageRow[]
  drafts: Drafts
  historyAvailable: boolean
  dispatch: (action: DraftAction) => void
  announce: (message: string) => void
}

interface PlacedPageRow {
  row: AdvancedSettingsPageRow
  categoryHash: string
}

function totalCount(categories: AdvancedSettingsPageCategory[]) {
  return categories.reduce((total, { count }) => total + count, 0)
}

function settingsText(count: number) {
  return count === 1 ? ' setting' : ' settings'
}

function rowKeys(categories: AdvancedSettingsPageCategory[]): string[] {
  return categories.flatMap(({ topics }) => topics.flatMap(({ rows }) => rows.map(({ key }) => key)))
}

// Rows a search keeps shown until the query changes: focused or edited while it was on.
interface EditedRows {
  query: string
  keys: string[]
}

interface DetailsChoices {
  query: string
  open: Readonly<Record<string, boolean>>
}

interface PendingReveal {
  key: string
  target: 'field' | 'label' | 'go-to'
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
  definitions,
  popular,
  rows,
  drafts,
  historyAvailable,
  dispatch,
  announce,
}: AdvancedSettingsCategoriesProps) {
  const { organizationId = '', clusterId = '' } = useParams({ strict: false })
  const queryClient = useQueryClient()
  const navigate = useNavigate({ from: ADVANCED_SETTINGS_PATH })
  const router = useRouter()
  const locationHash = useLocation({ select: ({ hash }) => hash })
  const isCustomizedOn = useSearch({ strict: false, select: ({ customized }) => customized === true })
  const urlQuery = useSearch({ strict: false, select: ({ q }) => (typeof q === 'string' ? q : undefined) })
  const catalogRef = useRef<HTMLDivElement>(null)
  const headerRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const resultsRef = useRef<HTMLDivElement>(null)
  const session = SettingsCatalog.useSettingsSearchSession({
    query: urlQuery,
    hash: locationHash,
    onQueryChange: ({ query, replace, hash }) =>
      navigate({
        search: (previous) => ({ ...previous, q: query }),
        hash,
        replace,
        hashScrollIntoView: false,
        resetScroll: false,
      }),
    containerRef: catalogRef,
    resultsRef,
  })
  const { searching } = session
  const narrowed = searching || isCustomizedOn
  const searchIndex = useMemo(
    () => buildSettingsIndex(clusterSearchItems(categories, definitions)),
    [categories, definitions]
  )
  // A blank query is no search: its result, which lists every setting, is never read.
  const searchResult = useMemo(
    () => (searching ? searchSettings(searchIndex, session.value) : undefined),
    [searching, searchIndex, session.value]
  )
  const [editedRows, setEditedRows] = useState<EditedRows>({ query: '', keys: [] })
  const keptKeys = searching && editedRows.query === session.value ? editedRows.keys : NO_KEYS
  const [detailsChoices, setDetailsChoices] = useState<DetailsChoices>({ query: '', open: {} })
  const [flashKey, setFlashKey] = useState<string>()
  const focusedRowKeyRef = useRef<string | undefined>(undefined)
  const customizedTotal = useMemo(() => customizedCount(categories), [categories])
  const customizedCategories = useMemo(
    () => filterRows(categories, isShownWhenCustomized(drafts)),
    [categories, drafts]
  )
  // The rows the search finds, and the kept rows on top of them: shown, but never counted as matches.
  const searchRows = useMemo(() => {
    if (!searchResult) return undefined
    const matchesSearch = matchesSettingsSearch(searchResult)
    const isShownCustomized = isShownWhenCustomized(drafts)
    const isMatch = (row: AdvancedSettingsPageRow) => matchesSearch(row) && (!isCustomizedOn || isShownCustomized(row))
    const shown = searchView(categories, (row) => keptKeys.includes(row.key) || isMatch(row), searchResult.order)
    return { shown, matched: keptKeys.length === 0 ? shown : filterRows(categories, isMatch) }
  }, [searchResult, categories, drafts, keptKeys, isCustomizedOn])
  const searchCategories = searchRows?.shown
  const searchTotal = searchRows ? totalCount(searchRows.matched) : 0
  const shownCategories = searchCategories ?? (isCustomizedOn ? customizedCategories : categories)
  const navItems = useMemo(() => {
    if (searchRows) {
      const counts = new Map(searchRows.matched.map(({ hash, count }) => [hash, count]))
      const shownHashes = new Set(searchRows.shown.map(({ hash }) => hash))
      return [
        { id: ALL_HASH, label: ALL_TAB_LABEL, count: totalCount(searchRows.matched) },
        ...categories.map(({ hash, title }) => ({
          id: hash,
          label: title,
          count: counts.get(hash) ?? 0,
          disabled: !shownHashes.has(hash),
        })),
      ]
    }
    return isCustomizedOn
      ? [
          { id: ALL_HASH, label: ALL_TAB_LABEL, count: totalCount(customizedCategories) },
          ...customizedCategories.map(({ hash, title, count }) => ({ id: hash, label: title, count })),
        ]
      : [
          ...(popular.length > 0
            ? [{ id: POPULAR_CATEGORY_HASH, label: POPULAR_CATEGORY_TITLE, count: popular.length }]
            : []),
          ...categories.map(({ hash, title, count }) => ({ id: hash, label: title, count })),
        ]
  }, [searchRows, isCustomizedOn, categories, customizedCategories, popular])
  const hashes = useMemo(() => navItems.map(({ id }) => id), [navItems])
  const { currentId: spiedId, setCurrentId } = SettingsCatalog.useSettingsScrollSpy({
    ids: narrowed ? [] : hashes,
    headerRef,
  })
  const narrowedId = shownCategories.some(({ hash }) => hash === locationHash) ? locationHash : ALL_HASH
  const currentId = narrowed ? narrowedId : spiedId
  const popularSuggestions = useMemo(
    () => popular.slice(0, POPULAR_SUGGESTION_COUNT).map(({ key, label }) => ({ key, label })),
    [popular]
  )
  const commonNeeds = useMemo(
    () => (definitions.common_needs ?? []).flatMap(({ text, search }) => (text && search ? [{ text, search }] : [])),
    [definitions]
  )
  const pairs = useMemo(() => pairRowsByKey(rows), [rows])
  const errorsOfPairs = pairErrors(drafts, rows)
  const initialHashRef = useRef(locationHash)
  const notes = settingFieldNotes(
    categories.flatMap(({ topics }) => topics.flatMap(({ rows }) => rows)),
    drafts
  )
  const [answer, setAnswer] = useState<SaveAnswer & { id: number }>()
  // Dropped during render, like the drafts: an answer is about its own cluster only, and a lost right with it.
  const isAnswerHere = answer?.organizationId === organizationId && answer.clusterId === clusterId
  if (answer && !isAnswerHere) setAnswer(undefined)
  const problem = isAnswerHere ? answer.problem : undefined
  const rowProblems = useMemo(
    () => (problem?.type === 'refused' ? openRowProblems(problem.rows, drafts) : {}),
    [problem, drafts]
  )
  const conflicts = useMemo(
    () => (problem?.type === 'conflict' ? openConflicts(problem.conflicts, drafts) : {}),
    [problem, drafts]
  )
  const onAnswer = (next?: SaveAnswer) => setAnswer((previous) => next && { ...next, id: (previous?.id ?? 0) + 1 })
  const focusAfterChoiceRef = useRef<{ key: string; copy: HTMLElement | null }>(undefined)
  const theirsWrittenRef = useRef<{ answerId: number; valuesUpdateCount: number }>(undefined)
  const clusterUpdate = useClusterUpdate()
  const deployProblem = clusterUpdate.deployAnswer?.problem
  const deployAnswerId = clusterUpdate.deployAnswer?.id
  const updateRef = useRef<HTMLDivElement>(null)

  // The shared modal has no trigger to give focus back to. Its focus trap lets go in the passive effects of the
  // commit that closes it, so focus moves on the next task: a layout effect's focus would be pulled back inside.
  useEffect(() => {
    if (deployAnswerId === undefined) return
    const timeout = setTimeout(() => {
      const update = updateRef.current
      const target =
        update?.querySelector<HTMLElement>('[role="alert"]') ??
        update?.querySelector<HTMLElement>('[data-cluster-update-line]') ??
        catalogRef.current?.querySelector<HTMLElement>('[id$="-heading"][tabindex="-1"]')
      scrollToElement(target, 'center')
      target?.focus({ preventScroll: true })
    })
    return () => clearTimeout(timeout)
  }, [deployAnswerId])

  // Unless the server's values landed since the 409, which are fresher than the conflict's: so also after a failed
  // or paused refetch. A refetch landing after this write still replaces it.
  const showTheirs = (key: string, currentValue: unknown) => {
    if (!isAnswerHere) return
    const { queryKey } = queries.clusters.advancedSettings({
      organizationId: answer.organizationId,
      clusterId: answer.clusterId,
    })
    const written = theirsWrittenRef.current
    // Each write here bumps `dataUpdateCount` too.
    const seen = written?.answerId === answer.id ? written.valuesUpdateCount : answer.valuesUpdateCount
    if ((queryClient.getQueryState(queryKey)?.dataUpdateCount ?? 0) > seen) return
    queryClient.setQueryData<ClusterAdvancedSettings>(
      queryKey,
      // A computed key defines an own property, `__proto__` included.
      (settings) => settings && { ...settings, [key]: currentValue }
    )
    theirsWrittenRef.current = {
      answerId: answer.id,
      valuesUpdateCount: queryClient.getQueryState(queryKey)?.dataUpdateCount ?? 0,
    }
  }

  const onConflictAnswered = (key: string, copy: HTMLElement | null) => {
    focusAfterChoiceRef.current = { key, copy }
  }

  // After the commit: the choice buttons are gone, and Use theirs can turn the field into a multi-line value.
  useLayoutEffect(() => {
    const choice = focusAfterChoiceRef.current
    if (choice === undefined) return
    focusAfterChoiceRef.current = undefined
    keepFocusOnPage(catalogRef.current, rows, [choice.key], choice.copy)
  }, [drafts, rows])

  // A passive effect, so it runs after the organization layout's scroll to top (a layout effect). In a search from a
  // link, the hash only picks the tab, and the results line comes into view.
  useEffect(() => {
    const initialHash = initialHashRef.current
    initialHashRef.current = ''
    if (!initialHash) return
    if (searching) {
      showResultsLine(resultsRef)
    } else if (!narrowed && hashes.includes(initialHash)) {
      document.getElementById(initialHash)?.scrollIntoView({ behavior: 'instant', block: 'start' })
    }
  }, [hashes, narrowed, searching])

  // The router scrolls to the hash once it resolves the link, which can be after this page's first render.
  const isSearchLinkWithHashRef = useRef(searching && locationHash !== '')
  useEffect(() => {
    if (!isSearchLinkWithHashRef.current) return
    return afterRouterHashScroll(router, () => {
      isSearchLinkWithHashRef.current = false
      showResultsLine(resultsRef)
    })
  }, [router])

  // A hash with no tab in the narrowed list leaves the URL: a reload must not land on a tab that isn't there.
  const isStaleHash = narrowed && locationHash !== '' && locationHash !== narrowedId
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
    const shownHash = hash === ALL_HASH ? shownCategories[0]?.hash : hash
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
    if (narrowed) {
      navigate({ hash, search: true, replace: true, hashScrollIntoView: false, resetScroll: false })
      // The results line, with the header's margin, stays in view above the narrowed category.
      if (searching) scrollToElement(resultsRef.current, 'start')
      else scrollToCatalogTop()
      focusNarrowedHeading(hash)
      return
    }
    setCurrentId(hash)
    scrollToElement(document.getElementById(hash), 'start')
    navigate({ hash, search: true, replace: true, hashScrollIntoView: false, resetScroll: false })
    document.getElementById(`${hash}-heading`)?.focus({ preventScroll: true })
  }

  const setCustomized = (on: boolean) =>
    navigate({
      search: (search) => ({ ...search, customized: on ? true : undefined }),
      replace: true,
      hashScrollIntoView: false,
      resetScroll: false,
    })

  const toggleCustomized = () => {
    const on = !isCustomizedOn
    pendingFocusRef.current = undefined
    setCustomized(on)
    const shown = totalCount(customizedCategories)
    announce(on ? `${shown} customized${settingsText(shown)} shown` : 'All settings shown')
    scrollToCatalogTop()
  }

  const pageOrder = useMemo(
    () => [...(narrowed ? [] : popular), ...rows].map(({ key }) => key),
    [narrowed, popular, rows]
  )

  const clearSearch = session.clearSearch

  const clearSearchFromSummary = () => {
    clearSearch()
    searchRef.current?.focus({ preventScroll: true })
  }

  const turnOffFilterFromNoResults = () => {
    toggleCustomized()
    searchRef.current?.focus({ preventScroll: true })
  }

  const [highlightedKey, setHighlightedKey] = useState<string>()
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const announcementFrameRef = useRef<number | undefined>(undefined)
  useEffect(
    () => () => {
      clearTimeout(highlightTimerRef.current)
      if (announcementFrameRef.current !== undefined) cancelAnimationFrame(announcementFrameRef.current)
    },
    []
  )

  const clearHighlight = () => {
    clearTimeout(highlightTimerRef.current)
    setHighlightedKey(undefined)
  }

  // The flash starts once the scroll lands, so a row far down still gets all of it.
  const stopWaitingForScrollRef = useRef<() => void>(undefined)
  useEffect(() => () => stopWaitingForScrollRef.current?.(), [])
  const showPicked = (key: string) => {
    const id = settingRowId(key)
    const picked = document.getElementById(id)
    stopWaitingForScrollRef.current?.()
    setFlashKey(undefined)
    clearHighlight()
    scrollToElement(picked, 'start')
    document.getElementById(`${id}-label`)?.focus({ preventScroll: true })
    stopWaitingForScrollRef.current = whenScrollLands(SettingsCatalog.scrollParentOf(picked) ?? document, () =>
      setFlashKey(key)
    )
  }

  useEffect(() => {
    if (flashKey === undefined) return
    const timeout = setTimeout(() => setFlashKey(undefined), SettingsCatalog.FLASH_DURATION_MS)
    return () => clearTimeout(timeout)
  }, [flashKey])

  // A setting the search or the Customized filter hides is shown by clearing them, then focused once it is back.
  const revealAfterCommitRef = useRef<PendingReveal | undefined>(undefined)
  const revealHidden = (reveal: PendingReveal) => {
    revealAfterCommitRef.current = reveal
    if (searching) clearSearch()
    if (isCustomizedOn) setCustomized(false)
  }
  const revealSetting = (key: string) => {
    if (narrowed && !settingContainer(catalogRef.current, key)) {
      revealHidden({ key, target: 'field' })
      return
    }
    focusSetting(catalogRef.current, key)
  }
  const pickPopular = (key: string) => {
    if (narrowed && !document.getElementById(settingRowId(key))) {
      revealHidden({ key, target: 'label' })
      return
    }
    showPicked(key)
  }
  useLayoutEffect(() => {
    const reveal = revealAfterCommitRef.current
    if (reveal === undefined || narrowed) return
    revealAfterCommitRef.current = undefined
    if (reveal.target === 'field') focusSetting(catalogRef.current, reveal.key)
    else if (reveal.target === 'go-to') goToSetting(reveal.key)
    else showPicked(reveal.key)
  })

  const markEdited = (key: string) => {
    if (!searching) return
    const query = session.value
    setEditedRows((previous) => {
      if (previous.query !== query) return { query, keys: [key] }
      return previous.keys.includes(key) ? previous : { query, keys: [...previous.keys, key] }
    })
  }

  const dispatchFromRow = (action: DraftAction) => {
    if (action.type === 'edit' || action.type === 'reset') markEdited(action.row.key)
    dispatch(action)
  }

  const onCatalogFocus = (event: FocusEvent<HTMLDivElement>) => {
    const field = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[data-setting-field]') : null
    const key = field?.dataset.settingField
    focusedRowKeyRef.current = key
    if (key !== undefined) markEdited(key)
  }

  const detailsOpenOf = (key: string): boolean | undefined => {
    if (!searchResult) return undefined
    const chosen = detailsChoices.query === session.value ? ownValue(detailsChoices.open, key) : undefined
    if (chosen !== undefined) return chosen
    const found = searchResult.matches.get(key)
    return found ? opensDetails(found) : false
  }

  const setDetailsOpen = (key: string, open: boolean) => {
    const query = session.value
    setDetailsChoices((previous) => ({
      query,
      open: { ...(previous.query === query ? previous.open : {}), [key]: open },
    }))
  }

  const topicTitle = (topic: AdvancedSettingsPageCategory['topics'][number]): ReactNode => {
    const ranges = searchResult && topicTitleRanges(topic.title, topic.rows, searchResult.matches)
    return ranges && topic.title ? <HighlightText text={topic.title} ranges={ranges} /> : topic.title
  }

  // The region empties first, then fills a frame later, so the same message is announced again
  const announceAgain = (message: string) => {
    announce('')
    if (announcementFrameRef.current !== undefined) cancelAnimationFrame(announcementFrameRef.current)
    announcementFrameRef.current = requestAnimationFrame(() => announce(message))
  }

  const rowsByKey = useMemo(
    () =>
      new Map<string, PlacedPageRow>(
        categories.flatMap(({ hash, topics }) =>
          topics.flatMap(({ rows: topicRows }) =>
            topicRows.map((row) => [row.key, { row, categoryHash: hash }] as const)
          )
        )
      ),
    [categories]
  )

  const lookup = (key: string): SettingNoteTarget | undefined => {
    const placed = rowsByKey.get(key)
    if (!placed) return undefined
    const { row } = placed
    const draft = ownValue(drafts, key)
    return {
      label: row.label,
      definition: row.definition,
      rendered: true,
      effectiveValue: effectiveValueOf(row, draft),
      hasDraft: hasChange(row, draft),
      hidden: row.unsupported,
    }
  }

  const notesOf = (row: AdvancedSettingsPageRow) => {
    const draft = ownValue(drafts, row.key)
    return buildSettingNotes({
      row,
      hasDraft: hasChange(row, draft),
      effectiveValue: effectiveValueOf(row, draft),
      historyAvailable,
      saveRefused: ownValue(rowProblems, row.key) !== undefined,
      lookup,
    })
  }

  // "Go to setting" lands on the category's copy, the one with the row id.
  const goToSetting = (key: string) => {
    // A search pick or an earlier move still waiting for its scroll would light up its own row.
    stopWaitingForScrollRef.current?.()
    setFlashKey(undefined)
    clearHighlight()
    const placed = rowsByKey.get(key)
    if (!placed) return
    const rowElement = document.getElementById(settingRowId(key))
    if (!rowElement) {
      if (narrowed) revealHidden({ key, target: 'go-to' })
      return
    }
    scrollToElement(rowElement, 'center')
    setCurrentId(placed.categoryHash)
    focusRow(rowElement)
    announceAgain(`Moved to ${placed.row.label}`)
    // As the flash: the highlight starts once the scroll lands, so a row far down still shows it for the full time.
    stopWaitingForScrollRef.current = whenScrollLands(SettingsCatalog.scrollParentOf(rowElement) ?? document, () => {
      setHighlightedKey(key)
      highlightTimerRef.current = setTimeout(() => setHighlightedKey(undefined), HIGHLIGHT_DURATION_MS)
    })
  }

  const visibleCategories =
    narrowed && narrowedId !== ALL_HASH ? shownCategories.filter(({ hash }) => hash === narrowedId) : shownCategories
  const visibleKeys = rowKeys(visibleCategories).join('\n')

  // Focus in a row the search takes away would fall back to <body>.
  useLayoutEffect(() => {
    const key = focusedRowKeyRef.current
    if (!searching || key === undefined || visibleKeys.split('\n').includes(key)) return
    focusedRowKeyRef.current = undefined
    const active = document.activeElement
    if (active && active !== document.body && active.isConnected) return
    searchRef.current?.focus({ preventScroll: true })
  }, [searching, visibleKeys])

  const navMode = searching ? 'search' : isCustomizedOn ? 'customized' : 'catalog'

  return (
    <div
      ref={catalogRef}
      className={`flex flex-col gap-8 ${CATALOG_SCROLL_MARGIN_CLASS_NAME}`}
      onFocus={onCatalogFocus}
    >
      {(clusterUpdate.line || deployProblem) && (
        <div ref={updateRef} className="flex flex-col gap-2">
          {clusterUpdate.line && (
            <ClusterUpdateCallout
              line={clusterUpdate.line}
              canUpdate={clusterUpdate.canUpdate}
              onUpdate={() => void clusterUpdate.openUpdate({ organizationId, clusterId })}
            />
          )}
          {deployProblem && (
            <SaveProblemCallout>
              <Callout.Text className={CALLOUT_TEXT_WRAP}>{deployProblem}</Callout.Text>
            </SaveProblemCallout>
          )}
        </div>
      )}
      <SettingsCatalog.Header ref={headerRef}>
        <div className="flex items-center gap-2 py-1.5">
          <SettingsCatalog.Search
            ref={searchRef}
            className="flex-1"
            value={session.value}
            onValueChange={session.onValueChange}
            popularSettings={popularSuggestions}
            commonNeeds={commonNeeds}
            onPopularSettingPick={pickPopular}
          />
          <CustomizedButton on={isCustomizedOn} count={customizedTotal} onClick={toggleCustomized} />
        </div>
        {/* A new key per mode, so the tabs register, and move with the arrow keys, in the order shown. */}
        <SettingsCatalog.Nav
          key={navMode}
          ariaLabel="Setting categories"
          currentId={currentId}
          items={navItems}
          onItemClick={onTabClick}
          itemAriaCurrent={narrowed ? 'true' : 'location'}
        />
      </SettingsCatalog.Header>
      <div role="status" className="sr-only">
        {searchResult && session.settled
          ? SettingsCatalog.searchResultText(searchTotal, {
              closest: searchResult.mode === 'closest',
              customized: isCustomizedOn,
            })
          : ''}
      </div>
      {/* One block in every mode, so the rows stay mounted as a search starts or ends. */}
      <div
        ref={searchResult ? resultsRef : undefined}
        className={`flex flex-col gap-4 ${SettingsCatalog.SCROLL_MARGIN_CLASS_NAME}`}
      >
        {searchResult &&
          (searchTotal > 0 ? (
            <SettingsCatalog.SearchSummary
              count={searchTotal}
              closest={searchResult.mode === 'closest'}
              onClear={clearSearchFromSummary}
            />
          ) : (
            <SettingsCatalog.NoResults
              docsUrl={SEARCH_DOCS_URL}
              onTurnOffFilter={isCustomizedOn ? turnOffFilterFromNoResults : undefined}
            />
          ))}
        {isCustomizedOn && !searching && visibleCategories.length === 0 && (
          <EmptyState
            icon="sliders"
            title="No customized setting"
            description={noCustomizedDescription(uncertainDifferCount(categories))}
          />
        )}
        <div className="flex flex-col gap-8 empty:hidden">
          {!narrowed && popular.length > 0 && (
            <SettingsCatalog.Category id={POPULAR_CATEGORY_HASH} title={POPULAR_CATEGORY_TITLE}>
              <SettingsCatalog.Topic description={POPULAR_CATEGORY_DESCRIPTION}>
                {popular.map((row) => (
                  <SettingRow
                    key={row.key}
                    row={row}
                    draft={ownValue(drafts, row.key)}
                    pair={ownValue(pairs, row.key)}
                    pairError={ownValue(errorsOfPairs, row.key)}
                    apiError={ownValue(rowProblems, row.key)?.message}
                    conflict={ownValue(conflicts, row.key)}
                    onConflictAnswered={onConflictAnswered}
                    onUseTheirs={showTheirs}
                    topicName={row.topicTitle}
                    notes={notesOf(row)}
                    onGoToSetting={goToSetting}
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
                  title={topicTitle(topic)}
                  description={category.isOther ? OTHER_CATEGORY_DESCRIPTION : topic.description}
                >
                  {topic.rows.map((row) => (
                    <SettingRow
                      key={row.key}
                      id={settingRowId(row.key)}
                      row={row}
                      draft={ownValue(drafts, row.key)}
                      pair={ownValue(pairs, row.key)}
                      pairError={ownValue(errorsOfPairs, row.key)}
                      apiError={ownValue(rowProblems, row.key)?.message}
                      conflict={ownValue(conflicts, row.key)}
                      onConflictAnswered={onConflictAnswered}
                      onUseTheirs={showTheirs}
                      showKey={!category.isOther}
                      note={ownValue(notes, row.key)}
                      notes={notesOf(row)}
                      highlighted={highlightedKey === row.key}
                      onGoToSetting={goToSetting}
                      dispatch={dispatchFromRow}
                      announce={announce}
                      highlight={searchResult?.matches.get(row.key)?.terms}
                      detailsOpen={detailsOpenOf(row.key)}
                      onDetailsOpenChange={searching ? (open) => setDetailsOpen(row.key, open) : undefined}
                      flash={flashKey === row.key}
                    />
                  ))}
                </SettingsCatalog.Topic>
              ))}
            </SettingsCatalog.Category>
          ))}
        </div>
      </div>
      <SaveBar
        rows={rows}
        pageOrder={pageOrder}
        revealSetting={revealSetting}
        drafts={drafts}
        problem={problem}
        answerId={answer?.id ?? 0}
        rowProblems={rowProblems}
        conflicts={conflicts}
        onAnswer={onAnswer}
        dispatch={dispatch}
        announce={announce}
        containerRef={catalogRef}
        clusterUpdate={clusterUpdate}
      />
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
  const hasDrafts = changedDraftCount(drafts, rows ?? []) > 0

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
        definitions={definitions ?? {}}
        popular={popular}
        rows={rows ?? []}
        drafts={drafts}
        historyAvailable={context?.history?.available !== false}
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
