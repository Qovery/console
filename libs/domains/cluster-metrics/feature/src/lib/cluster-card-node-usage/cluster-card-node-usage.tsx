import { match } from 'ts-pattern'
import { useCluster, useClusterRunningStatus } from '@qovery/domains/clusters/feature'
import { Icon, Link, ProgressBar, Skeleton, Tooltip } from '@qovery/shared/ui'
import { calculatePercentage, pluralize } from '@qovery/shared/util-js'
import { ClusterNodesLastUpdate } from '../cluster-nodes-last-update/cluster-nodes-last-update'
import { useClusterNodeReadiness } from '../hooks/use-cluster-node-readiness/use-cluster-node-readiness'
import { useClusterNodesState } from '../hooks/use-cluster-nodes-state/use-cluster-nodes-state'
import { type NodeNotReadyState, type NodeReadiness } from '../utils/node-readiness'

const MAX_INT_32 = 2 ** 31 - 1

export interface ClusterCardNodeUsageProps {
  organizationId: string
  clusterId: string
}

function namesOf(readiness: NodeReadiness, state: NodeNotReadyState) {
  return readiness.notReady.filter((node) => node.state === state).map(({ name }) => name)
}

function NodeReadinessTooltip({
  readiness,
  nodeWarnings,
}: {
  readiness: NodeReadiness
  nodeWarnings: Record<string, unknown>
}) {
  const notReadyCount = namesOf(readiness, 'NOT_READY').length
  // `notReady` lists every node whose Ready condition isn't True: a node down isn't counted twice
  const notReadyNames = new Set(readiness.notReady.map(({ name }) => name))
  const warningCount = Object.keys(nodeWarnings).filter((name) => !notReadyNames.has(name)).length
  const rows = [
    { label: 'Warning', count: warningCount, iconClassName: 'text-warning', names: [] },
    { label: 'Not ready', count: notReadyCount, iconClassName: 'text-warningInvert', names: [] },
    {
      label: 'Starting',
      count: readiness.starting,
      iconClassName: 'text-brand',
      names: namesOf(readiness, 'STARTING'),
    },
    {
      label: 'In maintenance',
      count: readiness.maintenance,
      iconClassName: 'text-brand',
      names: namesOf(readiness, 'MAINTENANCE'),
    },
  ]

  return (
    <div className="flex flex-col gap-1">
      <div className="flex w-full items-center gap-1.5">
        <Icon iconName="check-circle" iconStyle="regular" className="text-positiveInvert" />
        <span>Ready {pluralize(readiness.ready, 'node', 'nodes')}</span>
        <span className="ml-auto block pl-3 font-semibold">{readiness.ready}</span>
      </div>
      {rows
        .filter(({ count }) => count > 0)
        .map(({ label, count, iconClassName, names }) => (
          <div key={label} className="flex flex-col gap-0.5">
            <div className="flex w-full items-center gap-1.5">
              <Icon iconName="exclamation-circle" iconStyle="regular" className={iconClassName} />
              <span>
                {label} {pluralize(count, 'node', 'nodes')}
              </span>
              <span className="ml-auto block pl-3 font-semibold">{count}</span>
            </div>
            {names.map((name) => (
              <span key={name} className="break-all pl-[18px] font-normal text-neutralInvert-subtle">
                {name}
              </span>
            ))}
          </div>
        ))}
    </div>
  )
}

export function ClusterCardNodeUsage({ organizationId, clusterId }: ClusterCardNodeUsageProps) {
  const { data: runningStatus } = useClusterRunningStatus({
    organizationId: organizationId,
    clusterId: clusterId,
  })
  const { state: nodesState, lastFrameAt } = useClusterNodesState({ organizationId, clusterId })
  const readiness = useClusterNodeReadiness({ organizationId, clusterId })
  const liveReadiness = nodesState === 'live' ? readiness : undefined
  const isMaxNodesSizeReached = Boolean(liveReadiness && runningStatus?.computed_status?.is_max_nodes_size_reached)
  const isNodesLoading = nodesState === 'loading'

  const { data: cluster } = useCluster({ organizationId, clusterId })
  const isEksAnywhereCluster = cluster?.cloud_provider === 'AWS' && cluster?.kubernetes === 'PARTIALLY_MANAGED'
  const hasKnownMaxRunningNodes =
    typeof cluster?.max_running_nodes === 'number' && cluster.max_running_nodes !== MAX_INT_32

  const shouldDisplayNodeLimits = match(cluster)
    .with({ cloud_provider: 'GCP' }, () => false)
    .with({ cloud_provider: 'ON_PREMISE' }, () => false)
    .with({ cloud_provider: 'AWS', instance_type: 'KARPENTER' }, () => false)
    .otherwise(() => true)

  const notReadyCount = liveReadiness ? namesOf(liveReadiness, 'NOT_READY').length : 0
  const inProgressCount = liveReadiness ? liveReadiness.starting + liveReadiness.maintenance : 0
  const readyPercentage = liveReadiness ? calculatePercentage(liveReadiness.ready, liveReadiness.total) : 0
  const notReadyPercentage = liveReadiness ? calculatePercentage(notReadyCount, liveReadiness.total) : 0
  const inProgressPercentage = liveReadiness ? calculatePercentage(inProgressCount, liveReadiness.total) : 0

  const secondaryLines = liveReadiness
    ? [
        { count: liveReadiness.removing, label: 'being removed' },
        { count: liveReadiness.starting, label: 'starting' },
        { count: liveReadiness.maintenance, label: 'in maintenance' },
      ].filter(({ count }) => count > 0)
    : []

  return (
    <div className="flex flex-col justify-between gap-2.5 rounded border border-neutral bg-surface-neutral p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-neutral-subtle">Nodes</p>
          <Skeleton
            width={32}
            height={32}
            show={!cluster || isNodesLoading}
            className={!cluster || isNodesLoading ? 'mt-1' : ''}
            rounded
          >
            {liveReadiness && liveReadiness.total > 0 ? (
              <p className="flex flex-wrap items-baseline gap-x-1.5">
                <span className="text-[28px] font-medium text-neutral">
                  {liveReadiness.ready} of {liveReadiness.total}
                </span>
                <span className="text-sm text-neutral-subtle">
                  {pluralize(liveReadiness.total, 'node', 'nodes')} ready
                </span>
              </p>
            ) : (
              <span className="text-[28px] font-medium text-neutral">
                {liveReadiness ? 'No nodes reported' : 'Unknown'}
              </span>
            )}
          </Skeleton>
          {secondaryLines.map(({ count, label }) => (
            <p key={label} className="text-sm text-neutral-subtle">
              {count} {pluralize(count, 'node', 'nodes')} {label}
            </p>
          ))}
          {cluster && nodesState === 'unknown' && lastFrameAt !== undefined && (
            <p className="text-sm text-neutral-subtle">
              <ClusterNodesLastUpdate lastFrameAt={lastFrameAt} />
            </p>
          )}
        </div>
        {match(cluster?.cloud_provider)
          .with('GCP', () => null)
          .with('ON_PREMISE', () => null)
          .when(
            () => isEksAnywhereCluster,
            () => null
          )
          .otherwise(() => (
            <Tooltip
              open={isMaxNodesSizeReached}
              classNameContent={isMaxNodesSizeReached ? 'py-2' : ''}
              content={
                isMaxNodesSizeReached ? (
                  <span className="block max-w-[194px] border-l-[3px] border-warning-strong pl-2.5 text-sm">
                    Maximum node usage detected. Review affected services below
                  </span>
                ) : (
                  'Edit resources'
                )
              }
            >
              <Link
                as="button"
                color="current"
                to="/organization/$organizationId/cluster/$clusterId/settings/resources"
                params={{ organizationId, clusterId }}
              >
                <Icon iconName="gear" iconStyle="regular" className="text-base text-neutral-subtle" />
              </Link>
            </Tooltip>
          ))}
      </div>
      <Skeleton width="100%" height={8} show={!cluster || isNodesLoading}>
        <div className="flex w-full flex-col gap-2.5">
          {shouldDisplayNodeLimits && (
            <div className="flex items-center justify-between text-sm text-neutral-subtle">
              <span>min: {cluster?.min_running_nodes}</span>
              {hasKnownMaxRunningNodes ? <span>max: {cluster?.max_running_nodes}</span> : null}
            </div>
          )}
          {liveReadiness && liveReadiness.total > 0 ? (
            <Tooltip
              content={
                <NodeReadinessTooltip
                  readiness={liveReadiness}
                  nodeWarnings={runningStatus?.computed_status?.node_warnings ?? {}}
                />
              }
              classNameContent="min-w-[157px] max-w-[280px] px-2.5 py-1.5"
            >
              <ProgressBar.Root>
                {inProgressPercentage > 0 && <ProgressBar.Cell value={inProgressPercentage} color="var(--brand-9)" />}
                {readyPercentage > 0 && <ProgressBar.Cell value={readyPercentage} color="var(--positive-9)" />}
                {notReadyPercentage > 0 && <ProgressBar.Cell value={notReadyPercentage} color="var(--warning-9)" />}
              </ProgressBar.Root>
            </Tooltip>
          ) : (
            <ProgressBar.Root />
          )}
        </div>
      </Skeleton>
    </div>
  )
}

export default ClusterCardNodeUsage
