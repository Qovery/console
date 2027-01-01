import { useQuery } from '@tanstack/react-query'
import { type ClusterStatus } from 'qovery-typescript-axios'
import { queries } from '@qovery/state/util-queries'

interface UseClusterStatusProps {
  organizationId: string
  clusterId: string
  refetchInterval?: number | false | ((data: ClusterStatus | undefined) => number | false)
  enabled?: boolean
}

export function useClusterStatus({ organizationId, clusterId, enabled, refetchInterval }: UseClusterStatusProps) {
  return useQuery({
    ...queries.clusters.status({ organizationId, clusterId }),
    enabled,
    refetchInterval,
  })
}

export default useClusterStatus
