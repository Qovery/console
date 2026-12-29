import { dateFullFormat, timeAgo } from '@qovery/shared/util-dates'
import { useIntervalTick } from '@qovery/shared/util-hooks'

const REFRESH_INTERVAL_MS = 30_000

export interface ClusterNodesLastUpdateProps {
  lastFrameAt: number
}

export function ClusterNodesLastUpdate({ lastFrameAt }: ClusterNodesLastUpdateProps) {
  useIntervalTick(true, REFRESH_INTERVAL_MS)

  return (
    <p className="text-sm text-neutral-subtle">
      Last update {dateFullFormat(lastFrameAt, undefined, 'HH:mm')} ({timeAgo(new Date(lastFrameAt))} ago)
    </p>
  )
}

export default ClusterNodesLastUpdate
