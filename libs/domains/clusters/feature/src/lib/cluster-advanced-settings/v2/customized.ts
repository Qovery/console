import { type AdvancedSettingsPageCategory, type AdvancedSettingsPageRow } from './build-advanced-settings-page'
import { type Drafts, differsForNewClusters, isCustomized } from './setting-drafts'

function uniqueRows(categories: AdvancedSettingsPageCategory[]): AdvancedSettingsPageRow[] {
  const rowsByKey = new Map<string, AdvancedSettingsPageRow>()
  for (const { topics } of categories) {
    for (const { rows } of topics) {
      for (const row of rows) if (!rowsByKey.has(row.key)) rowsByKey.set(row.key, row)
    }
  }
  return [...rowsByKey.values()]
}

export function customizedCount(categories: AdvancedSettingsPageCategory[]): number {
  return uniqueRows(categories).filter(isCustomized).length
}

export function uncertainDifferCount(categories: AdvancedSettingsPageCategory[]): number {
  return uniqueRows(categories).filter(differsForNewClusters).length
}

export function isShownWhenCustomized(drafts: Drafts): (row: AdvancedSettingsPageRow) => boolean {
  return (row) => isCustomized(row) || row.key in drafts
}

export function noCustomizedDescription(uncertainDiffering: number): string {
  if (uncertainDiffering === 0) return 'Every setting has its default value.'
  const differ = uncertainDiffering === 1 ? '1 setting differs' : `${uncertainDiffering} settings differ`
  return `No setting differs from this cluster's default. ${differ} from the default for new clusters.`
}
