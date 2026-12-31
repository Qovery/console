import equal from 'fast-deep-equal'
import { useCallback, useReducer } from 'react'
import { type AdvancedSettingsPageRow } from './build-advanced-settings-page'
import { type FieldInput, type Parsed, decode, isSame, parse } from './setting-codec'

export interface DraftEntry {
  base: unknown
  input: FieldInput
  parsed: Parsed
}

export type Drafts = Readonly<Record<string, DraftEntry>>

export type DraftRow = Pick<AdvancedSettingsPageRow, 'key' | 'saved' | 'default' | 'definition'>

export type DraftAction =
  | { type: 'edit'; row: DraftRow; input: FieldInput }
  | { type: 'undo'; key: string }
  | { type: 'reset'; row: DraftRow }

export interface RowState {
  badge: 'unsaved' | 'customized' | null
  line: 'was' | 'default' | 'new-clusters' | null
  canReset: boolean
  error?: string
}

export interface PendingChanges {
  values: Record<string, unknown>
  invalid: string[]
  stale: string[]
}

const NO_DRAFTS: Drafts = {}

function without(drafts: Drafts, key: string): Drafts {
  if (!(key in drafts)) return drafts
  return Object.fromEntries(Object.entries(drafts).filter(([draftKey]) => draftKey !== key))
}

function withEntry(drafts: Drafts, row: DraftRow, input: FieldInput, parsed: Parsed): Drafts {
  const { key, saved, definition } = row
  const backToSaved =
    (parsed.ok && isSame(parsed.value, saved, definition)) || (definition && equal(input, decode(saved, definition)))
  if (backToSaved) return without(drafts, key)
  return { ...drafts, [key]: { base: drafts[key]?.base ?? saved, input, parsed } }
}

export function draftsReducer(drafts: Drafts, action: DraftAction): Drafts {
  switch (action.type) {
    case 'edit': {
      const { row, input } = action
      if (!row.definition) return drafts
      return withEntry(drafts, row, input, parse(input, row.definition))
    }
    case 'undo':
      return without(drafts, action.key)
    case 'reset': {
      const { row } = action
      if (!row.definition || !row.default.known || row.default.uncertain) return drafts
      const value = row.default.value
      return withEntry(drafts, row, decode(value, row.definition), { ok: true, value })
    }
  }
}

export function isCustomized({ saved, default: settingDefault, definition }: DraftRow): boolean {
  return settingDefault.known && !settingDefault.uncertain && !isSame(saved, settingDefault.value, definition)
}

export function rowState(row: DraftRow & Pick<AdvancedSettingsPageRow, 'editable'>, draft?: DraftEntry): RowState {
  if (draft) {
    return { badge: 'unsaved', line: 'was', canReset: false, error: draft.parsed.ok ? undefined : draft.parsed.error }
  }
  if (isCustomized(row)) return { badge: 'customized', line: 'default', canReset: row.editable }
  const { default: settingDefault, saved, definition } = row
  const differsForNewClusters =
    settingDefault.known && settingDefault.uncertain && !isSame(saved, settingDefault.value, definition)
  return { badge: null, line: differsForNewClusters ? 'new-clusters' : null, canReset: false }
}

export function pendingChanges(drafts: Drafts, rows: AdvancedSettingsPageRow[]): PendingChanges {
  const editableRows = new Map(rows.filter(({ editable }) => editable).map((row) => [row.key, row]))
  const changes: PendingChanges = { values: {}, invalid: [], stale: [] }
  for (const [key, draft] of Object.entries(drafts)) {
    const row = editableRows.get(key)
    if (!row) continue
    if (draft.parsed.ok) changes.values[key] = draft.parsed.value
    else changes.invalid.push(key)
    if (!isSame(draft.base, row.saved, row.definition)) changes.stale.push(key)
  }
  return changes
}

interface ClusterDrafts {
  clusterId: string
  drafts: Drafts
}

function clusterDraftsReducer(state: ClusterDrafts, action: DraftAction & { clusterId: string }): ClusterDrafts {
  const drafts = state.clusterId === action.clusterId ? state.drafts : NO_DRAFTS
  return { clusterId: action.clusterId, drafts: draftsReducer(drafts, action) }
}

// The drafts belong to one cluster: moving to another one reads as no draft, without an effect.
export function useAdvancedSettingsDrafts(clusterId: string): [Drafts, (action: DraftAction) => void] {
  const [state, dispatchForCluster] = useReducer(clusterDraftsReducer, { clusterId, drafts: NO_DRAFTS })
  const dispatch = useCallback(
    (action: DraftAction) => dispatchForCluster({ ...action, clusterId }),
    [clusterId, dispatchForCluster]
  )
  return [state.clusterId === clusterId ? state.drafts : NO_DRAFTS, dispatch]
}
