import { type EditorMode } from '@qovery/shared/ui'
import { type AdvancedSettingsPageRow } from '../build-advanced-settings-page'
import { isJsonTextKey } from '../setting-codec'
import { jsonTextMode } from './json-text'
import { type TextValue } from './mode-row'
import { plainTextMode } from './plain-text'
import { statusCodesMode } from './status-codes'

const SECRET_KINDS = ['CERTIFICATE', 'CERTIFICATE_LIST']

// `undefined`: the row opens no editor.
export function editorModeFor(
  row: Pick<AdvancedSettingsPageRow, 'saved' | 'default' | 'definition'>
): EditorMode<TextValue> | undefined {
  const { definition } = row
  if (!definition) return undefined
  if ((definition.secret_fields?.length ?? 0) > 0 || SECRET_KINDS.includes(definition.kind ?? '')) return undefined
  const modeRow = { ...row, definition }
  if (definition.kind === 'LONG_TEXT' && definition.stored_as === 'TEXT') {
    return isJsonTextKey(definition.key) ? jsonTextMode(modeRow) : plainTextMode(modeRow)
  }
  if (definition.kind === 'STATUS_CODES' && definition.stored_as === 'COMMA_TEXT') return statusCodesMode(modeRow)
  return undefined
}
