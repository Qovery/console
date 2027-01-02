import { type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import { type SettingDefault } from '../setting-codec'
import { type ModeRow } from './mode-row'

export const NO_DEFAULT: SettingDefault = { known: true, value: null, uncertain: false }

export function modeRow(
  definition: Partial<ClusterAdvancedSettingDefinition>,
  saved: unknown = null,
  settingDefault: SettingDefault = NO_DEFAULT
): ModeRow {
  return {
    saved,
    default: settingDefault,
    definition: { key: 'nginx.controller.http_snippet', boolean_texts: null, can_be_unset: true, ...definition },
  }
}

export const LONG_TEXT = { kind: 'LONG_TEXT', stored_as: 'TEXT' }
export const LOG_FORMAT = { ...LONG_TEXT, key: 'envoy.log_format' }
export const STATUS_CODES = {
  key: 'nginx.controller.custom_http_errors',
  kind: 'STATUS_CODES',
  stored_as: 'COMMA_TEXT',
  min: 100,
  max: 599,
}

// How long validating a text of a few hundred lines may take while the person types.
export const TYPING_BUDGET_MS = 50

const TIMED_RUNS = 5

// The fastest run is what the code costs; slower runs measure a busy machine.
export function validationTime(validate: () => unknown): number {
  validate()
  let fastest = Infinity
  for (let run = 0; run < TIMED_RUNS; run++) {
    const start = performance.now()
    validate()
    fastest = Math.min(fastest, performance.now() - start)
  }
  return fastest
}
