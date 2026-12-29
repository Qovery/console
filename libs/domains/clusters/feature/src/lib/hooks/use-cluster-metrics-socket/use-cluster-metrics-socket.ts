import { type ClusterMetricsDto } from 'qovery-ws-typescript-axios'
import { QOVERY_WS } from '@qovery/shared/util-node-env'
import { queries, useReactQueryWsSubscription } from '@qovery/state/util-queries'
import { useClusterSocketConnection } from '../use-cluster-socket-connection/use-cluster-socket-connection'

const KEY_COMPUTE_TYPE = 'eks.amazonaws.com/compute-type'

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
      // Fargate nodes are left out, as in the node summary of the cluster status
      const filteredMessage = {
        ...message,
        nodes: message.nodes?.filter((node) => node.labels?.[KEY_COMPUTE_TYPE] !== 'fargate'),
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
