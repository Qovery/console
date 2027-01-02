import { settingsSearchParam } from '@qovery/shared/util-js'

export interface AdvancedSettingsSearch {
  customized?: boolean
  q?: string
}

export function validateAdvancedSettingsSearch({
  customized,
  q,
  ...search
}: Record<string, unknown>): AdvancedSettingsSearch {
  // An explicit undefined drops a stale `customized` that the router would otherwise keep from the raw URL.
  return {
    ...search,
    customized: customized === true || customized === 'true' ? true : undefined,
    q: settingsSearchParam.parse(q),
  }
}
