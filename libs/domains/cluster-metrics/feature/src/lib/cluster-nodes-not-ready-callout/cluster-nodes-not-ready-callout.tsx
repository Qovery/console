import { useParams } from '@tanstack/react-router'
import { Callout, Icon } from '@qovery/shared/ui'
import { dateFullFormat, timeAgo } from '@qovery/shared/util-dates'
import { useIntervalTick } from '@qovery/shared/util-hooks'
import { pluralize } from '@qovery/shared/util-js'
import { useClusterNodeReadiness } from '../hooks/use-cluster-node-readiness/use-cluster-node-readiness'
import { useClusterNodesState } from '../hooks/use-cluster-nodes-state/use-cluster-nodes-state'

const MAX_LISTED_NODES = 5
const REFRESH_INTERVAL_MS = 30_000

export function ClusterNodesNotReadyCallout() {
  const { organizationId = '', clusterId = '' } = useParams({ strict: false })
  const { state: nodesState, tableState } = useClusterNodesState({ organizationId, clusterId })
  const readiness = useClusterNodeReadiness({ organizationId, clusterId })
  const notReadyNodes = readiness?.notReady.filter((node) => node.state === 'NOT_READY') ?? []
  const isShown = nodesState === 'live' && notReadyNodes.length > 0
  useIntervalTick(isShown, REFRESH_INTERVAL_MS)

  if (!isShown) {
    return null
  }

  const hiddenCount = notReadyNodes.length - MAX_LISTED_NODES

  return (
    <Callout.Root color="yellow" className="items-start">
      <Callout.Icon>
        <Icon iconName="triangle-exclamation" iconStyle="regular" />
      </Callout.Icon>
      <Callout.Text>
        <Callout.TextHeading>
          {notReadyNodes.length} {pluralize(notReadyNodes.length, 'node', 'nodes')} not ready
        </Callout.TextHeading>
        <Callout.TextDescription className="flex flex-col gap-1">
          {notReadyNodes.slice(0, MAX_LISTED_NODES).map(({ name, notReadySince }) => (
            <span key={name}>
              <span className="break-all font-medium">{name}</span>: not ready
              {notReadySince !== undefined &&
                ` for ${timeAgo(new Date(notReadySince))} (since ${dateFullFormat(notReadySince, undefined, 'HH:mm')})`}
            </span>
          ))}
          {hiddenCount > 0 && (
            <span>
              and {hiddenCount} more {pluralize(hiddenCount, 'node', 'nodes')}
              {tableState === 'live' && ': see the node table'}
            </span>
          )}
        </Callout.TextDescription>
      </Callout.Text>
    </Callout.Root>
  )
}

export default ClusterNodesNotReadyCallout
