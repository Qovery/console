import { type SyntheticEvent } from 'react'
import { Link, Tooltip } from '@qovery/shared/ui'

export interface NodepoolLinkProps {
  organizationId: string
  clusterId: string
  nodepool: string
}

// The link sits in table rows that navigate or expand on click and on Enter
const stopPropagation = (event: SyntheticEvent) => event.stopPropagation()

export function NodepoolLink({ organizationId, clusterId, nodepool }: NodepoolLinkProps) {
  return (
    <Tooltip content={nodepool}>
      <Link
        to="/organization/$organizationId/cluster/$clusterId/overview"
        params={{ organizationId, clusterId }}
        search={{ nodepool }}
        color="brand"
        className="block min-w-0 max-w-max truncate font-normal"
        onClick={stopPropagation}
        onKeyDown={stopPropagation}
      >
        {nodepool}
      </Link>
    </Tooltip>
  )
}

export default NodepoolLink
