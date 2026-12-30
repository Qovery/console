import { useQuery } from '@tanstack/react-query'
import { queries } from '@qovery/state/util-queries'

interface UseClusterAdvancedSettingsContextProps {
  organizationId: string
  clusterId: string
}

export function useClusterAdvancedSettingsContext({
  organizationId,
  clusterId,
}: UseClusterAdvancedSettingsContextProps) {
  return useQuery({
    ...queries.clusters.advancedSettingsContext({ organizationId, clusterId }),
  })
}

export default useClusterAdvancedSettingsContext
