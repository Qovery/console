import { useClusterSocketState } from '@qovery/domains/clusters/feature'
import { EmptyState } from '@qovery/shared/ui'
import { ClusterNodesLastUpdate } from '../cluster-nodes-last-update/cluster-nodes-last-update'

export interface ClusterNodesStatusUnknownProps {
  organizationId: string
  clusterId: string
}

export function ClusterNodesStatusUnknown({ organizationId, clusterId }: ClusterNodesStatusUnknownProps) {
  const { lastFrameAt } = useClusterSocketState({ organizationId, clusterId, socket: 'metrics' })

  return (
    <EmptyState
      icon="circle-info"
      iconStyle="regular"
      title="Node status unknown: the cluster agent isn't reporting."
      description={lastFrameAt !== undefined ? <ClusterNodesLastUpdate lastFrameAt={lastFrameAt} /> : undefined}
    />
  )
}

export default ClusterNodesStatusUnknown
