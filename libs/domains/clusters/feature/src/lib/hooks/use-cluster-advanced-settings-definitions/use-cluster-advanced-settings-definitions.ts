import { useQuery } from '@tanstack/react-query'
import { queries } from '@qovery/state/util-queries'

export function useClusterAdvancedSettingsDefinitions() {
  return useQuery({
    ...queries.clusters.advancedSettingsDefinitions,
    staleTime: Infinity,
  })
}

export default useClusterAdvancedSettingsDefinitions
