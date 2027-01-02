import { type UseQueryResult, useQueryClient } from '@tanstack/react-query'
import { useBlocker, useLocation, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { type ClusterAdvancedSettings } from 'qovery-typescript-axios'
import {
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
import { Button, Callout, EmptyState, Icon, SettingsCatalog, StickyActionFormToaster, toast } from '@qovery/shared/ui'
import { isForbiddenError, pluralize, scrollToElement } from '@qovery/shared/util-js'
import { queries } from '@qovery/state/util-queries'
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
import { buildSaveRequest } from './save-request'
import {
  type DraftAction,
  type Drafts,
  changedDraftCount,
  discardedDraftMessage,
  ownValue,
  pairErrors,
  pairRowsByKey,
  useAdvancedSettingsDrafts,
} from './setting-drafts'
import { settingFieldNotes } from './setting-field-notes'
import { SettingRow } from './setting-row'
import { type ClusterUpdate, useClusterUpdate } from './use-cluster-update'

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

// A value on several lines has no field: the page still scrolls to its row.
function focusSetting(container: HTMLElement | null, key: string) {
  const field = settingField(container, key)
  scrollToElement(field ?? settingContainer(container, key), 'center')
  field?.focus({ preventScroll: true })
}

function firstInPageOrder(pageOrder: string[], keys: string[]): string | undefined {
  return pageOrder.find((key) => keys.includes(key))
}

function saveBar(container: HTMLElement | null): HTMLElement | null | undefined {
  return container?.querySelector<HTMLElement>('[data-testid="sticky-action-form-toaster"]')
}

// The bar hides once nothing is left, and a conflict's choices once answered: focus goes to a setting, not <body>.
// A multi-line value has no field, so the next setting with one takes it, or else the first heading.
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

function isSaveShortcut(event: KeyboardEvent): boolean {
  return (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 's'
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
  const { organizationId = '', clusterId = '' } = useParams({ strict: false })
  const queryClient = useQueryClient()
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
    () => [...(isCustomizedOn ? [] : popular), ...rows].map(({ key }) => key),
    [isCustomizedOn, popular, rows]
  )

  // A setting the Customized filter hides is shown by turning the filter off, then focused once it is back.
  const revealAfterCommitRef = useRef<string | undefined>(undefined)
  const revealSetting = (key: string) => {
    if (isCustomizedOn && !settingContainer(catalogRef.current, key)) {
      revealAfterCommitRef.current = key
      setCustomized(false)
      return
    }
    focusSetting(catalogRef.current, key)
  }
  useLayoutEffect(() => {
    const key = revealAfterCommitRef.current
    if (key === undefined || isCustomizedOn) return
    revealAfterCommitRef.current = undefined
    focusSetting(catalogRef.current, key)
  })

  const visibleCategories =
    isCustomizedOn && narrowedId !== ALL_HASH
      ? shownCategories.filter(({ hash }) => hash === narrowedId)
      : shownCategories

  return (
    <div ref={catalogRef} className={`flex flex-col gap-8 ${CATALOG_SCROLL_MARGIN_CLASS_NAME}`}>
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
                draft={ownValue(drafts, row.key)}
                pair={ownValue(pairs, row.key)}
                pairError={ownValue(errorsOfPairs, row.key)}
                apiError={ownValue(rowProblems, row.key)?.message}
                conflict={ownValue(conflicts, row.key)}
                onConflictAnswered={onConflictAnswered}
                onUseTheirs={showTheirs}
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
                  draft={ownValue(drafts, row.key)}
                  pair={ownValue(pairs, row.key)}
                  pairError={ownValue(errorsOfPairs, row.key)}
                  apiError={ownValue(rowProblems, row.key)?.message}
                  conflict={ownValue(conflicts, row.key)}
                  onConflictAnswered={onConflictAnswered}
                  onUseTheirs={showTheirs}
                  showKey={!category.isOther}
                  note={ownValue(notes, row.key)}
                  dispatch={dispatch}
                  announce={announce}
                />
              ))}
            </SettingsCatalog.Topic>
          ))}
        </SettingsCatalog.Category>
      ))}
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
