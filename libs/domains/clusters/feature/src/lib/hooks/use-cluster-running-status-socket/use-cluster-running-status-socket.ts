import { type QueryClient } from '@tanstack/react-query'
import { type ClusterStatusDto } from 'qovery-ws-typescript-axios'
import { useCallback } from 'react'
import { QOVERY_WS } from '@qovery/shared/util-node-env'
import { queries, useReactQueryWsSubscription } from '@qovery/state/util-queries'
import { useClusterSocketConnection } from '../use-cluster-socket-connection/use-cluster-socket-connection'

interface UseClusterRunningStatusSocketProps {
  organizationId: string
  clusterId: string
}

export function useClusterRunningStatusSocket({ organizationId, clusterId }: UseClusterRunningStatusSocketProps) {
  const connectionRef = useClusterSocketConnection({ organizationId, clusterId, socket: 'status' })

  // Stable callback references so that `useReactQueryWsSubscription` does not
  // tear down and re-open the websocket on every parent re-render.
  const onMessage = useCallback(
    (queryClient: QueryClient, message: ClusterStatusDto) => {
      queryClient.setQueryData(queries.clusters.runningStatus({ organizationId, clusterId }).queryKey, message)
      connectionRef.current?.receiveFrame()
    },
    [organizationId, clusterId, connectionRef]
  )

  const onDisconnect = useCallback(
    (queryClient: QueryClient, event: CloseEvent) => {
      connectionRef.current?.disconnect()
      // API returns a string for the reason, which lets us know when the status is unavailable
      const isNotFound = event.reason.includes('NotFound')
      if (isNotFound) {
        queryClient.setQueryData(queries.clusters.runningStatus({ organizationId, clusterId }).queryKey, 'NotFound')
      }
    },
    [organizationId, clusterId, connectionRef]
  )

  useReactQueryWsSubscription({
    url: QOVERY_WS + '/cluster/status',
    urlSearchParams: {
      organization: organizationId,
      cluster: clusterId,
    },
    onMessage,
    onDisconnect,
    shouldReconnect: true,
    resetBackoffOnFirstMessage: true,
  })
}

export default useClusterRunningStatusSocket
