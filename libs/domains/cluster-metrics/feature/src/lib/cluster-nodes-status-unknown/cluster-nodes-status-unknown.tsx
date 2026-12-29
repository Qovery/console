import { useClusterSocketState } from '@qovery/domains/clusters/feature'
import { Icon } from '@qovery/shared/ui'
import { ClusterNodesLastUpdate } from '../cluster-nodes-last-update/cluster-nodes-last-update'

export interface ClusterNodesStatusUnknownProps {
  organizationId: string
  clusterId: string
}

export function ClusterNodesStatusUnknown({ organizationId, clusterId }: ClusterNodesStatusUnknownProps) {
  const { lastFrameAt } = useClusterSocketState({ organizationId, clusterId, socket: 'metrics' })

  return (
    <div className="h-64">
      <div className="flex h-full flex-col items-center justify-center gap-1 rounded border border-neutral bg-surface-neutral py-10 text-sm text-neutral">
        <Icon className="text-xl text-neutral-subtle" iconName="circle-info" iconStyle="regular" />
        <span className="font-medium">Node status unknown: the cluster agent isn't reporting.</span>
        {lastFrameAt !== undefined && <ClusterNodesLastUpdate lastFrameAt={lastFrameAt} />}
      </div>
    </div>
  )
}

export default ClusterNodesStatusUnknown
