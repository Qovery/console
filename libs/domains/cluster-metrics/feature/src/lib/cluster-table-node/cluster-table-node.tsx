import clsx from 'clsx'
import { type ClusterNodeDto, type NodePoolInfoDto } from 'qovery-ws-typescript-axios'
import { useMemo } from 'react'
import { getNodepoolName, useClusterMetrics, useClusterRunningStatus } from '@qovery/domains/clusters/feature'
import { Badge, Icon, Tooltip } from '@qovery/shared/ui'
import { timeAgo } from '@qovery/shared/util-dates'
import { formatNumber, mibToGib, milliCoreToVCPU, twMerge } from '@qovery/shared/util-js'
import { useClusterNodeReadiness } from '../hooks/use-cluster-node-readiness/use-cluster-node-readiness'
import { MetricProgressBar } from '../metric-progress-bar/metric-progress-bar'
import { type NodeNotReadyState, type NodeReadinessOfNode } from '../utils/node-readiness'

export interface ClusterTableNodeProps {
  organizationId: string
  clusterId: string
  nodePool?: NodePoolInfoDto
  nodes?: ClusterNodeDto[]
  className?: string
}

const KEY_KARPENTER_CAPACITY_TYPE = 'karpenter.sh/capacity-type'

const NOT_READY_STATE_LABELS: Record<Exclude<NodeNotReadyState, 'NOT_READY'>, string> = {
  STARTING: 'Starting',
  MAINTENANCE: 'In maintenance',
  REMOVING: 'Removing',
}

function notReadyStatus({ state, notReadySince }: Extract<NodeReadinessOfNode, { isReady: false }>) {
  if (state === 'NOT_READY') {
    return notReadySince === undefined ? 'Not ready' : `Not ready for ${timeAgo(new Date(notReadySince))}`
  }
  const label = NOT_READY_STATE_LABELS[state]
  return notReadySince === undefined ? label : `${label}, not ready for ${timeAgo(new Date(notReadySince))}`
}

export function ClusterTableNode({
  nodePool,
  nodes: nodesProp,
  organizationId,
  clusterId,
  className,
}: ClusterTableNodeProps) {
  const { data: runningStatus } = useClusterRunningStatus({
    organizationId: organizationId,
    clusterId: clusterId,
  })
  const { data: metrics } = useClusterMetrics({
    organizationId: organizationId,
    clusterId: clusterId,
  })
  const nodeReadiness = useClusterNodeReadiness({ organizationId, clusterId })

  const nodes = useMemo(
    () =>
      nodesProp
        ? [...nodesProp].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        : (nodePool ? metrics?.nodes.filter((node) => getNodepoolName(node) === nodePool.name) : metrics?.nodes)?.sort(
            (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          ),
    [nodePool, nodesProp, metrics?.nodes]
  )
  const nodeWarnings = useMemo(
    () => runningStatus?.computed_status?.node_warnings || {},
    [runningStatus?.computed_status?.node_warnings]
  )

  if (!runningStatus) return null

  // Using div with flex instead of Table.Root for better alignment with cluster-table-nodepool
  // Ensures consistent column widths and spacing between both tables
  return (
    // Below md the six columns don't fit: rows keep a minimum width and the table scrolls horizontally
    <div
      className={twMerge(
        'divide-y divide-neutral overflow-hidden border-t border-neutral text-ssm max-md:overflow-x-auto',
        className
      )}
    >
      <div className="flex divide-x divide-neutral bg-surface-neutral-subtle font-medium text-neutral-subtle max-md:min-w-[760px]">
        <div className="flex h-8 w-1/4 items-center px-3 text-neutral-subtle">Nodes</div>
        <div className="flex h-8 w-1/4 items-center px-3 text-neutral-subtle">CPU</div>
        <div className="flex h-8 w-1/4 items-center px-3 text-neutral-subtle">Memory</div>
        <div className="flex h-8 w-[calc(35%/3)] items-center px-3 text-neutral-subtle">Instance</div>
        <div className="flex h-8 w-[calc(20%/3)] items-center px-3 text-neutral-subtle">Disk</div>
        <div className="flex h-8 w-[calc(20%/3)] items-center px-3 text-neutral-subtle">Age</div>
      </div>

      {nodes?.map((node) => {
        const nodeWarning = nodeWarnings[node.name]

        const readiness = nodeReadiness?.stateOf(node)
        const isNotReady = readiness?.isReady === false
        const isRemoving = readiness?.state === 'REMOVING'
        const isDiskPressure = node.conditions?.some(
          (condition) => condition.type === 'DiskPressure' && condition.status === 'True'
        )
        const isMemoryPressure = node.conditions?.some(
          (condition) => condition.type === 'MemoryPressure' && condition.status === 'True'
        )
        const isPIDPressure = node.conditions?.some(
          (condition) => condition.type === 'PIDPressure' && condition.status === 'True'
        )

        const isWarning = isDiskPressure || isMemoryPressure || isPIDPressure || isNotReady || nodeWarning

        const status = () => {
          if (readiness?.isReady === false) {
            return notReadyStatus(readiness)
          }
          if (isRemoving) {
            return 'Removing'
          }
          if (!isWarning) {
            return 'Ready'
          }
          if (isDiskPressure) {
            return 'DiskPressure - Update the size or your instance type'
          }
          if (isMemoryPressure) {
            return 'MemoryPressure'
          }
          if (isPIDPressure) {
            return 'PIDPressure'
          }
          if (nodeWarning) {
            return nodeWarning[0].message ?? 'Warning'
          }
          return 'Warning'
        }

        return (
          <div
            key={node.name}
            className={twMerge(
              clsx(
                'flex divide-x divide-neutral bg-surface-neutral-subtle transition-colors hover:bg-surface-neutral-componentHover max-md:min-w-[760px]',
                isWarning && 'bg-surface-warning-subtle hover:bg-surface-warning-subtle'
              )
            )}
          >
            <div className="flex h-12 w-1/4 min-w-0 items-center gap-2.5 px-5 font-medium text-neutral">
              <Tooltip content={status()}>
                <span className="flex items-center gap-1">
                  {isNotReady || (isWarning && !isRemoving) ? (
                    <Icon iconName="circle-exclamation" iconStyle="regular" className="text-base text-warning" />
                  ) : isRemoving ? (
                    <Icon iconName="circle-minus" iconStyle="regular" className="text-base text-neutral-subtle" />
                  ) : (
                    <Icon iconName="circle-check" iconStyle="regular" className="text-base text-positive" />
                  )}
                </span>
              </Tooltip>
              <Tooltip content={node.name}>
                <span className="truncate">{node.name}</span>
              </Tooltip>
            </div>
            <div className="flex h-12 w-1/4 items-center px-3">
              <MetricProgressBar
                type="cpu"
                reserved={formatNumber(milliCoreToVCPU(node.resources_allocated.request_cpu_milli))}
                reservedRaw={milliCoreToVCPU(node.resources_allocated.request_cpu_milli)}
                total={formatNumber(milliCoreToVCPU(node.resources_allocatable.cpu_milli))}
                totalRaw={milliCoreToVCPU(node.resources_allocatable.cpu_milli)}
                unit="vCPU"
              />
            </div>
            <div className="flex h-12 w-1/4 items-center px-3">
              <MetricProgressBar
                type="memory"
                reserved={formatNumber(mibToGib(node.resources_allocated.request_memory_mib))}
                reservedRaw={mibToGib(node.resources_allocated.request_memory_mib)}
                total={formatNumber(mibToGib(node.resources_allocatable.memory_mib))}
                totalRaw={mibToGib(node.resources_allocatable.memory_mib)}
                unit="GB"
                isPressure={isMemoryPressure}
              />
            </div>
            <div className="flex h-12 w-[calc(35%/3)] items-center gap-2 overflow-hidden px-3 text-neutral-subtle">
              <div className="flex items-center gap-1.5">
                {node.instance_type && (
                  <Badge variant="surface" radius="full" className="lowercase">
                    {node.instance_type.replace('_', ' ')}
                  </Badge>
                )}
                {node.architecture && (
                  <Badge variant="surface" radius="full" className="lowercase">
                    {node.architecture}
                  </Badge>
                )}
              </div>
              {node.labels[KEY_KARPENTER_CAPACITY_TYPE] === 'spot' && (
                <Tooltip content="Spot instance">
                  <Badge variant="surface" radius="full" className="w-6 justify-center p-0">
                    <svg
                      className="text-neutral-subtle"
                      xmlns="http://www.w3.org/2000/svg"
                      width="12"
                      height="12"
                      fill="none"
                      viewBox="0 0 12 12"
                    >
                      <g fill="currentColor" fillRule="evenodd" clipPath="url(#clip0_29751_96020)" clipRule="evenodd">
                        <path d="M1.5 11.625c0-.31.252-.562.563-.562h7.874a.562.562 0 1 1 0 1.124H2.064a.56.56 0 0 1-.563-.562M1.5.375c0-.31.252-.562.563-.562h7.874a.562.562 0 1 1 0 1.125H2.064A.563.563 0 0 1 1.5.375"></path>
                        <path d="M5.602 5.602c.22-.22.576-.22.796 0L8.88 8.085c.316.316.494.746.494 1.193v2.347a.562.562 0 1 1-1.125 0V9.278c0-.149-.06-.292-.165-.397L6 6.795 3.915 8.881a.56.56 0 0 0-.165.397v2.347a.562.562 0 1 1-1.125 0V9.278c0-.447.178-.876.494-1.193z"></path>
                        <path d="M3.188-.187c.31 0 .562.251.562.562v2.347c0 .149.06.292.165.397L6 5.205l2.085-2.086a.56.56 0 0 0 .165-.397V.375a.563.563 0 0 1 1.125 0v2.347c0 .447-.178.876-.494 1.193L6.398 6.398a.563.563 0 0 1-.796 0L3.12 3.915a1.7 1.7 0 0 1-.494-1.193V.375c0-.31.252-.562.563-.562"></path>
                      </g>
                      <defs>
                        <clipPath id="clip0_29751_96020">
                          <path fill="#fff" d="M0 0h12v12H0z"></path>
                        </clipPath>
                      </defs>
                    </svg>
                  </Badge>
                </Tooltip>
              )}
            </div>
            <div
              className={twMerge(
                clsx('flex h-12 w-[calc(20%/3)] items-center px-3 text-neutral-subtle', {
                  'text-negative': isDiskPressure,
                })
              )}
            >
              {formatNumber(mibToGib(node.resources_capacity.ephemeral_storage_mib || 0))} GB
              {isDiskPressure && (
                <Tooltip content="Node has disk pressure condition. Update the size or your instance type.">
                  <span className="ml-1 inline-block text-negative">
                    <Icon iconName="circle-exclamation" iconStyle="regular" />
                  </span>
                </Tooltip>
              )}
            </div>
            <div className="flex h-12 w-[calc(20%/3)] items-center px-3 text-neutral-subtle">
              {timeAgo(new Date(node.created_at), true)}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default ClusterTableNode
