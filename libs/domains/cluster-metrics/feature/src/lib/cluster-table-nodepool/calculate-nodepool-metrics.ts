import { type ClusterNodeDto, type NodePoolInfoDto } from 'qovery-ws-typescript-axios'
import { getNodepoolName } from '@qovery/domains/clusters/feature'
import { formatNumber, mibToGib, milliCoreToVCPU } from '@qovery/shared/util-js'
import { type NodeReadiness } from '../utils/node-readiness'

export interface NodePoolMetrics {
  cpuUsed: number
  cpuTotal: number | null
  cpuReserved: number
  cpuReservedRaw: number
  cpuUsedRaw: number
  cpuTotalRaw: number | null
  memoryUsed: number
  memoryTotal: number | null
  memoryReserved: number
  memoryReservedRaw: number
  memoryUsedRaw: number
  memoryTotalRaw: number | null
  nodesCount: number
  nodesWarningCount: number
  nodesReadyCount: number
  /** Every node whose Ready condition isn't True, being removed included */
  nodesNotReadyCount: number
  /** Ready nodes being removed: neither ready nor not ready */
  nodesBeingRemovedCount: number
  /** Nodes with a warning whose Ready condition is True, so a node down isn't counted twice */
  nodesReadyWithWarningCount: number
}

function countReadiness(
  nodes: ClusterNodeDto[],
  nodeWarnings: Record<string, unknown>,
  readiness: NodeReadiness | undefined
) {
  const states = readiness ? nodes.map((node) => readiness.stateOf(node)) : []
  return {
    nodesReadyCount: states.filter(({ state }) => state === 'READY').length,
    nodesNotReadyCount: states.filter(({ isReady }) => !isReady).length,
    nodesBeingRemovedCount: states.filter(({ state, isReady }) => state === 'REMOVING' && isReady).length,
    nodesReadyWithWarningCount: nodes.filter((node, index) => states[index]?.isReady && nodeWarnings?.[node.name])
      .length,
  }
}

export function calculateNodePoolMetrics(
  nodePool: NodePoolInfoDto,
  nodes: ClusterNodeDto[],
  nodeWarnings: Record<string, unknown>,
  readiness: NodeReadiness | undefined
): NodePoolMetrics {
  const nodePoolName = nodePool.name
  const nodePoolNodes = nodes.filter((node) => getNodepoolName(node) === nodePoolName)

  // If limits are set, use them, otherwise, set to null
  const hasCpuLimit = nodePool.cpu_milli_limit != null
  const hasMemoryLimit = nodePool.memory_mib_limit != null

  // vCPU
  const cpuTotal = hasCpuLimit ? formatNumber(milliCoreToVCPU(nodePool.cpu_milli_limit || 0), 0) : null
  const cpuReserved = formatNumber(milliCoreToVCPU(nodePool.cpu_milli || 0), 0)
  const cpuUsed = formatNumber(
    milliCoreToVCPU(nodePoolNodes.reduce((acc, node) => acc + (node.resources_allocated.request_cpu_milli || 0), 0)),
    0
  )

  // Memory
  const memoryTotal = hasMemoryLimit ? formatNumber(mibToGib(nodePool.memory_mib_limit || 0), 0) : null
  const memoryReserved = formatNumber(mibToGib(nodePool.memory_mib || 0), 0)
  const memoryUsed = formatNumber(
    mibToGib(nodePoolNodes.reduce((acc, node) => acc + (node.resources_allocated.request_memory_mib || 0), 0)),
    0
  )

  const nodesWarningCount = nodePoolNodes.filter((node) => node.name && nodeWarnings && nodeWarnings[node.name]).length

  // Calculate raw values for accurate percentage calculation
  const cpuReservedRaw = milliCoreToVCPU(nodePool.cpu_milli || 0)
  const cpuUsedRaw = milliCoreToVCPU(
    nodePoolNodes.reduce((acc, node) => acc + (node.resources_allocated.request_cpu_milli || 0), 0)
  )
  const cpuTotalRaw = hasCpuLimit ? milliCoreToVCPU(nodePool.cpu_milli_limit || 0) : null
  const memoryReservedRaw = mibToGib(nodePool.memory_mib || 0)
  const memoryUsedRaw = mibToGib(
    nodePoolNodes.reduce((acc, node) => acc + (node.resources_allocated.request_memory_mib || 0), 0)
  )
  const memoryTotalRaw = hasMemoryLimit ? mibToGib(nodePool.memory_mib_limit || 0) : null

  return {
    cpuUsed,
    cpuTotal,
    cpuReserved,
    cpuReservedRaw,
    cpuUsedRaw,
    cpuTotalRaw,
    memoryUsed,
    memoryTotal,
    memoryReserved,
    memoryReservedRaw,
    memoryUsedRaw,
    memoryTotalRaw,
    nodesCount: nodePoolNodes.length,
    nodesWarningCount,
    ...countReadiness(nodePoolNodes, nodeWarnings, readiness),
  }
}

export function calculateUntrackedNodesMetrics(
  untrackedNodes: ClusterNodeDto[],
  nodeWarnings: Record<string, unknown>,
  readiness: NodeReadiness | undefined
): NodePoolMetrics {
  // Calculate CPU capacity and usage from actual node resources
  const cpuCapacityRaw = untrackedNodes.reduce((acc, node) => acc + (node.resources_allocatable?.cpu_milli || 0), 0)
  const cpuUsedRaw = milliCoreToVCPU(
    untrackedNodes.reduce((acc, node) => acc + (node.resources_allocated?.request_cpu_milli || 0), 0)
  )
  const cpuReservedRaw = milliCoreToVCPU(cpuCapacityRaw)

  // Calculate Memory capacity and usage from actual node resources
  const memoryCapacityRaw = untrackedNodes.reduce((acc, node) => acc + (node.resources_allocatable?.memory_mib || 0), 0)
  const memoryUsedRaw = mibToGib(
    untrackedNodes.reduce((acc, node) => acc + (node.resources_allocated?.request_memory_mib || 0), 0)
  )
  const memoryReservedRaw = mibToGib(memoryCapacityRaw)

  const nodesWarningCount = untrackedNodes.filter((node) => node.name && nodeWarnings && nodeWarnings[node.name]).length

  return {
    cpuUsed: formatNumber(cpuUsedRaw, 0),
    cpuTotal: null,
    cpuReserved: formatNumber(cpuReservedRaw, 0),
    cpuReservedRaw,
    cpuUsedRaw,
    cpuTotalRaw: null,
    memoryUsed: formatNumber(memoryUsedRaw, 0),
    memoryTotal: null,
    memoryReserved: formatNumber(memoryReservedRaw, 0),
    memoryReservedRaw,
    memoryUsedRaw,
    memoryTotalRaw: null,
    nodesCount: untrackedNodes.length,
    nodesWarningCount,
    ...countReadiness(untrackedNodes, nodeWarnings, readiness),
  }
}
