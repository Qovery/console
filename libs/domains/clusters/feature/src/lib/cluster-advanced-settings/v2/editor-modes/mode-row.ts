import { type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import { type EditorValidation } from '@qovery/shared/ui'
import { type AdvancedSettingsPageRow } from '../build-advanced-settings-page'
import { ENTER_A_VALUE } from '../setting-codec'

export type TextValue = string | null

export type ModeRow = Pick<AdvancedSettingsPageRow, 'saved' | 'default'> & {
  definition: ClusterAdvancedSettingDefinition
}

export const EMPTY = 'Empty'
export const LINE_BREAK = /\r\n|\r|\n/

// The row's rule: an emptied text is `""` where the setting holds `""` or can only fall back to it, else `null`.
export function emptyValue({ saved, default: settingDefault, definition }: ModeRow): TextValue {
  if (saved === '') return ''
  return !definition.can_be_unset && settingDefault.known && settingDefault.value === '' ? '' : null
}

export function errorStatus(count: number): string {
  return count === 1 ? '1 error to fix' : `${count} errors to fix`
}

export function emptyValidation(row: ModeRow): EditorValidation {
  if (emptyValue(row) === null && !row.definition.can_be_unset) {
    return { errors: [{ line: 1, message: ENTER_A_VALUE }], status: errorStatus(1) }
  }
  return { errors: [], status: EMPTY }
}
