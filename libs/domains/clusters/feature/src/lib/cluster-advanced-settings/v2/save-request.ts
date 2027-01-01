import { type AdvancedSettingsPatchRequest } from 'qovery-typescript-axios'
import { type AdvancedSettingsPageRow } from './build-advanced-settings-page'
import { fieldTypeOf } from './setting-codec'
import { type Drafts, pendingChanges } from './setting-drafts'

export type SaveRequest =
  | { type: 'send'; patchRequest: Required<Pick<AdvancedSettingsPatchRequest, 'changes' | 'expected'>>; sent: Drafts }
  | { type: 'fix'; keys: string[] }
  | { type: 'nothing' }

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
  if (invalid.length > 0) {
    const order = savableRows.map(({ key }) => key)
    return { type: 'fix', keys: [...invalid].sort((a, b) => order.indexOf(a) - order.indexOf(b)) }
  }
  const keys = Object.keys(values)
  if (keys.length === 0) return { type: 'nothing' }
  return {
    type: 'send',
    patchRequest: {
      changes: values,
      expected: Object.fromEntries(keys.map((key) => [key, drafts[key].base])),
    },
    sent: Object.fromEntries(keys.map((key) => [key, drafts[key]])),
  }
}
