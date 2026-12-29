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
    runningStatus = null,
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
        { conditions: [{ type: 'Ready', status: 'True' }] },
        { conditions: [{ type: 'Ready', status: 'True' }] },
        { conditions: [{ type: 'Ready', status: 'False' }] },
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
    expect(screen.getByText('Nodes usage')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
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
      expect(screen.queryByText('3')).not.toBeInTheDocument()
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
