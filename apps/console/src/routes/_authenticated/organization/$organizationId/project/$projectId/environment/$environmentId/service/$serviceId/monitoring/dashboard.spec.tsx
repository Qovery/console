import { type Gate } from 'qovery-pricing-typescript-axios'
import { type ReactNode } from 'react'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { Route } from './dashboard'

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  createFileRoute: () => (options: { component: unknown }) => ({
    options,
    useSearch: () => ({}),
    useNavigate: () => jest.fn(),
  }),
  useParams: () => ({
    organizationId: 'org-1',
    environmentId: 'env-1',
    serviceId: 'service-1',
  }),
}))

jest.mock('posthog-js', () => ({
  capture: jest.fn(),
}))

const mockShowChat = jest.fn()
jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useSupportChat: () => ({ showChat: mockShowChat }),
}))

jest.mock('@qovery/domains/environments/feature', () => ({
  useEnvironment: () => ({
    data: { organization: { id: 'org-1' }, project: { id: 'project-1' }, cluster_id: 'cluster-1' },
  }),
}))

jest.mock('@qovery/domains/clusters/feature', () => ({
  useClusterStatus: () => ({ data: { is_deployed: true } }),
  useCluster: () => ({ data: { id: 'cluster-1', cloud_provider: 'AWS', metrics_parameters: { enabled: false } } }),
}))

jest.mock('@qovery/domains/services/feature', () => ({
  getRdsBlueprintEngine: () => undefined,
  useBlueprint: () => ({ data: undefined }),
  useDeploymentStatus: () => ({ data: { state: 'DEPLOYED' } }),
  useService: () => ({ data: { id: 'service-1', name: 'my-service', serviceType: 'APPLICATION' } }),
}))

jest.mock('@qovery/domains/observability/feature', () => ({
  DatabaseRdsDashboard: () => null,
  ServiceDashboard: () => null,
  generateDbInstance: jest.fn(),
  useBlueprintDbInstance: jest.fn(),
  EnableObservabilityContent: () => <p>Observability is here!</p>,
  EnableObservabilityVideo: () => null,
  EnableObservabilityButton: ({ clusterId }: { clusterId: string }) => (
    <button type="button">Turn on Observe ({clusterId})</button>
  ),
}))

const mockGatedPage = jest.fn()
const mockUseBillingPaywall = jest.fn()
const paywallState: { pending: boolean; locked: boolean } = { pending: false, locked: false }
const mockReload = jest.fn()
const mockClient = { gates: jest.fn() }
jest.mock('@qovery/shared/billing/feature', () => ({
  useBillingPaywall: (...args: unknown[]) => mockUseBillingPaywall(...args),
  usePricingClient: () => mockClient,
  GatedPage: (props: Record<string, unknown>): ReactNode => {
    mockGatedPage(props)
    return <div data-testid="gated-page" />
  },
}))

const lockedGate = { action: 'observe.enable', sku: 'observe', allowed: false, reason: 'not_in_plan' } as Gate

describe('Monitoring dashboard without Observe', () => {
  const Dashboard = Route.options.component as () => ReactNode

  beforeEach(() => {
    jest.clearAllMocks()
    paywallState.pending = false
    paywallState.locked = false
    mockUseBillingPaywall.mockImplementation(() => ({
      pending: paywallState.pending,
      locked: () => paywallState.locked,
      gate: () => (paywallState.locked ? lockedGate : undefined),
      reload: mockReload,
    }))
  })

  it('should show the in-page paywall instead of the teaser when the gate is locked', () => {
    paywallState.locked = true
    renderWithProviders(<Dashboard />)

    expect(screen.getByTestId('gated-page')).toBeInTheDocument()
    expect(screen.queryByText('Observability is here!')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Turn on Observe/ })).not.toBeInTheDocument()
    expect(mockUseBillingPaywall).toHaveBeenCalledWith('org-1', { actions: ['observe.enable'] })

    const props = mockGatedPage.mock.calls[0][0]
    expect(props).toEqual(
      expect.objectContaining({
        organizationId: 'org-1',
        client: mockClient,
        gate: lockedGate,
        onContactSales: mockShowChat,
        keepOpenAfterDone: true,
        onDone: mockReload,
      })
    )
    expect(props.overlay).toBeUndefined()
    expect(props.onClose).toBeUndefined()
  })

  it('should show the teaser and the button for the cluster when the gate is open', () => {
    renderWithProviders(<Dashboard />)

    expect(screen.getByText('Observability is here!')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Turn on Observe (cluster-1)' })).toBeInTheDocument()
    expect(screen.queryByTestId('gated-page')).not.toBeInTheDocument()
  })

  it('should show a spinner while the gate is being read', () => {
    paywallState.pending = true
    renderWithProviders(<Dashboard />)

    expect(screen.getByTestId('spinner')).toBeInTheDocument()
    expect(screen.queryByTestId('gated-page')).not.toBeInTheDocument()
    expect(screen.queryByText('Observability is here!')).not.toBeInTheDocument()
  })
})
