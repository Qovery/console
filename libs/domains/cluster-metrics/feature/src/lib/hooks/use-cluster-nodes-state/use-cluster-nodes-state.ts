import { useEffect, useState } from 'react'
import { match } from 'ts-pattern'
import { useClusterMetrics, useClusterRunningStatus, useClusterSocketState } from '@qovery/domains/clusters/feature'
import { getNodeSummary } from '../../utils/node-readiness'

const LOADING_TIMEOUT_MS = 3_000

export type ClusterNodesState = 'loading' | 'live' | 'unknown'

interface UseClusterNodesStateProps {
  organizationId: string
  clusterId: string
}

interface SocketNodes {
  isLive: boolean
  lastFrameAt?: number
  hasNodes: boolean
  isNotFound: boolean
}

function nodesStateOf({ isLive, lastFrameAt, hasNodes, isNotFound }: SocketNodes, isLoadingTimedOut: boolean) {
  // Nodes are live only from a frame of the current connection, never from cached data
  return match({
    hasLiveNodes: isLive && hasNodes,
    isWaiting: isWaitingForFirstFrame({ isLive, lastFrameAt, isNotFound }),
  })
    .returnType<ClusterNodesState>()
    .with({ hasLiveNodes: true }, () => 'live')
    .with({ isWaiting: true }, () => (isLoadingTimedOut ? 'unknown' : 'loading'))
    .otherwise(() => 'unknown')
}

function isWaitingForFirstFrame({ isLive, lastFrameAt, isNotFound }: Omit<SocketNodes, 'hasNodes'>) {
  return !isLive && lastFrameAt === undefined && !isNotFound
}

// XXX: This hook requires initializing 'use-cluster-running-status-socket' and 'use-cluster-metrics-socket'
export function useClusterNodesState({ organizationId, clusterId }: UseClusterNodesStateProps) {
  const { data: runningStatus } = useClusterRunningStatus({ organizationId, clusterId })
  const { data: metrics } = useClusterMetrics({ organizationId, clusterId })
  const statusSocket = useClusterSocketState({ organizationId, clusterId, socket: 'status' })
  const metricsSocket = useClusterSocketState({ organizationId, clusterId, socket: 'metrics' })

  const rows: SocketNodes = {
    ...metricsSocket,
    hasNodes: typeof metrics === 'object' && metrics !== null,
    isNotFound: typeof metrics === 'string',
  }
  // The counts come from the status socket when its frames carry the node summary, else from the metrics' conditions.
  // An agent the status socket can't find leaves the counts unknown, whatever the metrics socket still holds
  const counts = match(runningStatus)
    .returnType<SocketNodes>()
    .when(
      (status) => typeof status === 'string',
      () => ({ ...statusSocket, hasNodes: false, isNotFound: true })
    )
    .when(
      (status) => getNodeSummary(status) !== undefined,
      () => ({ ...statusSocket, hasNodes: true, isNotFound: false })
    )
    .otherwise(() => rows)

  const isWaiting = isWaitingForFirstFrame(counts) || isWaitingForFirstFrame(rows)
  const clusterKey = `${organizationId}/${clusterId}`
  const [timedOutClusterKey, setTimedOutClusterKey] = useState<string>()

  useEffect(() => {
    if (!isWaiting) {
      return
    }
    const timeoutId = setTimeout(() => setTimedOutClusterKey(clusterKey), LOADING_TIMEOUT_MS)
    return () => clearTimeout(timeoutId)
  }, [isWaiting, clusterKey])

  const isLoadingTimedOut = timedOutClusterKey === clusterKey
  const state = nodesStateOf(counts, isLoadingTimedOut)
  const rowsState = nodesStateOf(rows, isLoadingTimedOut)
  // The node table needs its rows from the metrics socket and its states from the counts' socket
  const tableState = match([state, rowsState])
    .returnType<ClusterNodesState>()
    .when(
      (states) => states.includes('unknown'),
      () => 'unknown'
    )
    .when(
      (states) => states.includes('loading'),
      () => 'loading'
    )
    .otherwise(() => 'live')

  return { state, tableState, lastFrameAt: counts.lastFrameAt }
}

export default useClusterNodesState
