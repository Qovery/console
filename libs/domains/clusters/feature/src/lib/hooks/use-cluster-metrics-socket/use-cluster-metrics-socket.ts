import { type ClusterMetricsDto } from 'qovery-ws-typescript-axios'
import { QOVERY_WS } from '@qovery/shared/util-node-env'
import { queries, useReactQueryWsSubscription } from '@qovery/state/util-queries'
import { useClusterSocketConnection } from '../use-cluster-socket-connection/use-cluster-socket-connection'

interface UseClusterMetricsSocketProps {
  organizationId: string
  clusterId: string
  enabled?: boolean
}

export function useClusterMetricsSocket({ organizationId, clusterId, enabled = true }: UseClusterMetricsSocketProps) {
  const connectionRef = useClusterSocketConnection({ organizationId, clusterId, socket: 'metrics', enabled })

  useReactQueryWsSubscription({
    url: QOVERY_WS + '/cluster/metrics',
    enabled,
    urlSearchParams: {
      organization: organizationId,
      cluster: clusterId,
    },
    shouldReconnect: true,
    resetBackoffOnFirstMessage: true,
    onMessage(queryClient, message: ClusterMetricsDto) {
      // XXX: Filter out Fargate nodes (nodes without instance_type)
      const filteredMessage = {
        ...message,
        nodes: message.nodes?.filter((node) => node.instance_type),
      }
      queryClient.setQueryData(queries.clusters.metrics({ organizationId, clusterId }).queryKey, filteredMessage)
      connectionRef.current?.receiveFrame()
    },
    onDisconnect(queryClient, event: CloseEvent) {
      connectionRef.current?.disconnect()
      // XXX: API returns a string for the reason, which allows us to know if the status is available or not
      const isNotFound = event.reason.includes('NotFound')
      if (isNotFound) {
        queryClient.setQueryData(queries.clusters.metrics({ organizationId, clusterId }).queryKey, 'NotFound')
      }
    },
  })
}

export default useClusterMetricsSocket
