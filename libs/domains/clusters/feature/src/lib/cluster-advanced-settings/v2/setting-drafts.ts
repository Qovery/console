import equal from 'fast-deep-equal'
import { useReducer } from 'react'
import { type AdvancedSettingsPageRow } from './build-advanced-settings-page'
import { type CodecDefinition, type FieldInput, type Parsed, decode, isSame, parse } from './setting-codec'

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
  const base = row.key in drafts ? drafts[row.key].base : row.saved
  return { ...drafts, [row.key]: { base, input, parsed } }
}

function textAsParsed(text: string | null, definition: CodecDefinition): string | null {
  if (text === null || definition.stored_as !== 'NUMBER') return text
  const trimmed = text.trim()
  return trimmed === '' ? null : trimmed
}

// A typed text that parses back to the saved value ("60." for 60) is still being typed: only the shown text clears it.
function isBackToSaved({ saved, definition }: DraftRow, input: FieldInput, parsed: Parsed): boolean {
  if (!definition) return false
  const shown = decode(saved, definition)
  if (input.type === 'text') return shown.type === 'text' && textAsParsed(input.text, definition) === shown.text
  return (parsed.ok && isSame(parsed.value, saved, definition)) || equal(input, shown)
}

export function draftsReducer(drafts: Drafts, action: DraftAction): Drafts {
  switch (action.type) {
    case 'edit': {
      const { row, input } = action
      if (!row.definition) return drafts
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
  }
}

export function isCustomized({ saved, default: settingDefault, definition }: DraftRow): boolean {
  return settingDefault.known && !settingDefault.uncertain && !isSame(saved, settingDefault.value, definition)
}

export function rowState(
  row: DraftRow & Pick<AdvancedSettingsPageRow, 'editable' | 'unsupported'>,
  draft?: DraftEntry
): RowState {
  if (row.unsupported) return { badge: null, line: null, canReset: false }
  if (!row.editable) return { badge: isCustomized(row) ? 'customized' : null, line: null, canReset: false }
  if (draft) {
    return { badge: 'unsaved', line: 'was', canReset: false, error: draft.parsed.ok ? undefined : draft.parsed.error }
  }
  if (isCustomized(row)) return { badge: 'customized', line: 'default', canReset: true }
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

type ClusterDraftsAction = DraftAction | { type: 'switch'; clusterId: string }

function clusterDraftsReducer(state: ClusterDrafts, action: ClusterDraftsAction): ClusterDrafts {
  if (action.type === 'switch') {
    return state.clusterId === action.clusterId ? state : { clusterId: action.clusterId, drafts: NO_DRAFTS }
  }
  const drafts = draftsReducer(state.drafts, action)
  return drafts === state.drafts ? state : { ...state, drafts }
}

export function useAdvancedSettingsDrafts(clusterId: string): [Drafts, (action: DraftAction) => void] {
  const [state, dispatch] = useReducer(clusterDraftsReducer, { clusterId, drafts: NO_DRAFTS })
  // Adjusts state to the new prop during render, so no render shows another cluster's drafts.
  if (state.clusterId !== clusterId) dispatch({ type: 'switch', clusterId })
  return [state.clusterId === clusterId ? state.drafts : NO_DRAFTS, dispatch]
}
