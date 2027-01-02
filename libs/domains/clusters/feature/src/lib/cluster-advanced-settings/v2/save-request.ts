import { type AdvancedSettingsPatchRequest } from 'qovery-typescript-axios'
import { type AdvancedSettingsPageRow } from './build-advanced-settings-page'
import { fieldTypeOf } from './setting-codec'
import { type Drafts, pairErrors, pendingChanges } from './setting-drafts'

export type SaveRequest =
  | { type: 'send'; patchRequest: Required<Pick<AdvancedSettingsPatchRequest, 'changes' | 'expected'>>; sent: Drafts }
  | { type: 'fix'; keys: string[] }
  | { type: 'nothing' }

export type SaveShortcutKeys = Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'key'>

export function isSaveShortcut(event: SaveShortcutKeys): boolean {
  return (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 's'
}

export type SaveRow = Pick<AdvancedSettingsPageRow, 'key' | 'saved' | 'definition' | 'editable' | 'unsupported'>

export function isSavable({ editable, unsupported, definition }: SaveRow): boolean {
  return (
    editable && !unsupported && fieldTypeOf(definition) !== undefined && (definition?.secret_fields ?? []).length === 0
  )
}

// A reset goes in `changes` with the default the page showed: `reset` would let the API pick a default of its own.
export function buildSaveRequest(drafts: Drafts, rows: readonly SaveRow[]): SaveRequest {
  const savableRows = rows.filter(isSavable)
  const { values, invalid } = pendingChanges(drafts, savableRows)
  const keys = Object.keys(values)
  if (invalid.length === 0 && keys.length === 0) return { type: 'nothing' }
  // q-core checks each pair on the values it would store: a stored violation with no draft refuses the save too.
  const order = savableRows.map(({ key }) => key)
  const pairKeys = Object.keys(pairErrors(drafts, rows)).filter((key) => order.includes(key))
  const toFix = [...new Set([...invalid, ...pairKeys])]
  if (toFix.length > 0) {
    return { type: 'fix', keys: toFix.sort((a, b) => order.indexOf(a) - order.indexOf(b)) }
  }
  return {
    type: 'send',
    patchRequest: {
      changes: values,
      expected: Object.fromEntries(keys.map((key) => [key, drafts[key].base])),
    },
    sent: Object.fromEntries(keys.map((key) => [key, drafts[key]])),
  }
}
