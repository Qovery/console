import type { ClusterNodeDto, NodePoolInfoDto } from 'qovery-ws-typescript-axios'
import { getNodeReadiness } from '../utils/node-readiness'
import { calculateNodePoolMetrics, calculateUntrackedNodesMetrics } from './calculate-nodepool-metrics'

const readinessOf = (nodes: ClusterNodeDto[]) => getNodeReadiness({ nodes })

describe('calculateNodePoolMetrics', () => {
  const mockNodes: ClusterNodeDto[] = [
    {
      name: 'node-1',
      labels: {
        'karpenter.sh/nodepool': 'default',
      },
      metrics_usage: {
        cpu_milli_usage: 1000,
        memory_mib_working_set_usage: 512,
      },
      resources_allocated: {
        request_cpu_milli: 1000,
        request_memory_mib: 512,
        limit_cpu_milli: 2000,
        limit_memory_mib: 1024,
      },
      resources_capacity: {
        cpu_milli: 2000,
        memory_mib: 1024,
        ephemeral_storage_mib: 20480,
        pods: 110,
      },
      resources_allocatable: {
        cpu_milli: 2000,
        memory_mib: 1024,
        ephemeral_storage_mib: 20480,
        pods: 110,
      },
      conditions: [
        {
          type: 'Ready',
          status: 'True',
          last_heartbeat_time: 1704067200000,
          last_transition_time: 1704067200000,
          message: '',
          reason: '',
        },
      ],
      addresses: [],
      annotations: {},
      architecture: 'amd64',
      created_at: 1704067200000,
      kubelet_version: 'v1.24.0',
      operating_system: 'linux',
      kernel_version: '5.15.0',
      os_image: 'Ubuntu 22.04 LTS',
      pods: [],
      taints: [],
      unschedulable: false,
    },
    {
      name: 'node-2',
      labels: {
        'karpenter.sh/nodepool': 'default',
      },
      metrics_usage: {
        cpu_milli_usage: 500,
        memory_mib_working_set_usage: 256,
      },
      resources_allocated: {
        request_cpu_milli: 500,
        request_memory_mib: 256,
        limit_cpu_milli: 1000,
        limit_memory_mib: 512,
      },
      resources_capacity: {
        cpu_milli: 1000,
        memory_mib: 512,
        ephemeral_storage_mib: 10240,
        pods: 110,
      },
      resources_allocatable: {
        cpu_milli: 1000,
        memory_mib: 512,
        ephemeral_storage_mib: 10240,
        pods: 110,
      },
      conditions: [
        {
          type: 'Ready',
          status: 'True',
          last_heartbeat_time: 1704067200000,
          last_transition_time: 1704067200000,
          message: '',
          reason: '',
        },
      ],
      addresses: [],
      annotations: {},
      architecture: 'amd64',
      created_at: 1704067200000,
      kubelet_version: 'v1.24.0',
      operating_system: 'linux',
      kernel_version: '5.15.0',
      os_image: 'Ubuntu 22.04 LTS',
      pods: [],
      taints: [],
      unschedulable: false,
    },
    {
      name: 'node-3',
      labels: {
        'karpenter.sh/nodepool': 'stable',
      },
      metrics_usage: {
        cpu_milli_usage: 2000,
        memory_mib_working_set_usage: 1024,
      },
      resources_allocated: {
        request_cpu_milli: 2000,
        request_memory_mib: 1024,
        limit_cpu_milli: 4000,
        limit_memory_mib: 2048,
      },
      resources_capacity: {
        cpu_milli: 4000,
        memory_mib: 2048,
        ephemeral_storage_mib: 40960,
        pods: 110,
      },
      resources_allocatable: {
        cpu_milli: 4000,
        memory_mib: 2048,
        ephemeral_storage_mib: 40960,
        pods: 110,
      },
      conditions: [
        {
          type: 'Ready',
          status: 'False',
          last_heartbeat_time: 1704067200000,
          last_transition_time: 1704067200000,
          message: '',
          reason: '',
        },
      ],
      addresses: [],
      annotations: {},
      architecture: 'amd64',
      created_at: 1704067200000,
      kubelet_version: 'v1.24.0',
      operating_system: 'linux',
      kernel_version: '5.15.0',
      os_image: 'Ubuntu 22.04 LTS',
      pods: [],
      taints: [],
      unschedulable: false,
    },
  ]

  const mockNodeWarnings = {
    'node-1': { message: 'Warning message' },
  }

  const mockNodePool: NodePoolInfoDto = {
    name: 'default',
    cpu_milli: 2000,
    cpu_milli_limit: 3000,
    memory_mib: 1024,
    memory_mib_limit: 2048,
    nodes_count: 2,
  }

  const mockNonExistentNodePool: NodePoolInfoDto = {
    name: 'non-existent',
    cpu_milli: 0,
    cpu_milli_limit: 0,
    memory_mib: 0,
    memory_mib_limit: 0,
    nodes_count: 0,
  }

  const mockStableNodePool: NodePoolInfoDto = {
    name: 'stable',
    cpu_milli: 2000,
    cpu_milli_limit: 4000,
    memory_mib: 1024,
    memory_mib_limit: 2048,
    nodes_count: 1,
  }

  it('should calculate metrics for a specific node pool', () => {
    const result = calculateNodePoolMetrics(mockNodePool, mockNodes, mockNodeWarnings, readinessOf(mockNodes))

    expect(result).toEqual({
      cpuUsed: 2,
      cpuTotal: 3,
      cpuReserved: 2,
      cpuReservedRaw: 2,
      cpuUsedRaw: 1.5,
      cpuTotalRaw: 3,
      memoryUsed: 1,
      memoryTotal: 2,
      memoryReserved: 1,
      memoryReservedRaw: 1,
      memoryUsedRaw: 0.75,
      memoryTotalRaw: 2,
      nodesCount: 2,
      nodesWarningCount: 1,
      nodesReadyCount: 2,
      nodesNotReadyCount: 0,
      nodesBeingRemovedCount: 0,
      nodesReadyWithWarningCount: 1,
    })
  })

  it('should handle empty node pool', () => {
    const result = calculateNodePoolMetrics(mockNonExistentNodePool, mockNodes, {}, readinessOf(mockNodes))

    expect(result).toEqual({
      cpuUsed: 0,
      cpuTotal: 0,
      cpuReserved: 0,
      cpuReservedRaw: 0,
      cpuUsedRaw: 0,
      cpuTotalRaw: 0,
      memoryUsed: 0,
      memoryTotal: 0,
      memoryReserved: 0,
      memoryReservedRaw: 0,
      memoryUsedRaw: 0,
      memoryTotalRaw: 0,
      nodesCount: 0,
      nodesWarningCount: 0,
      nodesReadyCount: 0,
      nodesNotReadyCount: 0,
      nodesBeingRemovedCount: 0,
      nodesReadyWithWarningCount: 0,
    })
  })

  it('should handle nodes with missing resource information, counting a node with no Ready condition as not ready', () => {
    const nodesWithMissingInfo: ClusterNodeDto[] = [
      {
        name: 'node-4',
        labels: {
          'karpenter.sh/nodepool': 'default',
        },
        metrics_usage: {},
        resources_allocated: {
          request_cpu_milli: 0,
          request_memory_mib: 0,
          limit_cpu_milli: 0,
          limit_memory_mib: 0,
        },
        resources_capacity: {
          cpu_milli: 0,
          memory_mib: 0,
          ephemeral_storage_mib: 0,
          pods: 0,
        },
        resources_allocatable: {
          cpu_milli: 0,
          memory_mib: 0,
          ephemeral_storage_mib: 0,
          pods: 0,
        },
        conditions: [],
        addresses: [],
        annotations: {},
        architecture: 'amd64',
        created_at: 1704067200000,
        kubelet_version: 'v1.24.0',
        operating_system: 'linux',
        kernel_version: '5.15.0',
        os_image: 'Ubuntu 22.04 LTS',
        pods: [],
        taints: [],
        unschedulable: false,
      },
    ]

    const result = calculateNodePoolMetrics(mockNodePool, nodesWithMissingInfo, {}, readinessOf(nodesWithMissingInfo))

    expect(result).toEqual({
      cpuUsed: 0,
      cpuTotal: 3,
      cpuReserved: 2,
      cpuReservedRaw: 2,
      cpuUsedRaw: 0,
      cpuTotalRaw: 3,
      memoryUsed: 0,
      memoryTotal: 2,
      memoryReserved: 1,
      memoryReservedRaw: 1,
      memoryUsedRaw: 0,
      memoryTotalRaw: 2,
      nodesCount: 1,
      nodesWarningCount: 0,
      nodesReadyCount: 0,
      nodesNotReadyCount: 1,
      nodesBeingRemovedCount: 0,
      nodesReadyWithWarningCount: 0,
    })
  })

  it('should count the nodes that are not ready', () => {
    const result = calculateNodePoolMetrics(mockStableNodePool, mockNodes, {}, readinessOf(mockNodes))

    expect(result).toEqual({
      cpuUsed: 2,
      cpuTotal: 4,
      cpuReserved: 2,
      cpuReservedRaw: 2,
      cpuUsedRaw: 2,
      cpuTotalRaw: 4,
      memoryUsed: 1,
      memoryTotal: 2,
      memoryReserved: 1,
      memoryReservedRaw: 1,
      memoryUsedRaw: 1,
      memoryTotalRaw: 2,
      nodesCount: 1,
      nodesWarningCount: 0,
      nodesReadyCount: 0,
      nodesNotReadyCount: 1,
      nodesBeingRemovedCount: 0,
      nodesReadyWithWarningCount: 0,
    })
  })

  it('should handle null cpu_milli_limit', () => {
    const mockNodePoolWithNullLimit: NodePoolInfoDto = {
      name: 'default',
      cpu_milli: 2000,
      cpu_milli_limit: null,
      memory_mib: 1024,
      memory_mib_limit: 2048,
      nodes_count: 2,
    }

    const result = calculateNodePoolMetrics(
      mockNodePoolWithNullLimit,
      mockNodes,
      mockNodeWarnings,
      readinessOf(mockNodes)
    )

    expect(result).toEqual({
      cpuUsed: 2,
      cpuTotal: null,
      cpuReserved: 2,
      cpuReservedRaw: 2,
      cpuUsedRaw: 1.5,
      cpuTotalRaw: null,
      memoryUsed: 1,
      memoryTotal: 2,
      memoryReserved: 1,
      memoryReservedRaw: 1,
      memoryUsedRaw: 0.75,
      memoryTotalRaw: 2,
      nodesCount: 2,
      nodesWarningCount: 1,
      nodesReadyCount: 2,
      nodesNotReadyCount: 0,
      nodesBeingRemovedCount: 0,
      nodesReadyWithWarningCount: 1,
    })
  })

  it('should count a ready node being removed apart, neither ready nor not ready', () => {
    const [readyNode] = mockNodes
    const removedNode = {
      ...readyNode,
      name: 'node-removed',
      taints: [{ key: 'karpenter.sh/disrupted', value: '', effect: 'NoSchedule' }],
    }
    const nodes = [readyNode, removedNode]

    const result = calculateNodePoolMetrics(mockNodePool, nodes, {}, readinessOf(nodes))

    expect(result).toMatchObject({
      nodesCount: 2,
      nodesReadyCount: 1,
      nodesNotReadyCount: 0,
      nodesBeingRemovedCount: 1,
    })
  })
})

describe('calculateUntrackedNodesMetrics', () => {
  const mockUntrackedNodes: ClusterNodeDto[] = [
    {
      name: 'untracked-node-1',
      labels: {},
      metrics_usage: {
        cpu_milli_usage: 1000,
        memory_mib_working_set_usage: 512,
      },
      resources_allocated: {
        request_cpu_milli: 1000,
        request_memory_mib: 512,
        limit_cpu_milli: 2000,
        limit_memory_mib: 1024,
      },
      resources_capacity: {
        cpu_milli: 2000,
        memory_mib: 1024,
        ephemeral_storage_mib: 20480,
        pods: 110,
      },
      resources_allocatable: {
        cpu_milli: 2000,
        memory_mib: 1024,
        ephemeral_storage_mib: 20480,
        pods: 110,
      },
      conditions: [
        {
          type: 'Ready',
          status: 'True',
          last_heartbeat_time: 1704067200000,
          last_transition_time: 1704067200000,
          message: '',
          reason: '',
        },
      ],
      addresses: [],
      annotations: {},
      architecture: 'amd64',
      created_at: 1704067200000,
      kubelet_version: 'v1.24.0',
      operating_system: 'linux',
      kernel_version: '5.15.0',
      os_image: 'Ubuntu 22.04 LTS',
      pods: [],
      taints: [],
      unschedulable: false,
    },
    {
      name: 'untracked-node-2',
      labels: {},
      metrics_usage: {
        cpu_milli_usage: 1500,
        memory_mib_working_set_usage: 768,
      },
      resources_allocated: {
        request_cpu_milli: 1500,
        request_memory_mib: 768,
        limit_cpu_milli: 3000,
        limit_memory_mib: 1536,
      },
      resources_capacity: {
        cpu_milli: 3000,
        memory_mib: 1536,
        ephemeral_storage_mib: 30720,
        pods: 110,
      },
      resources_allocatable: {
        cpu_milli: 3000,
        memory_mib: 1536,
        ephemeral_storage_mib: 30720,
        pods: 110,
      },
      conditions: [
        {
          type: 'Ready',
          status: 'True',
          last_heartbeat_time: 1704067200000,
          last_transition_time: 1704067200000,
          message: '',
          reason: '',
        },
      ],
      addresses: [],
      annotations: {},
      architecture: 'arm64',
      created_at: 1704067200000,
      kubelet_version: 'v1.24.0',
      operating_system: 'linux',
      kernel_version: '5.15.0',
      os_image: 'Ubuntu 22.04 LTS',
      pods: [],
      taints: [],
      unschedulable: false,
    },
  ]

  const mockNodeWarnings = {
    'untracked-node-1': { message: 'Warning message' },
  }

  it('should calculate metrics for untracked nodes', () => {
    const result = calculateUntrackedNodesMetrics(mockUntrackedNodes, {}, readinessOf(mockUntrackedNodes))

    expect(result).toEqual({
      cpuUsed: 3,
      cpuTotal: null,
      cpuReserved: 5,
      cpuReservedRaw: 5,
      cpuUsedRaw: 2.5,
      cpuTotalRaw: null,
      memoryUsed: 1,
      memoryTotal: null,
      memoryReserved: 3,
      memoryReservedRaw: 2.5,
      memoryUsedRaw: 1.25,
      memoryTotalRaw: null,
      nodesCount: 2,
      nodesWarningCount: 0,
      nodesReadyCount: 2,
      nodesNotReadyCount: 0,
      nodesBeingRemovedCount: 0,
      nodesReadyWithWarningCount: 0,
    })
  })

  it('should handle empty untracked nodes', () => {
    const result = calculateUntrackedNodesMetrics([], {}, readinessOf([]))

    expect(result).toEqual({
      cpuUsed: 0,
      cpuTotal: null,
      cpuReserved: 0,
      cpuReservedRaw: 0,
      cpuUsedRaw: 0,
      cpuTotalRaw: null,
      memoryUsed: 0,
      memoryTotal: null,
      memoryReserved: 0,
      memoryReservedRaw: 0,
      memoryUsedRaw: 0,
      memoryTotalRaw: null,
      nodesCount: 0,
      nodesWarningCount: 0,
      nodesReadyCount: 0,
      nodesNotReadyCount: 0,
      nodesBeingRemovedCount: 0,
      nodesReadyWithWarningCount: 0,
    })
  })

  it('should count warning nodes correctly', () => {
    const result = calculateUntrackedNodesMetrics(mockUntrackedNodes, mockNodeWarnings, readinessOf(mockUntrackedNodes))

    expect(result.nodesWarningCount).toEqual(1)
    expect(result.nodesCount).toEqual(2)
  })

  it('should count the nodes that are not ready', () => {
    const deployingNodes: ClusterNodeDto[] = [
      {
        ...mockUntrackedNodes[0],
        conditions: [
          {
            type: 'Ready',
            status: 'False',
            last_heartbeat_time: 1704067200000,
            last_transition_time: 1704067200000,
            message: '',
            reason: '',
          },
        ],
      },
    ]

    const result = calculateUntrackedNodesMetrics(deployingNodes, {}, readinessOf(deployingNodes))

    expect(result.nodesNotReadyCount).toEqual(1)
    expect(result.nodesCount).toEqual(1)
  })

  it('should count a ready node being removed apart, neither ready nor not ready', () => {
    const [readyNode] = mockUntrackedNodes
    const removedNode = {
      ...readyNode,
      name: 'untracked-node-removed',
      taints: [{ key: 'karpenter.sh/disrupted', value: '', effect: 'NoSchedule' }],
    }
    const nodes = [readyNode, removedNode]

    const result = calculateUntrackedNodesMetrics(nodes, {}, readinessOf(nodes))

    expect(result).toMatchObject({
      nodesCount: 2,
      nodesReadyCount: 1,
      nodesNotReadyCount: 0,
      nodesBeingRemovedCount: 1,
    })
  })

  it('should always return null for total limits', () => {
    const result = calculateUntrackedNodesMetrics(mockUntrackedNodes, {}, readinessOf(mockUntrackedNodes))

    expect(result.cpuTotal).toBeNull()
    expect(result.cpuTotalRaw).toBeNull()
    expect(result.memoryTotal).toBeNull()
    expect(result.memoryTotalRaw).toBeNull()
  })

  it('should handle nodes with missing resource information, counting a node with no Ready condition as not ready', () => {
    const nodesWithMissingInfo: ClusterNodeDto[] = [
      {
        name: 'untracked-node-3',
        labels: {},
        metrics_usage: {},
        resources_allocated: {
          request_cpu_milli: 0,
          request_memory_mib: 0,
          limit_cpu_milli: 0,
          limit_memory_mib: 0,
        },
        resources_capacity: {
          cpu_milli: 0,
          memory_mib: 0,
          ephemeral_storage_mib: 0,
          pods: 0,
        },
        resources_allocatable: {
          cpu_milli: 0,
          memory_mib: 0,
          ephemeral_storage_mib: 0,
          pods: 0,
        },
        conditions: [],
        addresses: [],
        annotations: {},
        architecture: 'amd64',
        created_at: 1704067200000,
        kubelet_version: 'v1.24.0',
        operating_system: 'linux',
        kernel_version: '5.15.0',
        os_image: 'Ubuntu 22.04 LTS',
        pods: [],
        taints: [],
        unschedulable: false,
      },
    ]

    const result = calculateUntrackedNodesMetrics(nodesWithMissingInfo, {}, readinessOf(nodesWithMissingInfo))

    expect(result).toEqual({
      cpuUsed: 0,
      cpuTotal: null,
      cpuReserved: 0,
      cpuReservedRaw: 0,
      cpuUsedRaw: 0,
      cpuTotalRaw: null,
      memoryUsed: 0,
      memoryTotal: null,
      memoryReserved: 0,
      memoryReservedRaw: 0,
      memoryUsedRaw: 0,
      memoryTotalRaw: null,
      nodesCount: 1,
      nodesWarningCount: 0,
      nodesReadyCount: 0,
      nodesNotReadyCount: 1,
      nodesBeingRemovedCount: 0,
      nodesReadyWithWarningCount: 0,
    })
  })
})
