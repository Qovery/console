import equal from 'fast-deep-equal'
import { useReducer } from 'react'
import { type AdvancedSettingsPageRow } from './build-advanced-settings-page'
import { NUMBER_PAIRS } from './number-rules'
import {
  type CodecDefinition,
  type FieldInput,
  type Parsed,
  decode,
  isJsonTextKey,
  isSame,
  parse,
} from './setting-codec'
import { aboveHighError, belowLowError, numberText, numberWithUnitText, storedNumber } from './setting-number'

export interface DraftEntry {
  base: unknown
  input: FieldInput
  parsed: Parsed
  /** Set on blur, or after a pause in typing, while the text is invalid. */
  revealed?: boolean
  /** Set by a reveal while the row's pair is violated; cleared by any change that leaves the pair not violated. */
  pairShown?: boolean
  /** Set once a change leaves the row's pair valid: a stored violation no longer shows before a reveal. */
  pairFixed?: boolean
}

export type Drafts = Readonly<Record<string, DraftEntry>>

export type DraftRow = Pick<AdvancedSettingsPageRow, 'key' | 'saved' | 'default' | 'definition'>

export type PairRow = Pick<AdvancedSettingsPageRow, 'key' | 'saved' | 'definition' | 'editable'>

export interface PairRows {
  low: PairRow
  high: PairRow
}

// `pair` holds both rows of the pair the acted-on row belongs to: a pair error's visibility depends on the two.
export type DraftAction = (
  | { type: 'edit'; row: DraftRow; input: FieldInput }
  | { type: 'undo'; key: string }
  | { type: 'reset'; row: DraftRow }
  | { type: 'discard'; keys: string[] }
  | { type: 'saved'; clusterId: string; sent: Drafts; stored: Readonly<Record<string, unknown>> }
  | { type: 'keep-mine'; key: string; base: unknown }
  | { type: 'reveal'; key: string }
  | { type: 'blur'; row: DraftRow }
) & { pair?: PairRows }

export interface RowState {
  badge: 'unsaved' | 'customized' | null
  line: 'was' | 'default' | 'new-clusters' | null
  canReset: boolean
  error?: string
  pairError?: string
}

export interface PendingChanges {
  values: Record<string, unknown>
  invalid: string[]
  stale: string[]
}

const NO_DRAFTS: Drafts = {}

// API keys can be named like `Object.prototype` members (`toString`, `__proto__`): only own entries count.
export function ownValue<T>(record: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined
}

function without(drafts: Drafts, key: string): Drafts {
  if (!(key in drafts)) return drafts
  return Object.fromEntries(Object.entries(drafts).filter(([draftKey]) => draftKey !== key))
}

// An own error already shown stays while the text stays invalid; a text that turns invalid waits for the next reveal.
function withEntry(drafts: Drafts, row: DraftRow, input: FieldInput, parsed: Parsed): Drafts {
  const previous = ownValue(drafts, row.key)
  const base = previous ? previous.base : row.saved
  const revealed = previous?.revealed === true && !parsed.ok
  const entry: DraftEntry = { base, input, parsed }
  if (revealed) entry.revealed = true
  if (previous?.pairShown) entry.pairShown = true
  if (previous?.pairFixed) entry.pairFixed = true
  return { ...drafts, [row.key]: entry }
}

function trimmedOrNull(text: string | null): string | null {
  const trimmed = text?.trim() ?? ''
  return trimmed === '' ? null : trimmed
}

// An emptied field reads as `null`; on a setting that can't be unset but defaults to `""`, it means `""`.
function withEmptyText(input: FieldInput, { default: settingDefault, definition }: DraftRow): FieldInput {
  const emptyIsDefault = !definition?.can_be_unset && settingDefault.known && settingDefault.value === ''
  return input.type === 'text' && input.text === null && emptyIsDefault ? { type: 'text', text: '' } : input
}

function textAsParsed(text: string | null, definition: CodecDefinition): string | null {
  if (text === null || definition.stored_as !== 'NUMBER') return text
  return trimmedOrNull(text)
}

// A typed text that parses back to the saved value ("60." for 60) is still being typed: only the shown text clears it.
function isBackToSaved({ saved, definition }: DraftRow, input: FieldInput, parsed: Parsed): boolean {
  if (!definition) return false
  const shown = decode(saved, definition)
  if (input.type === 'number') return shown.type === 'number' && trimmedOrNull(input.text) === shown.text
  if (input.type === 'text') {
    if (shown.type !== 'text') return false
    if (textAsParsed(input.text, definition) === shown.text) return true
    return isJsonTextKey(definition.key) && parsed.ok && isSame(parsed.value, saved, definition)
  }
  return (parsed.ok && isSame(parsed.value, saved, definition)) || equal(input, shown)
}

/**
 * False for a number draft that shows as the saved value ("1 000" or "5m" for a saved 300, "80%" for 0.800000011920929):
 * it shows and sends nothing.
 */
export function hasChange(
  { saved, definition }: Pick<DraftRow, 'saved' | 'definition'>,
  draft: DraftEntry | undefined
): boolean {
  if (!draft) return false
  if (draft.input.type !== 'number' || !draft.parsed.ok) return true
  if (!definition) return !isSame(draft.parsed.value, saved, definition)
  return numberText(draft.parsed.value, definition) !== numberText(saved, definition)
}

function isCleared(input: FieldInput): boolean {
  return (input.type === 'text' || input.type === 'number') && trimmedOrNull(input.text) === null
}

function changedDrafts(drafts: Drafts, action: DraftAction): Drafts {
  switch (action.type) {
    case 'edit': {
      const { row } = action
      if (!row.definition) return drafts
      const input = withEmptyText(action.input, row)
      const parsed = parse(input, row.definition)
      if (isBackToSaved(row, input, parsed)) return without(drafts, row.key)
      return withEntry(drafts, row, input, parsed)
    }
    case 'undo':
      return without(drafts, action.key)
    case 'reset': {
      const { row } = action
      if (!row.definition || !row.default.known || row.default.uncertain) return drafts
      const value = row.default.value
      if (isSame(value, row.saved, row.definition)) return without(drafts, row.key)
      return withEntry(drafts, row, decode(value, row.definition), { ok: true, value })
    }
    case 'discard':
      return action.keys.reduce(without, drafts)
    case 'saved':
      return Object.entries(action.sent).reduce(
        (next, [key, sent]) => withSaved(next, key, sent, action.stored),
        drafts
      )
    // A refetch never moves `base`: only the person's choice to save over the value someone else saved does.
    case 'keep-mine': {
      const draft = ownValue(drafts, action.key)
      return draft ? { ...drafts, [action.key]: { ...draft, base: action.base } } : drafts
    }
    case 'reveal': {
      const draft = ownValue(drafts, action.key)
      if (!draft || draft.parsed.ok || draft.revealed) return drafts
      return { ...drafts, [action.key]: { ...draft, revealed: true } }
    }
    case 'blur': {
      const { row } = action
      const draft = ownValue(drafts, row.key)
      if (draft && !hasChange(row, draft)) return without(drafts, row.key)
      return changedDrafts(drafts, { type: 'reveal', key: row.key })
    }
  }
}

// A draft edited while its save was in flight stays, based on what that save stored: the API now holds it.
function withSaved(drafts: Drafts, key: string, sent: DraftEntry, stored: Readonly<Record<string, unknown>>): Drafts {
  const draft = drafts[key]
  if (!draft) return drafts
  if (equal(draft.input, sent.input)) return without(drafts, key)
  const sentValue = sent.parsed.ok ? sent.parsed.value : draft.base
  // A key missing from the stored settings reads as its default, which a reset just sent.
  const base = stored[key] !== undefined ? stored[key] : sentValue
  return { ...drafts, [key]: { ...draft, base } }
}

function withPairMark(drafts: Drafts, { low, high }: PairRows, mark: 'pairShown' | 'pairFixed', on: boolean): Drafts {
  let next = drafts
  for (const key of [low.key, high.key]) {
    const draft = next[key]
    if (!draft || (draft[mark] === true) === on) continue
    const entry = { ...draft }
    if (on) entry[mark] = true
    else delete entry[mark]
    next = { ...next, [key]: entry }
  }
  return next
}

// A pair error shows from a reveal while the pair is violated, until a change leaves it not violated.
// Only an invalid draft leaves the pair unfixed: a valid null ends the check as a valid pair does.
export function draftsReducer(drafts: Drafts, action: DraftAction): Drafts {
  const next = changedDrafts(drafts, action)
  if (!action.pair) return next
  const { low, high } = action.pair
  if (!isViolated(pairSide(low, next), pairSide(high, next))) {
    const hidden = withPairMark(next, action.pair, 'pairShown', false)
    if (hasInvalidDraft(low, next) || hasInvalidDraft(high, next)) return hidden
    return withPairMark(hidden, action.pair, 'pairFixed', true)
  }
  return action.type === 'reveal' || action.type === 'blur' ? withPairMark(next, action.pair, 'pairShown', true) : next
}

export interface PairError {
  text: string
  shown: boolean
}

interface PairSide {
  value: number
  definition: AdvancedSettingsPageRow['definition']
  draft?: DraftEntry
}

function changedDraft(row: PairRow, drafts: Drafts): DraftEntry | undefined {
  const draft = ownValue(drafts, row.key)
  return row.editable && hasChange(row, draft) ? draft : undefined
}

function hasInvalidDraft(row: PairRow, drafts: Drafts): boolean {
  return changedDraft(row, drafts)?.parsed.ok === false
}

// The row's valid draft, else its saved value. An invalid draft or a value that isn't a number skips the check.
function pairSide(row: PairRow | undefined, drafts: Drafts): PairSide | undefined {
  if (!row || hasInvalidDraft(row, drafts)) return undefined
  const draft = changedDraft(row, drafts)
  const value = storedNumber(draft?.parsed.ok ? draft.parsed.value : row.saved)
  if (value === undefined) return undefined
  return { value, definition: row.definition, draft }
}

function isViolated(low: PairSide | undefined, high: PairSide | undefined): boolean {
  return low !== undefined && high !== undefined && low.value > high.value
}

function isStoredViolation(low: PairRow | undefined, high: PairRow | undefined): boolean {
  const lowValue = storedNumber(low?.saved)
  const highValue = storedNumber(high?.saved)
  return lowValue !== undefined && highValue !== undefined && lowValue > highValue
}

/** One error per row of a pair whose low side is above its high side. A stored violation shows until first fixed. */
export function pairErrors(drafts: Drafts, rows: readonly PairRow[]): Record<string, PairError> {
  const rowsByKey = new Map(rows.map((row) => [row.key, row]))
  const errors: Record<string, PairError> = {}
  for (const { low: lowKey, high: highKey, lowName, highName } of NUMBER_PAIRS) {
    const lowRow = rowsByKey.get(lowKey)
    const highRow = rowsByKey.get(highKey)
    const low = pairSide(lowRow, drafts)
    const high = pairSide(highRow, drafts)
    if (!low || !high || !isViolated(low, high)) continue
    const storedShown = isStoredViolation(lowRow, highRow) && !low.draft?.pairFixed && !high.draft?.pairFixed
    const shown = storedShown || low.draft?.pairShown === true || high.draft?.pairShown === true
    errors[lowKey] = { text: aboveHighError(highName, numberWithUnitText(high.value, high.definition)), shown }
    errors[highKey] = { text: belowLowError(lowName, numberWithUnitText(low.value, low.definition)), shown }
  }
  return errors
}

/** Both rows of each pair whose two sides are on the page, under each side's key. */
export function pairRowsByKey(rows: PairRow[]): Record<string, PairRows> {
  const rowsByKey = new Map(rows.map((row) => [row.key, row]))
  const pairs: Record<string, PairRows> = {}
  for (const { low: lowKey, high: highKey } of NUMBER_PAIRS) {
    const low = rowsByKey.get(lowKey)
    const high = rowsByKey.get(highKey)
    if (!low || !high) continue
    pairs[lowKey] = { low, high }
    pairs[highKey] = { low, high }
  }
  return pairs
}

export function isCustomized({ saved, default: settingDefault, definition }: DraftRow): boolean {
  return settingDefault.known && !settingDefault.uncertain && !isSame(saved, settingDefault.value, definition)
}

export function differsForNewClusters({ saved, default: settingDefault, definition }: DraftRow): boolean {
  return settingDefault.known && settingDefault.uncertain && !isSame(saved, settingDefault.value, definition)
}

export function rowState(
  row: DraftRow & Pick<AdvancedSettingsPageRow, 'editable' | 'unsupported'>,
  draft?: DraftEntry,
  pairError?: PairError
): RowState {
  if (row.unsupported) return { badge: null, line: null, canReset: false }
  if (!row.editable) return { badge: isCustomized(row) ? 'customized' : null, line: null, canReset: false }
  const shownPairError = pairError?.shown ? { pairError: pairError.text } : {}
  if (draft && hasChange(row, draft)) {
    const { input, parsed } = draft
    const isNumber = input.type === 'number'
    const showsError = !parsed.ok && (!isNumber || draft.revealed === true)
    // A cleared number that can't be unset keeps Reset beside Undo: the default is never put back silently.
    const canReset = isNumber && !parsed.ok && isCleared(input) && row.default.known && !row.default.uncertain
    if (showsError) return { badge: 'unsaved', line: 'was', canReset, error: parsed.error }
    return { badge: 'unsaved', line: 'was', canReset, ...shownPairError }
  }
  if (isCustomized(row)) return { badge: 'customized', line: 'default', canReset: true, ...shownPairError }
  return { badge: null, line: differsForNewClusters(row) ? 'new-clusters' : null, canReset: false, ...shownPairError }
}

export function pendingChanges(
  drafts: Drafts,
  rows: readonly Pick<AdvancedSettingsPageRow, 'key' | 'saved' | 'definition' | 'editable'>[]
): PendingChanges {
  const editableRows = new Map(rows.filter(({ editable }) => editable).map((row) => [row.key, row]))
  // Assigning `values.__proto__` would set the prototype: `Object.fromEntries` defines it as an own key.
  const values = new Map<string, unknown>()
  const invalid: string[] = []
  const stale: string[] = []
  const pairs = pairErrors(drafts, rows)
  for (const [key, draft] of Object.entries(drafts)) {
    const row = editableRows.get(key)
    if (!row || !hasChange(row, draft)) continue
    if (draft.parsed.ok && ownValue(pairs, key) === undefined) values.set(key, draft.parsed.value)
    else invalid.push(key)
    if (!isSame(draft.base, row.saved, row.definition)) stale.push(key)
  }
  return { values: Object.fromEntries(values), invalid, stale }
}

// What the save bar and the leave guard count: a number draft that shows as the saved value is none.
export function changedDraftCount(drafts: Drafts, rows: Parameters<typeof pendingChanges>[1]): number {
  const { values, invalid } = pendingChanges(drafts, rows)
  return Object.keys(values).length + invalid.length
}

export type ShownRow = Pick<AdvancedSettingsPageRow, 'key' | 'label' | 'editable' | 'unsupported'>

export interface HiddenDraft {
  key: string
  label: string
  reason: 'read-only' | 'unsupported'
}

// An unsupported setting still at its default leaves the page: its label comes from the rows shown before.
export function hiddenDrafts(
  drafts: Drafts,
  rows: readonly ShownRow[],
  previousLabels: Readonly<Record<string, string>> = {}
): HiddenDraft[] {
  const rowsByKey = new Map(rows.map((row) => [row.key, row]))
  return Object.keys(drafts).flatMap((key): HiddenDraft[] => {
    const row = rowsByKey.get(key)
    if (!row) return [{ key, label: previousLabels[key] ?? key, reason: 'unsupported' }]
    if (row.unsupported) return [{ key, label: row.label, reason: 'unsupported' }]
    return row.editable ? [] : [{ key, label: row.label, reason: 'read-only' }]
  })
}

export function discardedDraftMessage({ label, reason }: HiddenDraft): string {
  const state = reason === 'read-only' ? 'is now read-only' : 'is no longer supported'
  return `${label}: change discarded, the setting ${state}`
}

const NO_DISCARDS: readonly HiddenDraft[] = []

interface ClusterDrafts {
  clusterId: string
  drafts: Drafts
  labels: Readonly<Record<string, string>>
  // A new array on each discard, so its identity marks one announcement.
  discarded: readonly HiddenDraft[]
}

type ClusterDraftsAction = DraftAction | { type: 'sync'; clusterId: string; rows?: readonly ShownRow[] }

function emptyDrafts(clusterId: string): ClusterDrafts {
  return { clusterId, drafts: NO_DRAFTS, labels: {}, discarded: NO_DISCARDS }
}

function draftLabels(drafts: Drafts, rows: readonly ShownRow[]): Record<string, string> {
  return Object.fromEntries(
    rows.filter(({ key }) => ownValue(drafts, key) !== undefined).map(({ key, label }) => [key, label])
  )
}

// Returns `state` itself when nothing changed, whatever the rows' identity: the hook syncs during render.
function withShownRows(state: ClusterDrafts, rows?: readonly ShownRow[]): ClusterDrafts {
  if (!rows) return state
  const hidden = hiddenDrafts(state.drafts, rows, state.labels)
  const drafts = hidden.reduce((remaining, { key }) => without(remaining, key), state.drafts)
  const labels = draftLabels(drafts, rows)
  if (hidden.length === 0 && equal(labels, state.labels)) return state
  return { ...state, drafts, labels, discarded: hidden.length > 0 ? hidden : state.discarded }
}

function clusterDraftsReducer(state: ClusterDrafts, action: ClusterDraftsAction): ClusterDrafts {
  if (action.type === 'sync') {
    return withShownRows(state.clusterId === action.clusterId ? state : emptyDrafts(action.clusterId), action.rows)
  }
  // A save that ends after a switch to another cluster touches none of that cluster's drafts.
  if (action.type === 'saved' && action.clusterId !== state.clusterId) return state
  const drafts = draftsReducer(state.drafts, action)
  return drafts === state.drafts ? state : { ...state, drafts }
}

export function useAdvancedSettingsDrafts(
  clusterId: string,
  rows?: readonly ShownRow[]
): [Drafts, (action: DraftAction) => void, readonly HiddenDraft[]] {
  const [stored, dispatch] = useReducer(clusterDraftsReducer, clusterId, emptyDrafts)
  // Adjusts state to the new props during render, so no render shows another cluster's drafts or a hidden one.
  const sync: ClusterDraftsAction = { type: 'sync', clusterId, rows }
  const state = clusterDraftsReducer(stored, sync)
  if (state !== stored) dispatch(sync)
  return [state.drafts, dispatch, state.discarded]
}
