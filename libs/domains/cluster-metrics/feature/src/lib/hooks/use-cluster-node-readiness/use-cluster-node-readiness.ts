import { useMemo } from 'react'
import { useClusterMetrics, useClusterRunningStatus } from '@qovery/domains/clusters/feature'
import { getNodeReadiness, getNodeSummary } from '../../utils/node-readiness'

interface UseClusterNodeReadinessProps {
  organizationId: string
  clusterId: string
}

// XXX: This hook requires initializing 'use-cluster-running-status-socket' and 'use-cluster-metrics-socket'
export function useClusterNodeReadiness({ organizationId, clusterId }: UseClusterNodeReadinessProps) {
  const { data: runningStatus } = useClusterRunningStatus({ organizationId, clusterId })
  const { data: metrics } = useClusterMetrics({ organizationId, clusterId })
  const nodeSummary = getNodeSummary(runningStatus)
  const nodes = typeof metrics === 'object' && metrics !== null ? metrics.nodes : undefined

  return useMemo(() => getNodeReadiness({ nodeSummary, nodes }), [nodeSummary, nodes])
}

export default useClusterNodeReadiness
