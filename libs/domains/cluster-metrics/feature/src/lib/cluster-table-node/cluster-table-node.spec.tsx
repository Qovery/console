import { type NodePoolInfoDto } from 'qovery-ws-typescript-axios'
import { useClusterMetrics, useClusterRunningStatus } from '@qovery/domains/clusters/feature'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { type ClusterNodeSummary } from '../utils/node-readiness'
import { ClusterTableNode } from './cluster-table-node'

jest.mock('@qovery/domains/clusters/feature', () => ({
  ...jest.requireActual('@qovery/domains/clusters/feature'),
  useClusterMetrics: jest.fn(),
  useClusterRunningStatus: jest.fn(),
}))

type UserEvent = ReturnType<typeof renderWithProviders>['userEvent']

const minutesAgo = (minutes: number) => Date.now() - minutes * 60_000

function rowOf(name: string) {
  return screen.getByText(name).closest('div.divide-x') as HTMLElement
}

function isMarkedNotReady(name: string) {
  return rowOf(name).querySelector('.fa-circle-exclamation.text-warning') !== null
}

async function statusOf(userEvent: UserEvent, name: string) {
  const trigger = rowOf(name).querySelector('i')?.parentElement as HTMLElement
  await userEvent.hover(trigger)
  const tooltipId = await waitFor(() => {
    const id = trigger.getAttribute('aria-describedby')
    expect(id).toBeTruthy()
    return id as string
  })
  const status = document.getElementById(tooltipId)?.textContent
  await userEvent.unhover(trigger)
  await userEvent.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument())
  return status
}

function tableNode(name: string, node: Record<string, unknown> = {}) {
  return {
    name,
    labels: {},
    taints: [],
    metrics_usage: { cpu_milli_usage: 2000, memory_mib_working_set_usage: 4096 },
    resources_allocated: { request_cpu_milli: 2000, request_memory_mib: 4096 },
    resources_allocatable: { cpu_milli: 4000, memory_mib: 8192 },
    resources_capacity: { ephemeral_storage_mib: 20480 },
    instance_type: 't3_medium',
    created_at: minutesAgo(600),
    conditions: [{ type: 'Ready', status: 'True', last_transition_time: minutesAgo(600) }],
    ...node,
  }
}

function notReady(status: 'False' | 'Unknown', since: number) {
  return [{ type: 'Ready', status, last_transition_time: since }]
}

describe('ClusterTableNode', () => {
  const mockOrganizationId = 'org-123'
  const mockClusterId = 'cluster-456'
  const mockNodePool: NodePoolInfoDto = {
    name: 'default',
    cpu_milli: 4000,
    memory_mib: 8192,
    nodes_count: 1,
  }
  const mockRunningStatus = {
    computed_status: {
      node_warnings: {},
    },
  }
  const mockUseClusterRunningStatus = useClusterRunningStatus as jest.Mock

  beforeEach(() => {
    jest.clearAllMocks()
    mockUseClusterRunningStatus.mockReturnValue({
      data: mockRunningStatus,
    })
  })

  it('should render nodes with metrics correctly', () => {
    const mockMetrics = {
      nodes: [
        {
          name: 'node-1',
          labels: {
            'karpenter.sh/nodepool': 'default',
            'karpenter.sh/capacity-type': 'on-demand',
          },
          metrics_usage: {
            cpu_milli_usage: 2000,
            memory_mib_working_set_usage: 4096,
            disk_mib_usage: 10240,
          },
          resources_allocated: {
            request_cpu_milli: 2000,
            request_memory_mib: 4096,
          },
          resources_allocatable: {
            cpu_milli: 4000,
            memory_mib: 8192,
          },
          resources_capacity: {
            ephemeral_storage_mib: 20480,
          },
          instance_type: 't3_medium',
          created_at: '2024-01-01T00:00:00Z',
          conditions: [
            {
              type: 'Ready',
              status: 'True',
            },
          ],
        },
      ],
    }

    const mockUseClusterMetrics = useClusterMetrics as jest.Mock
    mockUseClusterMetrics.mockReturnValue({
      data: mockMetrics,
    })

    renderWithProviders(
      <ClusterTableNode organizationId={mockOrganizationId} clusterId={mockClusterId} nodePool={mockNodePool} />
    )

    expect(screen.getByText('node-1')).toBeInTheDocument()
    expect(screen.getByText('t3 medium')).toBeInTheDocument()

    const cpuUsage = screen.getAllByText('50%')[0]
    const memoryUsage = screen.getAllByText('50%')[1]
    expect(cpuUsage).toBeInTheDocument()
    expect(memoryUsage).toBeInTheDocument()
  })

  it('should show warning status when node has warnings', () => {
    const mockMetrics = {
      nodes: [
        {
          name: 'node-1',
          labels: {
            'karpenter.sh/nodepool': 'default',
          },
          metrics_usage: {
            cpu_milli_usage: 2000,
            memory_mib_working_set_usage: 4096,
            disk_mib_usage: 10240,
          },
          resources_allocated: {
            request_cpu_milli: 2000,
            request_memory_mib: 4096,
          },
          resources_allocatable: {
            cpu_milli: 4000,
            memory_mib: 8192,
          },
          resources_capacity: {
            ephemeral_storage_mib: 20480,
          },
          instance_type: 't3_medium',
          created_at: '2024-01-01T00:00:00Z',
          conditions: [
            {
              type: 'Ready',
              status: 'True',
            },
          ],
        },
      ],
    }

    mockUseClusterRunningStatus.mockReturnValue({
      data: {
        computed_status: {
          node_warnings: {
            'node-1': 'Node is not ready',
          },
        },
      },
    })

    const mockUseClusterMetrics = useClusterMetrics as jest.Mock
    mockUseClusterMetrics.mockReturnValue({
      data: mockMetrics,
    })

    renderWithProviders(
      <ClusterTableNode organizationId={mockOrganizationId} clusterId={mockClusterId} nodePool={mockNodePool} />
    )

    const nodeRow = screen.getByText('node-1').closest('div[class*="bg-surface-warning-subtle"]')
    expect(nodeRow).toBeInTheDocument()
  })

  it('should show disk pressure warning when node has disk pressure condition', () => {
    const mockMetrics = {
      nodes: [
        {
          name: 'node-1',
          labels: {
            'karpenter.sh/nodepool': 'default',
          },
          metrics_usage: {
            cpu_milli_usage: 2000,
            memory_mib_working_set_usage: 4096,
            disk_mib_usage: 10240,
          },
          resources_allocated: {
            request_cpu_milli: 2000,
            request_memory_mib: 4096,
          },
          resources_allocatable: {
            cpu_milli: 4000,
            memory_mib: 8192,
          },
          resources_capacity: {
            ephemeral_storage_mib: 20480,
          },
          instance_type: 't3_medium',
          created_at: '2024-01-01T00:00:00Z',
          conditions: [
            {
              type: 'DiskPressure',
              status: 'True',
            },
          ],
        },
      ],
    }

    const mockUseClusterMetrics = useClusterMetrics as jest.Mock
    mockUseClusterMetrics.mockReturnValue({
      data: mockMetrics,
    })

    renderWithProviders(
      <ClusterTableNode organizationId={mockOrganizationId} clusterId={mockClusterId} nodePool={mockNodePool} />
    )

    expect(screen.getByText('20 GB')).toBeInTheDocument()
  })

  it('should mark a node that has not reported any condition yet as starting, with no duration', async () => {
    const mockMetrics = {
      nodes: [
        {
          name: 'node-1',
          labels: {
            'karpenter.sh/nodepool': 'default',
          },
          metrics_usage: {
            cpu_milli_usage: 2000,
            memory_mib_working_set_usage: 4096,
            disk_mib_usage: 10240,
          },
          resources_allocated: {
            request_cpu_milli: 2000,
            request_memory_mib: 4096,
          },
          resources_allocatable: {
            cpu_milli: 4000,
            memory_mib: 8192,
          },
          resources_capacity: {
            ephemeral_storage_mib: 20480,
          },
          instance_type: 't3_medium',
          created_at: '2024-01-01T00:00:00Z',
          conditions: [],
        },
      ],
    }

    const mockUseClusterMetrics = useClusterMetrics as jest.Mock
    mockUseClusterMetrics.mockReturnValue({
      data: mockMetrics,
    })

    const { userEvent } = renderWithProviders(
      <ClusterTableNode organizationId={mockOrganizationId} clusterId={mockClusterId} nodePool={mockNodePool} />
    )

    expect(screen.getByText('node-1').closest('div[class*="bg-surface-warning-subtle"]')).toBeInTheDocument()
    expect(await statusOf(userEvent, 'node-1')).toBe('Starting')
  })

  it('should mark a node that reported Ready=False as not ready', () => {
    const mockMetrics = {
      nodes: [
        {
          name: 'node-1',
          labels: {
            'karpenter.sh/nodepool': 'default',
          },
          metrics_usage: {
            cpu_milli_usage: 2000,
            memory_mib_working_set_usage: 4096,
            disk_mib_usage: 10240,
          },
          resources_allocated: {
            request_cpu_milli: 2000,
            request_memory_mib: 4096,
          },
          resources_allocatable: {
            cpu_milli: 4000,
            memory_mib: 8192,
          },
          resources_capacity: {
            ephemeral_storage_mib: 20480,
          },
          instance_type: 't3_medium',
          created_at: '2024-01-01T00:00:00Z',
          conditions: [
            {
              type: 'Ready',
              status: 'False',
            },
          ],
        },
      ],
    }

    const mockUseClusterMetrics = useClusterMetrics as jest.Mock
    mockUseClusterMetrics.mockReturnValue({
      data: mockMetrics,
    })

    renderWithProviders(
      <ClusterTableNode organizationId={mockOrganizationId} clusterId={mockClusterId} nodePool={mockNodePool} />
    )

    expect(screen.getByText('node-1').closest('div[class*="bg-surface-warning-subtle"]')).toBeInTheDocument()
    expect(screen.getByText('node-1').closest('div[class*="bg-surface-brand-subtle"]')).not.toBeInTheDocument()
  })

  it('should read an unschedulable node that is not ready as in maintenance, never as removing', async () => {
    const mockMetrics = {
      nodes: [
        {
          name: 'node-1',
          labels: {
            'karpenter.sh/nodepool': 'default',
          },
          metrics_usage: {
            cpu_milli_usage: 2000,
            memory_mib_working_set_usage: 4096,
            disk_mib_usage: 10240,
          },
          resources_allocated: {
            request_cpu_milli: 2000,
            request_memory_mib: 4096,
          },
          resources_allocatable: {
            cpu_milli: 4000,
            memory_mib: 8192,
          },
          resources_capacity: {
            ephemeral_storage_mib: 20480,
          },
          instance_type: 't3_medium',
          created_at: '2024-01-01T00:00:00Z',
          unschedulable: true,
          conditions: [
            {
              type: 'Ready',
              status: 'False',
            },
          ],
        },
      ],
    }

    const mockUseClusterMetrics = useClusterMetrics as jest.Mock
    mockUseClusterMetrics.mockReturnValue({
      data: mockMetrics,
    })

    const { userEvent } = renderWithProviders(
      <ClusterTableNode organizationId={mockOrganizationId} clusterId={mockClusterId} nodePool={mockNodePool} />
    )

    expect(screen.getByText('node-1').closest('div[class*="bg-surface-warning-subtle"]')).toBeInTheDocument()
    expect(await statusOf(userEvent, 'node-1')).toBe('In maintenance')
  })

  describe('node readiness', () => {
    const renderTable = () =>
      renderWithProviders(<ClusterTableNode organizationId={mockOrganizationId} clusterId={mockClusterId} />)

    const mockNodes = (nodes: ReturnType<typeof tableNode>[], nodeSummary?: ClusterNodeSummary) => {
      ;(useClusterMetrics as jest.Mock).mockReturnValue({ data: { nodes } })
      mockUseClusterRunningStatus.mockReturnValue({
        data: { computed_status: { node_warnings: {}, node_summary: nodeSummary } },
      })
    }

    it('marks every node that is not ready with its state, from the node summary', async () => {
      const notReadyNames = ['node-1', 'node-2', 'node-3', 'node-4', 'node-5', 'node-6', 'node-7']
      const since = minutesAgo(12)
      mockNodes(
        [
          ...notReadyNames.map((name) => tableNode(name)),
          tableNode('node-starting'),
          tableNode('node-maintenance'),
          tableNode('node-removing'),
          tableNode('node-ready'),
        ],
        {
          ready: 1,
          total: 10,
          starting: 1,
          maintenance: 1,
          removing: 1,
          not_ready: [
            ...notReadyNames.map((name) => ({
              name,
              state: 'NOT_READY' as const,
              ready_status: 'UNKNOWN' as const,
              not_ready_since: since,
              node_pool_name: null,
            })),
            {
              name: 'node-starting',
              state: 'STARTING',
              ready_status: 'ABSENT',
              not_ready_since: null,
              node_pool_name: null,
            },
            {
              name: 'node-maintenance',
              state: 'MAINTENANCE',
              ready_status: 'UNKNOWN',
              not_ready_since: minutesAgo(4),
              node_pool_name: null,
            },
            {
              name: 'node-removing',
              state: 'REMOVING',
              ready_status: 'FALSE',
              not_ready_since: since,
              node_pool_name: null,
            },
          ],
        }
      )
      const { userEvent } = renderTable()

      ;[...notReadyNames, 'node-starting', 'node-maintenance', 'node-removing'].forEach((name) =>
        expect(isMarkedNotReady(name)).toBe(true)
      )
      expect(isMarkedNotReady('node-ready')).toBe(false)
      for (const name of notReadyNames) {
        expect(await statusOf(userEvent, name)).toBe('Not ready for 12 minutes')
      }
      expect(await statusOf(userEvent, 'node-starting')).toBe('Starting')
      expect(await statusOf(userEvent, 'node-maintenance')).toBe('In maintenance, not ready for 4 minutes')
      expect(await statusOf(userEvent, 'node-removing')).toBe('Removing, not ready for 12 minutes')
      expect(await statusOf(userEvent, 'node-ready')).toBe('Ready')
    })

    it('reads a cordoned node that is ready as ready, never as removing', async () => {
      mockNodes([tableNode('node-1', { unschedulable: true })])
      const { userEvent } = renderTable()

      expect(isMarkedNotReady('node-1')).toBe(false)
      expect(rowOf('node-1').querySelector('.fa-circle-check')).toBeInTheDocument()
      expect(await statusOf(userEvent, 'node-1')).toBe('Ready')
    })

    it('reads a node with the ToBeDeletedByClusterAutoscaler taint as removing without a node summary', async () => {
      mockNodes([
        tableNode('node-ready-removed', {
          taints: [{ key: 'ToBeDeletedByClusterAutoscaler', value: '', effect: 'NoSchedule' }],
        }),
        tableNode('node-down-removed', {
          taints: [{ key: 'ToBeDeletedByClusterAutoscaler', value: '', effect: 'NoSchedule' }],
          conditions: notReady('False', minutesAgo(12)),
        }),
      ])
      const { userEvent } = renderTable()

      expect(isMarkedNotReady('node-ready-removed')).toBe(false)
      expect(rowOf('node-ready-removed').querySelector('.fa-circle-minus')).toBeInTheDocument()
      expect(await statusOf(userEvent, 'node-ready-removed')).toBe('Removing')
      expect(isMarkedNotReady('node-down-removed')).toBe(true)
      expect(await statusOf(userEvent, 'node-down-removed')).toBe('Removing, not ready for 12 minutes')
    })

    it('gives the duration of a node not ready from its raw conditions without a node summary', async () => {
      mockNodes([tableNode('node-1', { conditions: notReady('Unknown', minutesAgo(40)) })])
      const { userEvent } = renderTable()

      expect(isMarkedNotReady('node-1')).toBe(true)
      expect(await statusOf(userEvent, 'node-1')).toBe('Not ready for 40 minutes')
    })

    it('marks a node down in the metrics as not ready when the node summary does not list it yet', async () => {
      mockNodes([tableNode('node-1'), tableNode('node-down', { conditions: notReady('False', minutesAgo(3)) })], {
        ready: 2,
        total: 2,
        starting: 0,
        maintenance: 0,
        removing: 0,
        not_ready: [],
      })
      const { userEvent } = renderTable()

      expect(isMarkedNotReady('node-1')).toBe(false)
      expect(isMarkedNotReady('node-down')).toBe(true)
      expect(await statusOf(userEvent, 'node-down')).toBe('Not ready for 3 minutes')
    })

    it.each([undefined, ''])('shows a node with instance type %p with no empty badge', (instanceType) => {
      mockNodes([tableNode('node-1', { instance_type: instanceType })])
      renderTable()

      const badges = [...rowOf('node-1').querySelectorAll('.inline-flex.rounded-full.border')]
      expect(badges.filter((badge) => !badge.textContent?.trim())).toHaveLength(0)
      expect(screen.queryByText('t3 medium')).not.toBeInTheDocument()
    })
  })
})
