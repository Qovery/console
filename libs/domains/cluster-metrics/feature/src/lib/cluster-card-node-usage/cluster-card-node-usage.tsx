import { useEffect, useMemo, useState } from 'react'
import { match } from 'ts-pattern'
import {
  useCluster,
  useClusterMetrics,
  useClusterRunningStatus,
  useClusterSocketState,
} from '@qovery/domains/clusters/feature'
import { Icon, Link, ProgressBar, Skeleton, Tooltip } from '@qovery/shared/ui'
import { calculatePercentage, pluralize } from '@qovery/shared/util-js'
import { ClusterNodesLastUpdate } from '../cluster-nodes-last-update/cluster-nodes-last-update'

const MAX_INT_32 = 2 ** 31 - 1
const LOADING_TIMEOUT_MS = 3_000

export interface ClusterCardNodeUsageProps {
  organizationId: string
  clusterId: string
}

export function ClusterCardNodeUsage({ organizationId, clusterId }: ClusterCardNodeUsageProps) {
  const { data: runningStatus } = useClusterRunningStatus({
    organizationId: organizationId,
    clusterId: clusterId,
  })
  const { data: metrics } = useClusterMetrics({
    organizationId: organizationId,
    clusterId: clusterId,
  })
  const metricsSocket = useClusterSocketState({ organizationId, clusterId, socket: 'metrics' })
  const isMaxNodesSizeReached = runningStatus?.computed_status?.is_max_nodes_size_reached

  // Counts are shown only from a frame of the current connection, never from a cached one
  const hasLiveMetrics = metricsSocket.isLive && typeof metrics === 'object' && metrics !== null
  const isWaitingForFirstFrame = !metricsSocket.isLive && metricsSocket.lastFrameAt === undefined
  const clusterKey = `${organizationId}/${clusterId}`
  const [timedOutClusterKey, setTimedOutClusterKey] = useState<string>()

  useEffect(() => {
    if (!isWaitingForFirstFrame) {
      return
    }
    const timeoutId = setTimeout(() => setTimedOutClusterKey(clusterKey), LOADING_TIMEOUT_MS)
    return () => clearTimeout(timeoutId)
  }, [isWaitingForFirstFrame, clusterKey])

  const isMetricsLoading = isWaitingForFirstFrame && timedOutClusterKey !== clusterKey
  const isNodeStatusUnknown = !hasLiveMetrics && !isMetricsLoading

  const { data: cluster } = useCluster({ organizationId, clusterId })
  const isEksAnywhereCluster = cluster?.cloud_provider === 'AWS' && cluster?.kubernetes === 'PARTIALLY_MANAGED'
  const hasKnownMaxRunningNodes =
    typeof cluster?.max_running_nodes === 'number' && cluster.max_running_nodes !== MAX_INT_32

  const shouldDisplayNodeLimits = match(cluster)
    .with({ cloud_provider: 'GCP' }, () => false)
    .with({ cloud_provider: 'ON_PREMISE' }, () => false)
    .with({ cloud_provider: 'AWS', instance_type: 'KARPENTER' }, () => false)
    .otherwise(() => true)
  const shouldUseMaxRunningNodes = shouldDisplayNodeLimits && hasKnownMaxRunningNodes

  const totalNodes = useMemo(
    () => (!shouldUseMaxRunningNodes ? metrics?.nodes?.length : cluster?.max_running_nodes) || 0,
    [metrics?.nodes, cluster?.max_running_nodes, shouldUseMaxRunningNodes]
  )

  const healthyNodes = useMemo(
    () =>
      metrics?.nodes?.filter(
        (node) => node.conditions?.find((condition) => condition.type === 'Ready')?.status === 'True'
      ).length || 0,
    [metrics?.nodes]
  )

  const warningNodes = useMemo(
    () => Object.keys(runningStatus?.computed_status?.node_warnings || {}).length || 0,
    [runningStatus?.computed_status?.node_warnings]
  )

  const deployingNodes = useMemo(
    () =>
      metrics?.nodes?.filter(
        (node) => node.conditions?.find((condition) => condition.type === 'Ready')?.status === 'False'
      ).length || 0,
    [metrics?.nodes]
  )

  const healthyPercentage = calculatePercentage(healthyNodes, totalNodes)
  const warningPercentage = calculatePercentage(warningNodes, totalNodes)
  const deployingPercentage = calculatePercentage(deployingNodes, totalNodes)

  const tooltipContent = (
    <div className="flex flex-col gap-1">
      <div className="flex items-center">
        <div className="flex w-full items-center gap-1.5">
          <Icon iconName="check-circle" iconStyle="regular" className="text-positiveInvert" />
          <span>Healthy {pluralize(healthyNodes - warningNodes, 'node', 'nodes')}</span>
          <span className="ml-auto block font-semibold">{healthyNodes - warningNodes}</span>
        </div>
      </div>
      {warningNodes > 0 && (
        <div className="flex w-full items-center gap-1.5">
          <Icon iconName="exclamation-circle" iconStyle="regular" className="text-warning" />
          <span>Warning {pluralize(warningNodes, 'node', 'nodes')}</span>
          <span className="ml-auto block font-semibold">{warningNodes}</span>
        </div>
      )}
      {deployingNodes > 0 && (
        <div className="flex w-full items-center gap-1.5">
          <Icon iconName="exclamation-circle" iconStyle="regular" className="text-brand" />
          <span>Deploying {pluralize(deployingNodes, 'node', 'nodes')}</span>
          <span className="ml-auto block font-semibold">{deployingNodes}</span>
        </div>
      )}
    </div>
  )

  return (
    <div className="flex flex-col justify-between rounded border border-neutral bg-surface-neutral p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-neutral-subtle">Nodes usage</p>
          <Skeleton
            width={32}
            height={32}
            show={!cluster || isMetricsLoading}
            className={!cluster || isMetricsLoading ? 'mt-1' : ''}
            rounded
          >
            <span className="text-[28px] font-medium text-neutral">
              {hasLiveMetrics ? metrics.nodes?.length : 'Unknown'}
            </span>
          </Skeleton>
          {cluster && isNodeStatusUnknown && metricsSocket.lastFrameAt !== undefined && (
            <ClusterNodesLastUpdate lastFrameAt={metricsSocket.lastFrameAt} />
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
      <Skeleton width="100%" height={8} show={!cluster || isMetricsLoading}>
        <div className="flex w-full flex-col gap-2.5">
          {shouldDisplayNodeLimits && (
            <div className="flex items-center justify-between text-sm text-neutral-subtle">
              <span>min: {cluster?.min_running_nodes}</span>
              {hasKnownMaxRunningNodes ? <span>max: {cluster?.max_running_nodes}</span> : null}
            </div>
          )}
          {hasLiveMetrics ? (
            <Tooltip content={tooltipContent} classNameContent="w-[157px] px-2.5 py-1.5">
              <ProgressBar.Root>
                {deployingPercentage > 0 && <ProgressBar.Cell value={deployingPercentage} color="var(--brand-9)" />}
                {healthyPercentage > 0 && <ProgressBar.Cell value={healthyPercentage} color="var(--positive-9)" />}
                {warningPercentage > 0 && <ProgressBar.Cell value={warningPercentage} color="var(--warning-9)" />}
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
