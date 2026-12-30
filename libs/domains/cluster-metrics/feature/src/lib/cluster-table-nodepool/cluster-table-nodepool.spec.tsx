import { Provider as TooltipProvider } from '@radix-ui/react-tooltip'
import { useCluster, useClusterMetrics, useClusterRunningStatus } from '@qovery/domains/clusters/feature'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { ClusterTableNodepool } from './cluster-table-nodepool'

jest.mock('@qovery/domains/clusters/feature', () => ({
  ...jest.requireActual('@qovery/domains/clusters/feature'),
  useCluster: jest.fn(),
  useClusterMetrics: jest.fn(),
  useClusterRunningStatus: jest.fn(),
}))

describe('ClusterTableNodepool', () => {
  const mockMetrics = {
    node_pools: [
      {
        name: 'default',
        cpu_milli: 4000,
        cpu_milli_limit: 8000,
        memory_mib: 8192,
        memory_mib_limit: 16384,
        nodes_count: 2,
      },
    ],
    nodes: [
      {
        name: 'node-1',
        labels: {
          'karpenter.sh/nodepool': 'default',
        },
        metrics_usage: {
          cpu_milli_usage: 2000,
          memory_mib_working_set_usage: 4096,
        },
        resources_allocated: {
          request_cpu_milli: 2000,
          request_memory_mib: 4096,
          limit_cpu_milli: 4000,
          limit_memory_mib: 8192,
        },
        resources_capacity: {
          cpu_milli: 4000,
          memory_mib: 8192,
          ephemeral_storage_mib: 20480,
          pods: 110,
        },
        resources_allocatable: {
          cpu_milli: 4000,
          memory_mib: 8192,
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
          cpu_milli_usage: 2000,
          memory_mib_working_set_usage: 4096,
        },
        resources_allocated: {
          request_cpu_milli: 2000,
          request_memory_mib: 4096,
          limit_cpu_milli: 4000,
          limit_memory_mib: 8192,
        },
        resources_capacity: {
          cpu_milli: 4000,
          memory_mib: 8192,
          ephemeral_storage_mib: 20480,
          pods: 110,
        },
        resources_allocatable: {
          cpu_milli: 4000,
          memory_mib: 8192,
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
    ],
  }

  const mockRunningStatus = {
    computed_status: {
      node_warnings: {},
    },
  }

  beforeEach(() => {
    jest.clearAllMocks()
    ;(useClusterMetrics as jest.Mock).mockReturnValue({
      data: mockMetrics,
    })
    ;(useClusterRunningStatus as jest.Mock).mockReturnValue({
      data: mockRunningStatus,
    })
    ;(useCluster as jest.Mock).mockReturnValue({
      data: {
        cloud_provider: 'AWS',
      },
    })
  })

  it('should render node pool with metrics correctly', () => {
    renderWithProviders(<ClusterTableNodepool organizationId="org-123" clusterId="cluster-456" />)

    expect(screen.getByText('Default nodepool')).toBeInTheDocument()

    expect(screen.getByText(/vCPU/)).toBeInTheDocument()
    expect(screen.getByText(/GB/)).toBeInTheDocument()
    expect(screen.getByText('nodes')).toBeInTheDocument()
  })

  describe('nodepool link', () => {
    const karpenterCluster = {
      cloud_provider: 'AWS',
      features: [{ id: 'KARPENTER', value_object: { type: 'KARPENTER', value: { qovery_node_pools: {} } } }],
    }
    const [defaultPool] = mockMetrics.node_pools
    const [node] = mockMetrics.nodes
    const defaultNode = { ...node, name: 'node-default' }
    const stableNode = { ...node, name: 'node-stable', labels: { 'karpenter.sh/nodepool': 'stable' } }
    const systemNode = { ...node, name: 'node-system', labels: {} }

    const mockMetricsMessage = (pools: string[], nodes: unknown[]) =>
      (useClusterMetrics as jest.Mock).mockReturnValue({
        data: { node_pools: pools.map((name) => ({ ...defaultPool, name })), nodes },
      })
    const table = (nodepool?: string, clusterId = 'cluster-456') => (
      <ClusterTableNodepool organizationId="org-123" clusterId={clusterId} nodepool={nodepool} />
    )
    // Unlike the default wrapper of `renderWithProviders`, this one keeps the table mounted across renders
    const renderTable = (nodepool?: string) => renderWithProviders(table(nodepool), { wrapper: TooltipProvider })
    const row = (name: RegExp) => screen.getByRole('button', { name })

    const scrollIntoView = jest.fn()
    const elementScrollIntoView = Element.prototype.scrollIntoView

    beforeEach(() => {
      Element.prototype.scrollIntoView = scrollIntoView
      ;(useCluster as jest.Mock).mockReturnValue({ data: karpenterCluster })
      mockMetricsMessage(['default', 'stable'], [defaultNode, stableNode, systemNode])
    })

    afterEach(() => {
      Element.prototype.scrollIntoView = elementScrollIntoView
    })

    it('opens the linked nodepool only and scrolls to it once', () => {
      renderTable('stable')

      expect(row(/Stable nodepool/)).toHaveAttribute('aria-expanded', 'true')
      expect(row(/Default nodepool/)).toHaveAttribute('aria-expanded', 'false')
      expect(screen.getByText('node-stable')).toBeInTheDocument()
      expect(scrollIntoView).toHaveBeenCalledTimes(1)
      expect(scrollIntoView.mock.contexts[0]).toContainElement(row(/Stable nodepool/))
      expect(scrollIntoView.mock.contexts[0]).not.toContainElement(row(/Default nodepool/))
    })

    it('opens the linked nodepool once a later metrics message brings its row', () => {
      mockMetricsMessage(['default'], [defaultNode])
      const { rerender } = renderTable('stable')
      expect(scrollIntoView).not.toHaveBeenCalled()

      mockMetricsMessage(['default', 'stable'], [defaultNode, stableNode])
      rerender(table('stable'))

      expect(row(/Stable nodepool/)).toHaveAttribute('aria-expanded', 'true')
      expect(scrollIntoView).toHaveBeenCalledTimes(1)
    })

    it('opens a linked nodepool scaled to zero', () => {
      mockMetricsMessage(['default', 'stable'], [defaultNode])
      renderTable('stable')

      expect(row(/Stable nodepool/)).toHaveAttribute('aria-expanded', 'true')
      expect(scrollIntoView).toHaveBeenCalledTimes(1)
    })

    it('leaves the rows to the user afterwards, whatever metrics come next', async () => {
      const { userEvent, rerender } = renderTable('stable')

      await userEvent.click(row(/Stable nodepool/))
      await userEvent.click(row(/Default nodepool/))
      mockMetricsMessage(['default', 'stable'], [defaultNode, stableNode])
      rerender(table('stable'))

      expect(row(/Stable nodepool/)).toHaveAttribute('aria-expanded', 'false')
      expect(row(/Default nodepool/)).toHaveAttribute('aria-expanded', 'true')
      expect(scrollIntoView).toHaveBeenCalledTimes(1)
    })

    it('follows a second link and keeps the first row open', () => {
      const { rerender } = renderTable('stable')

      rerender(table('default'))

      expect(row(/Stable nodepool/)).toHaveAttribute('aria-expanded', 'true')
      expect(row(/Default nodepool/)).toHaveAttribute('aria-expanded', 'true')
      expect(scrollIntoView).toHaveBeenCalledTimes(2)
    })

    it('follows the link again on another cluster, without the open rows of the first', async () => {
      const { userEvent, rerender } = renderTable('stable')
      await userEvent.click(row(/Default nodepool/))

      rerender(table('stable', 'cluster-789'))

      expect(row(/Stable nodepool/)).toHaveAttribute('aria-expanded', 'true')
      expect(row(/Default nodepool/)).toHaveAttribute('aria-expanded', 'false')
      expect(scrollIntoView).toHaveBeenCalledTimes(2)
      expect(scrollIntoView.mock.contexts[1]).toContainElement(row(/Stable nodepool/))
    })

    it('opens no row on another cluster without a link', async () => {
      const { userEvent, rerender } = renderTable('stable')
      await userEvent.click(row(/Default nodepool/))

      rerender(table(undefined, 'cluster-789'))

      expect(screen.queryByRole('button', { expanded: true })).not.toBeInTheDocument()
      expect(scrollIntoView).toHaveBeenCalledTimes(1)
    })

    it.each([undefined, 'unknown', 'untracked-nodes'])('opens nothing for the nodepool %s', (nodepool) => {
      renderTable(nodepool)

      expect(screen.getAllByRole('button', { expanded: false })).toHaveLength(3)
      expect(screen.queryByRole('button', { expanded: true })).not.toBeInTheDocument()
      expect(scrollIntoView).not.toHaveBeenCalled()
    })

    it('ignores the link on a cluster without Karpenter', () => {
      ;(useCluster as jest.Mock).mockReturnValue({ data: { cloud_provider: 'AWS', features: [] } })
      renderTable('stable')

      expect(row(/Stable nodepool/)).toHaveAttribute('aria-expanded', 'false')
      expect(scrollIntoView).not.toHaveBeenCalled()
    })

    it('ignores the link when no node belongs to a nodepool', () => {
      mockMetricsMessage(['default', 'stable'], [systemNode])
      renderTable('stable')

      expect(row(/Stable nodepool/)).toHaveAttribute('aria-expanded', 'false')
      expect(scrollIntoView).not.toHaveBeenCalled()
    })
  })

  describe('node readiness', () => {
    const karpenterCluster = {
      cloud_provider: 'AWS',
      features: [{ id: 'KARPENTER', value_object: { type: 'KARPENTER', value: { qovery_node_pools: {} } } }],
    }
    const [defaultPool] = mockMetrics.node_pools
    const [node] = mockMetrics.nodes
    const since = Date.now() - 40 * 60_000
    const nodeIn = (name: string, nodepool: string | undefined, conditions: unknown[] = node.conditions) => ({
      ...node,
      name,
      labels: nodepool ? { 'karpenter.sh/nodepool': nodepool } : {},
      conditions,
    })
    const nodes = [
      nodeIn('node-a', 'default'),
      nodeIn('node-b', 'default', [{ type: 'Ready', status: 'Unknown', last_transition_time: since }]),
      nodeIn('node-c', 'default', []),
      nodeIn('node-d', 'stable'),
      nodeIn('node-e', undefined, [{ type: 'Ready', status: 'False', last_transition_time: since }]),
    ]
    const row = (name: RegExp) => screen.getByRole('button', { name })
    const isMarkedNotReady = (name: string) =>
      screen.getByText(name).closest('div.divide-x')?.querySelector('.fa-circle-exclamation.text-warning') != null

    beforeEach(() => {
      ;(useCluster as jest.Mock).mockReturnValue({ data: karpenterCluster })
      ;(useClusterMetrics as jest.Mock).mockReturnValue({
        data: { node_pools: ['default', 'stable'].map((name) => ({ ...defaultPool, name })), nodes },
      })
    })

    it('shows how many nodes of each pool are not ready, and marks them inside', async () => {
      const { userEvent } = renderWithProviders(
        <ClusterTableNodepool organizationId="org-123" clusterId="cluster-456" />
      )

      expect(row(/Default nodepool/)).toHaveTextContent('3 nodes2 not ready')
      expect(row(/Stable nodepool/)).not.toHaveTextContent('not ready')
      expect(row(/Karpenter node group/)).toHaveTextContent('1 node1 not ready')

      await userEvent.click(row(/Default nodepool/))
      await userEvent.click(row(/Karpenter node group/))

      expect(isMarkedNotReady('node-a')).toBe(false)
      expect(isMarkedNotReady('node-b')).toBe(true)
      expect(isMarkedNotReady('node-c')).toBe(true)
      expect(isMarkedNotReady('node-e')).toBe(true)
    })

    it('counts a ready node being removed apart from the ready ones, outside the bar', async () => {
      ;(useClusterMetrics as jest.Mock).mockReturnValue({
        data: {
          node_pools: [{ ...defaultPool, name: 'default' }],
          nodes: [
            nodeIn('node-a', 'default'),
            {
              ...nodeIn('node-removed', 'default'),
              taints: [{ key: 'karpenter.sh/disrupted', value: '', effect: 'NoSchedule' }],
            },
          ],
        },
      })
      const { userEvent } = renderWithProviders(
        <ClusterTableNodepool organizationId="org-123" clusterId="cluster-456" />
      )

      expect(row(/Default nodepool/)).toHaveTextContent('2 nodes')
      expect(row(/Default nodepool/)).not.toHaveTextContent('not ready')
      const readyCell = row(/Default nodepool/).querySelector('[style*="--positive-9"]') as HTMLElement
      expect(readyCell).toHaveStyle({ width: '100%' })

      await userEvent.hover(readyCell)
      const tooltip = await screen.findByRole('tooltip')
      expect(tooltip).toHaveTextContent('Ready node1')
      expect(tooltip).toHaveTextContent('Being removed1')
      expect(tooltip).not.toHaveTextContent('Ready nodes2')
    })

    it('counts in the bar tooltip the ready nodes with a warning, never a node not ready', async () => {
      ;(useClusterMetrics as jest.Mock).mockReturnValue({
        data: {
          node_pools: [{ ...defaultPool, name: 'default' }],
          nodes: [
            nodeIn('node-a', 'default'),
            nodeIn('node-b', 'default', [{ type: 'Ready', status: 'False', last_transition_time: since }]),
            nodeIn('node-c', 'default'),
            nodeIn('node-e', undefined),
            nodeIn('node-f', undefined, [{ type: 'Ready', status: 'False', last_transition_time: since }]),
          ],
        },
      })
      ;(useClusterRunningStatus as jest.Mock).mockReturnValue({
        data: {
          computed_status: {
            node_warnings: { 'node-a': 'disk pressure', 'node-b': 'disk pressure', 'node-e': 'x', 'node-f': 'x' },
          },
        },
      })
      const { userEvent } = renderWithProviders(
        <ClusterTableNodepool organizationId="org-123" clusterId="cluster-456" />
      )

      for (const [name, ready] of [
        [/Default nodepool/, 'Ready nodes2'],
        [/Karpenter node group/, 'Ready node1'],
      ] as const) {
        await userEvent.hover(row(name).querySelector('[style*="--positive-9"]') as HTMLElement)
        const tooltip = await screen.findByRole('tooltip')
        expect(tooltip).toHaveTextContent(ready)
        expect(tooltip).toHaveTextContent('Warning node1')
        expect(tooltip).toHaveTextContent('Not ready node1')
        await userEvent.unhover(row(name).querySelector('[style*="--positive-9"]') as HTMLElement)
        await userEvent.keyboard('{Escape}')
        await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument())
      }
    })

    it('takes the nodes that are not ready from the node summary when it is present', async () => {
      ;(useClusterMetrics as jest.Mock).mockReturnValue({
        data: {
          node_pools: ['default', 'stable'].map((name) => ({ ...defaultPool, name })),
          nodes: [nodeIn('node-a', 'default'), nodeIn('node-d', 'stable')],
        },
      })
      ;(useClusterRunningStatus as jest.Mock).mockReturnValue({
        data: {
          computed_status: {
            node_warnings: {},
            node_summary: {
              ready: 4,
              total: 5,
              starting: 0,
              maintenance: 0,
              removing: 0,
              not_ready: [
                {
                  name: 'node-d',
                  state: 'NOT_READY',
                  ready_status: 'FALSE',
                  not_ready_since: since,
                  node_pool_name: 'stable',
                },
              ],
            },
          },
        },
      })
      const { userEvent } = renderWithProviders(
        <ClusterTableNodepool organizationId="org-123" clusterId="cluster-456" />
      )

      expect(row(/Default nodepool/)).not.toHaveTextContent('not ready')
      expect(row(/Stable nodepool/)).toHaveTextContent('1 node1 not ready')

      await userEvent.click(row(/Stable nodepool/))

      expect(isMarkedNotReady('node-d')).toBe(true)
    })

    it('counts a node down in the metrics as not ready when the node summary does not list it yet', async () => {
      ;(useClusterMetrics as jest.Mock).mockReturnValue({
        data: {
          node_pools: [{ ...defaultPool, name: 'default' }],
          nodes: [
            nodeIn('node-a', 'default'),
            nodeIn('node-b', 'default', [{ type: 'Ready', status: 'False', last_transition_time: since }]),
          ],
        },
      })
      ;(useClusterRunningStatus as jest.Mock).mockReturnValue({
        data: {
          computed_status: {
            node_warnings: {},
            node_summary: { ready: 2, total: 2, starting: 0, maintenance: 0, removing: 0, not_ready: [] },
          },
        },
      })
      const { userEvent } = renderWithProviders(
        <ClusterTableNodepool organizationId="org-123" clusterId="cluster-456" />
      )

      expect(row(/Default nodepool/)).toHaveTextContent('2 nodes1 not ready')

      await userEvent.click(row(/Default nodepool/))

      expect(isMarkedNotReady('node-a')).toBe(false)
      expect(isMarkedNotReady('node-b')).toBe(true)
    })
  })
})
