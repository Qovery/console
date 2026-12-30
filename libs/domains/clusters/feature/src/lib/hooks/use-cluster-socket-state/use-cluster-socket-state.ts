import { useSyncExternalStore } from 'react'
import { type ClusterSocket, clusterSocketStates, getClusterSocketKey } from '../../utils/cluster-socket-state'

interface UseClusterSocketStateProps {
  organizationId: string
  clusterId: string
  socket: ClusterSocket
}

// XXX: This hook requires initializing 'use-cluster-running-status-socket' or 'use-cluster-metrics-socket'
export function useClusterSocketState({ organizationId, clusterId, socket }: UseClusterSocketStateProps) {
  const store = clusterSocketStates[socket]
  const clusterKey = getClusterSocketKey({ organizationId, clusterId })

  return useSyncExternalStore(store.subscribe, () => store.getState(clusterKey))
}

export default useClusterSocketState
