import { useEffect, useState } from 'react'
import { match } from 'ts-pattern'
import { useClusterMetrics, useClusterSocketState } from '@qovery/domains/clusters/feature'

const LOADING_TIMEOUT_MS = 3_000

export type ClusterNodesState = 'loading' | 'live' | 'unknown'

interface UseClusterNodesStateProps {
  organizationId: string
  clusterId: string
}

// XXX: This hook requires initializing 'use-cluster-metrics-socket'
export function useClusterNodesState({ organizationId, clusterId }: UseClusterNodesStateProps) {
  const { data: metrics } = useClusterMetrics({ organizationId, clusterId })
  const { isLive, lastFrameAt } = useClusterSocketState({ organizationId, clusterId, socket: 'metrics' })

  // Nodes are live only from a frame of the current connection, never from cached metrics
  const hasLiveMetrics = isLive && typeof metrics === 'object' && metrics !== null
  const isWaitingForFirstFrame = !isLive && lastFrameAt === undefined && typeof metrics !== 'string'
  const clusterKey = `${organizationId}/${clusterId}`
  const [timedOutClusterKey, setTimedOutClusterKey] = useState<string>()

  useEffect(() => {
    if (!isWaitingForFirstFrame) {
      return
    }
    const timeoutId = setTimeout(() => setTimedOutClusterKey(clusterKey), LOADING_TIMEOUT_MS)
    return () => clearTimeout(timeoutId)
  }, [isWaitingForFirstFrame, clusterKey])

  const state = match({ hasLiveMetrics, isLoading: isWaitingForFirstFrame && timedOutClusterKey !== clusterKey })
    .returnType<ClusterNodesState>()
    .with({ hasLiveMetrics: true }, () => 'live')
    .with({ isLoading: true }, () => 'loading')
    .otherwise(() => 'unknown')

  return { state, lastFrameAt }
}

export default useClusterNodesState
