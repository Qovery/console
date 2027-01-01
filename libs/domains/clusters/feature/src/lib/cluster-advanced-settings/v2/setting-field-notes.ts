import { type AdvancedSettingsPageRow } from './build-advanced-settings-page'
import { multiItems } from './setting-codec'
import { type Drafts } from './setting-drafts'

export const RETRY_ON_KEY = 'envoy.gateway_api.retry.retry_on'
export const STATUS_CODES_KEY = 'envoy.gateway_api.retry.http_status_codes'
const RETRIABLE_STATUS_CODES = 'retriable-status-codes'

function currentValue(row: AdvancedSettingsPageRow, drafts: Drafts): unknown {
  const draft = drafts[row.key]
  if (!draft) return row.saved
  return draft.parsed.ok ? draft.parsed.value : null
}

function isBlank(value: unknown): boolean {
  if (value === null || value === undefined) return true
  const items = Array.isArray(value) ? value : String(value).split(',')
  return items.every((item) => item === null || item === undefined || String(item).trim() === '')
}

// Notes under a field that depend on another setting, by key: drafts included, so they follow each edit.
export function settingFieldNotes(rows: AdvancedSettingsPageRow[], drafts: Drafts): Record<string, string> {
  const retryOn = rows.find(({ key }) => key === RETRY_ON_KEY)
  const statusCodes = rows.find(({ key }) => key === STATUS_CODES_KEY)
  if (!retryOn || !statusCodes?.editable || statusCodes.unsupported) return {}
  const retriesOnCodes =
    multiItems(currentValue(retryOn, drafts), retryOn.definition)?.includes(RETRIABLE_STATUS_CODES) ?? false
  if (!retriesOnCodes || !isBlank(currentValue(statusCodes, drafts))) return {}
  return { [RETRY_ON_KEY]: `Add the codes in ${statusCodes.definition?.label || statusCodes.label}` }
}
