import { type ClusterAdvancedSettings } from 'qovery-typescript-axios'
import { normalizeAdvancedSettingValue, objectFlattener } from '@qovery/shared/util-js'

export function normalizeClusterAdvancedSettings(
  advancedSettings: ClusterAdvancedSettings | Record<string, unknown>,
  defaultAdvancedSettings?: ClusterAdvancedSettings,
  savedAdvancedSettings?: ClusterAdvancedSettings
): ClusterAdvancedSettings {
  return Object.fromEntries(
    Object.entries(advancedSettings).map(([key, value]) => [
      key,
      normalizeAdvancedSettingValue(
        value,
        defaultAdvancedSettings?.[key as keyof ClusterAdvancedSettings],
        savedAdvancedSettings?.[key as keyof ClusterAdvancedSettings]
      ),
    ])
  ) as ClusterAdvancedSettings
}

export function buildClusterAdvancedSettingsPayload(
  data: Record<string, unknown>,
  defaultAdvancedSettings?: ClusterAdvancedSettings,
  savedAdvancedSettings?: ClusterAdvancedSettings
): ClusterAdvancedSettings {
  const flatData = Object.fromEntries(Object.entries(data).filter(([key]) => key.includes('.')))
  const nestedData = Object.fromEntries(Object.entries(data).filter(([key]) => !key.includes('.')))
  const dataFormatted = {
    ...flatData,
    ...objectFlattener(nestedData),
  }

  return normalizeClusterAdvancedSettings(dataFormatted, defaultAdvancedSettings, savedAdvancedSettings)
}
