import { useRouter } from '@tanstack/react-router'
import {
  useCluster,
  useClusterMetrics,
  useClusterRunningStatus,
  useClusterSocketState,
} from '@qovery/domains/clusters/feature'
import { act, renderWithProviders, screen } from '@qovery/shared/util-tests'
import { ClusterCardNodeUsage } from './cluster-card-node-usage'

jest.mock('@qovery/domains/clusters/feature', () => ({
  useCluster: jest.fn(),
  useClusterMetrics: jest.fn(),
  useClusterRunningStatus: jest.fn(),
  useClusterSocketState: jest.fn(),
}))

const LIVE = { isLive: true, lastFrameAt: Date.now() }
const minutesAgo = (minutes: number) => Date.now() - minutes * 60_000

function readyCondition(status: 'True' | 'False' | 'Unknown', since = minutesAgo(600)) {
  return [{ type: 'Ready', status, last_transition_time: since }]
}

function metricsOf(nodes: Record<string, unknown>[]) {
  return { nodes: nodes.map((node) => ({ created_at: minutesAgo(600), taints: [], labels: {}, ...node })) }
}

describe('ClusterCardNodeUsage', () => {
  const MAX_INT_32 = 2 ** 31 - 1
  const mockOrganizationId = 'org-123'
  const mockClusterId = 'cluster-456'

  beforeEach(() => {
    jest.clearAllMocks()
    ;(useRouter as jest.Mock).mockReturnValue({
      buildLocation: jest.fn(() => ({
        href: '/organization/org-123/cluster/cluster-456/settings/resources',
      })),
    })
  })

  const setupMocks = (
    clusterProvider = 'AWS',
    instanceType = 'KARPENTER',
    runningStatus: unknown = null,
    metrics: unknown = null,
    clusterOverrides = {},
    metricsSocketState: { isLive: boolean; lastFrameAt?: number } = LIVE
  ) => {
    const mockCluster = {
      cloud_provider: clusterProvider,
      instance_type: instanceType,
      min_running_nodes: 2,
      max_running_nodes: 5,
      ...clusterOverrides,
    }

    const defaultRunningStatus = {
      computed_status: {
        node_warnings: { 'node-1': 'warning' },
      },
    }

    const defaultMetrics = {
      nodes: [
        { name: 'node-1', conditions: [{ type: 'Ready', status: 'True' }] },
        { name: 'node-2', conditions: [{ type: 'Ready', status: 'True' }] },
        { name: 'node-3', conditions: [{ type: 'Ready', status: 'False' }] },
      ],
    }

    ;(useCluster as jest.Mock).mockReturnValue({
      data: mockCluster,
    })
    ;(useClusterRunningStatus as jest.Mock).mockReturnValue({
      data: runningStatus || defaultRunningStatus,
    })
    ;(useClusterMetrics as jest.Mock).mockReturnValue({
      data: metrics || defaultMetrics,
    })
    ;(useClusterSocketState as jest.Mock).mockReturnValue(metricsSocketState)
  }

  const formatHoursMinutes = (date: Date) =>
    `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`

  it('should render the component with correct structure', () => {
    setupMocks()
    renderWithProviders(<ClusterCardNodeUsage organizationId={mockOrganizationId} clusterId={mockClusterId} />)
    expect(screen.getByText('Nodes')).toBeInTheDocument()
    expect(screen.getByText('2 of 3')).toBeInTheDocument()
    expect(screen.getByText('nodes ready')).toBeInTheDocument()
  })

  describe('node readiness', () => {
    const renderCard = () =>
      renderWithProviders(<ClusterCardNodeUsage organizationId={mockOrganizationId} clusterId={mockClusterId} />)

    it('should show every node ready with a green bar only', () => {
      setupMocks(
        'AWS',
        'EC2',
        null,
        metricsOf([
          { name: 'node-a', conditions: readyCondition('True') },
          { name: 'node-b', conditions: readyCondition('True'), unschedulable: true },
        ])
      )
      const { container } = renderCard()

      expect(screen.getByText('2 of 2')).toBeInTheDocument()
      expect(container.querySelector('[style*="--positive-9"]')).toHaveStyle({ width: '100%' })
      expect(container.querySelector('[style*="--warning-9"]')).not.toBeInTheDocument()
    })

    it('should count Ready=False and Ready=Unknown nodes as not ready, never as deploying', () => {
      setupMocks(
        'AWS',
        'EC2',
        null,
        metricsOf([
          { name: 'node-a', conditions: readyCondition('True') },
          { name: 'node-b', conditions: readyCondition('False', minutesAgo(12)) },
          { name: 'node-c', conditions: readyCondition('Unknown', minutesAgo(40)) },
        ])
      )
      const { container } = renderCard()

      expect(screen.getByText('1 of 3')).toBeInTheDocument()
      expect(container.querySelector('[style*="--positive-9"]')).toHaveStyle({ width: '33.33%' })
      expect(container.querySelector('[style*="--warning-9"]')).toHaveStyle({ width: '66.67%' })
      expect(container.querySelector('[style*="--brand-9"]')).not.toBeInTheDocument()
    })

    it('should leave a node being removed out of the total and name the starting and in-maintenance nodes in the tooltip', async () => {
      setupMocks(
        'AWS',
        'EC2',
        null,
        metricsOf([
          { name: 'node-a', conditions: readyCondition('True') },
          {
            name: 'node-b',
            conditions: readyCondition('False', minutesAgo(1)),
            taints: [{ key: 'ToBeDeletedByClusterAutoscaler' }],
          },
          { name: 'node-c', conditions: [] },
          { name: 'node-d', conditions: readyCondition('Unknown', minutesAgo(4)), unschedulable: true },
        ])
      )
      const { userEvent, container } = renderCard()

      expect(screen.getByText('1 of 3')).toBeInTheDocument()
      expect(screen.getByText('1 node being removed')).toBeInTheDocument()
      expect(screen.getByText('1 node starting')).toBeInTheDocument()
      expect(screen.getByText('1 node in maintenance')).toBeInTheDocument()

      await userEvent.hover(container.querySelector('[style*="--positive-9"]') as HTMLElement)
      const tooltip = await screen.findByRole('tooltip')
      expect(tooltip).toHaveTextContent('Ready node1')
      expect(tooltip).toHaveTextContent('Starting node1node-c')
      expect(tooltip).toHaveTextContent('In maintenance node1node-d')
      expect(tooltip).not.toHaveTextContent('node-b')
    })

    it('should count in the tooltip the ready nodes with a warning, never a node not ready', async () => {
      setupMocks(
        'AWS',
        'EC2',
        { computed_status: { node_warnings: { 'node-a': 'disk pressure', 'node-b': 'disk pressure' } } },
        metricsOf([
          { name: 'node-a', conditions: readyCondition('True') },
          { name: 'node-b', conditions: readyCondition('False', minutesAgo(40)) },
          { name: 'node-c', conditions: readyCondition('True') },
        ])
      )
      const { userEvent, container } = renderCard()

      expect(screen.getByText('2 of 3')).toBeInTheDocument()

      await userEvent.hover(container.querySelector('[style*="--positive-9"]') as HTMLElement)
      const tooltip = await screen.findByRole('tooltip')
      expect(tooltip).toHaveTextContent('Ready nodes2')
      expect(tooltip).toHaveTextContent('Warning node1')
      expect(tooltip).toHaveTextContent('Not ready node1')
    })

    it('should say no nodes are reported, with no bar, when a frame lists none', () => {
      setupMocks('AWS', 'EC2', null, { nodes: [] })
      const { container } = renderCard()

      expect(screen.getByText('No nodes reported')).toBeInTheDocument()
      expect(screen.queryByText(/of 0/)).not.toBeInTheDocument()
      expect(container.querySelector('[style*="--positive-9"]')).not.toBeInTheDocument()
    })

    it('should count nodes without an instance type', () => {
      setupMocks('AWS', 'EC2', null, metricsOf([{ name: 'node-a', conditions: readyCondition('True') }]))
      renderCard()

      expect(screen.getByText('1 of 1')).toBeInTheDocument()
      expect(screen.getByText('node ready')).toBeInTheDocument()
    })

    it('should never take the total from the maximum number of nodes', () => {
      setupMocks('AWS', 'EC2', null, metricsOf([{ name: 'node-a', conditions: readyCondition('True') }]), {
        max_running_nodes: 5,
      })
      const { container } = renderCard()

      expect(screen.getByText('1 of 1')).toBeInTheDocument()
      expect(container.querySelector('[style*="--positive-9"]')).toHaveStyle({ width: '100%' })
    })

    it('should take the counts from the node summary of the cluster status when it is present', () => {
      const runningStatus = {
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
                name: 'node-z',
                state: 'NOT_READY',
                ready_status: 'FALSE',
                not_ready_since: null,
                node_pool_name: null,
              },
            ],
          },
        },
      }
      setupMocks('AWS', 'EC2', runningStatus, metricsOf([{ name: 'node-a', conditions: readyCondition('True') }]))
      renderCard()

      expect(screen.getByText('4 of 5')).toBeInTheDocument()
    })

    it('should not show the maximum node usage warning while the node status is unknown', () => {
      const runningStatus = { computed_status: { node_warnings: {}, is_max_nodes_size_reached: true } }
      setupMocks('AWS', 'EC2', runningStatus, null, {}, { isLive: false, lastFrameAt: minutesAgo(12) })
      renderCard()

      expect(screen.getByText('Unknown')).toBeInTheDocument()
      expect(screen.queryByText('Maximum node usage detected. Review affected services below')).not.toBeInTheDocument()
    })

    it('should show the maximum node usage warning while the node status is live', async () => {
      const runningStatus = { computed_status: { node_warnings: {}, is_max_nodes_size_reached: true } }
      setupMocks('AWS', 'EC2', runningStatus)
      renderCard()

      expect(
        (await screen.findAllByText('Maximum node usage detected. Review affected services below')).length
      ).toBeGreaterThan(0)
    })
  })

  it('should not display min/max for GCP cloud provider', () => {
    setupMocks('GCP')
    renderWithProviders(<ClusterCardNodeUsage organizationId={mockOrganizationId} clusterId={mockClusterId} />)
    expect(screen.queryByText('min: 2')).not.toBeInTheDocument()
    expect(screen.queryByText('max: 5')).not.toBeInTheDocument()
  })

  it('should not display min/max for AWS with KARPENTER instance type', () => {
    setupMocks('AWS', 'KARPENTER')
    renderWithProviders(<ClusterCardNodeUsage organizationId={mockOrganizationId} clusterId={mockClusterId} />)
    expect(screen.queryByText('min: 2')).not.toBeInTheDocument()
    expect(screen.queryByText('max: 5')).not.toBeInTheDocument()
  })

  it('should display progress bar for AWS non-KARPENTER instance type', () => {
    setupMocks('AWS', 'EC2')
    renderWithProviders(<ClusterCardNodeUsage organizationId={mockOrganizationId} clusterId={mockClusterId} />)
    expect(screen.getByText('min: 2')).toBeInTheDocument()
    expect(screen.getByText('max: 5')).toBeInTheDocument()
  })

  it('should not display max when max running nodes is unknown', () => {
    setupMocks('AWS', 'EC2', null, null, { max_running_nodes: MAX_INT_32 })
    renderWithProviders(<ClusterCardNodeUsage organizationId={mockOrganizationId} clusterId={mockClusterId} />)
    expect(screen.getByText('min: 2')).toBeInTheDocument()
    expect(screen.queryByText(`max: ${MAX_INT_32}`)).not.toBeInTheDocument()
  })

  describe('when Qovery cannot see the nodes', () => {
    beforeEach(() => {
      jest.useFakeTimers()
      jest.setSystemTime(new Date('2026-12-29T14:14:00Z'))
    })

    afterEach(() => {
      jest.useRealTimers()
    })

    it('should show Unknown with the time of the last frame instead of the cached counts after a drop', () => {
      const lastFrameAt = new Date('2026-12-29T14:02:00Z')
      setupMocks('AWS', 'EC2', null, null, {}, { isLive: false, lastFrameAt: lastFrameAt.getTime() })
      const { container } = renderWithProviders(
        <ClusterCardNodeUsage organizationId={mockOrganizationId} clusterId={mockClusterId} />
      )

      expect(screen.getByText('Unknown')).toBeInTheDocument()
      expect(screen.getByText(`Last update ${formatHoursMinutes(lastFrameAt)} (12 minutes ago)`)).toBeInTheDocument()
      expect(screen.queryByText(/of 3/)).not.toBeInTheDocument()
      expect(container.querySelector('[style*="--positive-9"]')).not.toBeInTheDocument()
      expect(screen.getByText('min: 2')).toBeInTheDocument()
    })

    it('should show Unknown when the metrics say the agent is not found', () => {
      const lastFrameAt = new Date('2026-12-29T14:02:00Z')
      setupMocks('AWS', 'EC2', null, 'NotFound', {}, { isLive: false, lastFrameAt: lastFrameAt.getTime() })
      renderWithProviders(<ClusterCardNodeUsage organizationId={mockOrganizationId} clusterId={mockClusterId} />)

      expect(screen.getByText('Unknown')).toBeInTheDocument()
      expect(screen.getByText(`Last update ${formatHoursMinutes(lastFrameAt)} (12 minutes ago)`)).toBeInTheDocument()
    })

    it('should show Unknown at once, without waiting 3 seconds, when the agent is not found before any frame', () => {
      setupMocks('AWS', 'EC2', null, 'NotFound', {}, { isLive: false })
      renderWithProviders(<ClusterCardNodeUsage organizationId={mockOrganizationId} clusterId={mockClusterId} />)

      expect(screen.getByText('Unknown')).toBeInTheDocument()
      expect(screen.queryByText(/Last update/)).not.toBeInTheDocument()
    })

    it('should show Unknown when the socket is live again but the cached metrics say NotFound', () => {
      setupMocks('AWS', 'EC2', null, 'NotFound', {}, LIVE)
      renderWithProviders(<ClusterCardNodeUsage organizationId={mockOrganizationId} clusterId={mockClusterId} />)

      expect(screen.getByText('Unknown')).toBeInTheDocument()
    })

    it('should wait for a first frame, then show Unknown without a last update once loading passes 3 seconds', () => {
      setupMocks('AWS', 'EC2', null, null, {}, { isLive: false })
      ;(useClusterMetrics as jest.Mock).mockReturnValue({ data: undefined })
      renderWithProviders(<ClusterCardNodeUsage organizationId={mockOrganizationId} clusterId={mockClusterId} />)

      act(() => jest.advanceTimersByTime(2_900))
      expect(screen.queryByText('Unknown')).not.toBeInTheDocument()

      act(() => jest.advanceTimersByTime(100))
      expect(screen.getByText('Unknown')).toBeInTheDocument()
      expect(screen.queryByText(/Last update/)).not.toBeInTheDocument()
    })
  })

  it('should not display resources settings link for EKS Anywhere cluster', () => {
    setupMocks('AWS', 'MANAGED', null, null, { kubernetes: 'PARTIALLY_MANAGED' })
    renderWithProviders(<ClusterCardNodeUsage organizationId={mockOrganizationId} clusterId={mockClusterId} />)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})
