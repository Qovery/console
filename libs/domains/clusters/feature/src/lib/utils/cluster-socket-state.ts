export type ClusterSocket = 'status' | 'metrics'

type ClusterSocketConnectionStatus = 'connecting' | 'live' | 'disconnected'

export interface ClusterSocketState {
  /** At least one connection of this socket received a frame since it last connected */
  isLive: boolean
  /** Time of the latest frame of any connection in this session, in milliseconds */
  lastFrameAt?: number
}

export interface ClusterSocketConnection {
  receiveFrame: () => void
  disconnect: () => void
  leave: () => void
}

interface ClusterSocketEntry {
  connections: Map<number, ClusterSocketConnectionStatus>
  state: ClusterSocketState
}

const NO_CONNECTION: ClusterSocketState = { isLive: false }

export function getClusterSocketKey({ organizationId, clusterId }: { organizationId: string; clusterId: string }) {
  return `${organizationId}/${clusterId}`
}

export function createClusterSocketStateStore() {
  const entries = new Map<string, ClusterSocketEntry>()
  const listeners = new Set<() => void>()
  let lastConnectionId = 0

  function setConnection(clusterKey: string, connectionId: number, status?: ClusterSocketConnectionStatus) {
    const entry = entries.get(clusterKey) ?? { connections: new Map(), state: NO_CONNECTION }
    entries.set(clusterKey, entry)

    if (status) {
      entry.connections.set(connectionId, status)
    } else {
      entry.connections.delete(connectionId)
    }

    const isLive = [...entry.connections.values()].includes('live')
    const lastFrameAt = status === 'live' ? Date.now() : entry.state.lastFrameAt
    if (isLive === entry.state.isLive && lastFrameAt === entry.state.lastFrameAt) {
      return
    }
    entry.state = { isLive, lastFrameAt }
    listeners.forEach((listener) => listener())
  }

  function isConnected(clusterKey: string, connectionId: number) {
    return entries.get(clusterKey)?.connections.has(connectionId) ?? false
  }

  return {
    connect(clusterKey: string): ClusterSocketConnection {
      const connectionId = ++lastConnectionId
      setConnection(clusterKey, connectionId, 'connecting')

      return {
        receiveFrame() {
          if (isConnected(clusterKey, connectionId)) setConnection(clusterKey, connectionId, 'live')
        },
        disconnect() {
          if (isConnected(clusterKey, connectionId)) setConnection(clusterKey, connectionId, 'disconnected')
        },
        leave() {
          setConnection(clusterKey, connectionId)
        },
      }
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getState(clusterKey: string): ClusterSocketState {
      return entries.get(clusterKey)?.state ?? NO_CONNECTION
    },
  }
}

export const clusterSocketStates: Record<ClusterSocket, ReturnType<typeof createClusterSocketStateStore>> = {
  status: createClusterSocketStateStore(),
  metrics: createClusterSocketStateStore(),
}
