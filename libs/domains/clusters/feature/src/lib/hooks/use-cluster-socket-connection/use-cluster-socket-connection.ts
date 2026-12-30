import { useEffect, useRef } from 'react'
import {
  type ClusterSocket,
  type ClusterSocketConnection,
  clusterSocketStates,
  getClusterSocketKey,
} from '../../utils/cluster-socket-state'

interface UseClusterSocketConnectionProps {
  organizationId: string
  clusterId: string
  socket: ClusterSocket
  enabled?: boolean
}

export function useClusterSocketConnection({
  organizationId,
  clusterId,
  socket,
  enabled = true,
}: UseClusterSocketConnectionProps) {
  const store = clusterSocketStates[socket]
  const clusterKey = getClusterSocketKey({ organizationId, clusterId })
  const connectionRef = useRef<ClusterSocketConnection | undefined>(undefined)

  useEffect(() => {
    if (!enabled) {
      return
    }

    const connection = store.connect(clusterKey)
    connectionRef.current = connection
    // Unmounting aborts the socket without any close callback, so the connection leaves here
    return connection.leave
  }, [store, clusterKey, enabled])

  return connectionRef
}

export default useClusterSocketConnection
