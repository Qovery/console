import posthog from 'posthog-js'
import { type ComponentProps } from 'react'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { EnableObservabilityButton } from './enable-observability-modal'

jest.mock('posthog-js', () => ({
  capture: jest.fn(),
}))

const mockNavigate = jest.fn()
jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-1' }),
  useNavigate: () => mockNavigate,
}))

const mockToast = jest.fn()
jest.mock('@qovery/shared/ui', () => ({
  ...jest.requireActual('@qovery/shared/ui'),
  toast: (...args: unknown[]) => mockToast(...args),
}))

const mockShowChat = jest.fn()
jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useSupportChat: () => ({ showChat: mockShowChat }),
}))

const mockEditCluster = jest.fn()
const mockUseEditCluster = jest.fn()
const mockUseDeployCluster = jest.fn()
const mockDeployCluster = jest.fn()
const cluster = { id: 'cluster-1', name: 'my-cluster', cloud_provider: 'AWS', metrics_parameters: { enabled: false } }
const mockClusterState: { data: Record<string, unknown> | undefined; isInitialLoading: boolean } = {
  data: cluster,
  isInitialLoading: false,
}
const mockUseCluster = jest.fn()
jest.mock('@qovery/domains/clusters/feature', () => ({
  useCluster: (...args: unknown[]) => {
    mockUseCluster(...args)
    return mockClusterState
  },
  useEditCluster: (...args: unknown[]) => {
    mockUseEditCluster(...args)
    return { mutateAsync: mockEditCluster }
  },
  useDeployCluster: (...args: unknown[]) => {
    mockUseDeployCluster(...args)
    return { mutateAsync: mockDeployCluster }
  },
  clusterRequestWithMetricsEnabled: (c: typeof cluster) => ({ ...c, metrics_parameters: { enabled: true } }),
}))

const mockOpen = jest.fn()
const mockProceed = jest.fn()
const mockUseBillingPaywall = jest.fn()
const paywallState = { locked: false, pending: false }

jest.mock('@qovery/shared/billing/feature', () => ({
  useBillingPaywall: (...args: unknown[]) => mockUseBillingPaywall(...args),
}))

const renderButton = (props: Partial<ComponentProps<typeof EnableObservabilityButton>> = {}) =>
  renderWithProviders(<EnableObservabilityButton source="monitoring-teaser" clusterId="cluster-1" {...props} />)

describe('EnableObservabilityButton', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    paywallState.locked = false
    paywallState.pending = false
    mockClusterState.data = cluster
    mockClusterState.isInitialLoading = false
    mockEditCluster.mockResolvedValue({})
    mockDeployCluster.mockResolvedValue({})
    mockProceed.mockImplementation((_action: string, go: () => void) => go())
    mockUseBillingPaywall.mockImplementation(() => ({
      locked: () => paywallState.locked,
      open: mockOpen,
      proceed: mockProceed,
      pending: paywallState.pending,
      element: <div data-testid="paywall-element" />,
    }))
  })

  it('should ask for a confirmation naming the cluster and the redeploy when the gate is open', async () => {
    const callback = jest.fn()
    const { userEvent } = renderButton({ source: 'logs-placeholder', callback })

    await userEvent.click(screen.getByRole('button', { name: 'Turn on Observe' }))

    expect(mockProceed).toHaveBeenCalledWith('observe.enable', expect.any(Function))
    expect(await screen.findByText('Turn on Observe', { selector: 'h2' })).toBeInTheDocument()
    expect(screen.getByText(/Every service on this cluster gets Observe metrics/)).toBeInTheDocument()
    expect(screen.getByText(/about 15 to 20 minutes, no downtime/)).toBeInTheDocument()
    expect(screen.getByTestId('copy-cta')).toHaveTextContent('my-cluster')
    expect(mockEditCluster).not.toHaveBeenCalled()
    expect(mockDeployCluster).not.toHaveBeenCalled()
    expect(callback).toHaveBeenCalledTimes(1)
    expect(posthog.capture).toHaveBeenCalledWith('observe-contact-us-clicked', {
      source: 'logs-placeholder',
      path: 'enable',
    })
  })

  it('should edit the cluster with metrics on, then deploy it, once confirmed', async () => {
    const { userEvent } = renderButton()

    await userEvent.click(screen.getByRole('button', { name: 'Turn on Observe' }))
    await userEvent.type(await screen.findByPlaceholderText('Enter the current name'), 'my-cluster')
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() =>
      expect(mockDeployCluster).toHaveBeenCalledWith({ organizationId: 'org-1', clusterId: 'cluster-1' })
    )
    expect(mockEditCluster).toHaveBeenCalledWith({
      organizationId: 'org-1',
      clusterId: 'cluster-1',
      clusterRequest: { ...cluster, metrics_parameters: { enabled: true } },
    })
    expect(mockEditCluster.mock.invocationCallOrder[0]).toBeLessThan(mockDeployCluster.mock.invocationCallOrder[0])
    expect(mockShowChat).not.toHaveBeenCalled()
    expect(mockToast).toHaveBeenCalledWith(
      'success',
      expect.any(String),
      expect.any(String),
      expect.any(Function),
      expect.any(String)
    )
  })

  it('should neither edit nor deploy when the confirmation is cancelled, and send no more events', async () => {
    const { userEvent } = renderButton()

    await userEvent.click(screen.getByRole('button', { name: 'Turn on Observe' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))

    expect(mockEditCluster).not.toHaveBeenCalled()
    expect(mockDeployCluster).not.toHaveBeenCalled()
    expect(posthog.capture).toHaveBeenCalledTimes(1)
  })

  it('should open the paywall when the gate is locked', async () => {
    paywallState.locked = true
    const { userEvent } = renderButton()

    await userEvent.click(screen.getByRole('button', { name: 'Turn on Observe' }))

    expect(mockOpen).toHaveBeenCalledWith('observe.enable')
    expect(mockProceed).not.toHaveBeenCalled()
    expect(mockEditCluster).not.toHaveBeenCalled()
    expect(mockShowChat).not.toHaveBeenCalled()
    expect(posthog.capture).toHaveBeenCalledWith('observe-contact-us-clicked', {
      source: 'monitoring-teaser',
      path: 'paywall',
    })
  })

  it('should not deploy when the edit is rejected', async () => {
    mockEditCluster.mockRejectedValue(new Error('403'))
    const { userEvent } = renderButton()

    await userEvent.click(screen.getByRole('button', { name: 'Turn on Observe' }))
    await userEvent.type(await screen.findByPlaceholderText('Enter the current name'), 'my-cluster')
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(mockEditCluster).toHaveBeenCalled())
    expect(mockDeployCluster).not.toHaveBeenCalled()
    expect(mockToast).not.toHaveBeenCalled()
  })

  it('should warn that Observe is saved but not installed, with an Update action, when the deploy is rejected', async () => {
    mockDeployCluster.mockRejectedValue(new Error('busy'))
    const { userEvent } = renderButton()

    await userEvent.click(screen.getByRole('button', { name: 'Turn on Observe' }))
    await userEvent.type(await screen.findByPlaceholderText('Enter the current name'), 'my-cluster')
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(
        'warning',
        'Observe is saved for my-cluster, not installed yet',
        expect.stringMatching(/Update/),
        expect.any(Function),
        'Go to the cluster'
      )
    )
    expect(mockEditCluster).toHaveBeenCalledTimes(1)
  })

  it('should show no toast of its own when the edit is refused with a 402, and not deploy', async () => {
    mockEditCluster.mockRejectedValue({ response: { status: 402 } })
    const { userEvent } = renderButton()

    await userEvent.click(screen.getByRole('button', { name: 'Turn on Observe' }))
    await userEvent.type(await screen.findByPlaceholderText('Enter the current name'), 'my-cluster')
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(mockEditCluster).toHaveBeenCalled())
    expect(mockDeployCluster).not.toHaveBeenCalled()
    expect(mockToast).not.toHaveBeenCalled()
  })

  it('should run the edit and the deploy silently so each outcome shows one toast', async () => {
    const { userEvent } = renderButton()

    await userEvent.click(screen.getByRole('button', { name: 'Turn on Observe' }))
    await userEvent.type(await screen.findByPlaceholderText('Enter the current name'), 'my-cluster')
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(mockDeployCluster).toHaveBeenCalled())
    expect(mockUseEditCluster).toHaveBeenCalledWith({ silently: true })
    expect(mockUseDeployCluster).toHaveBeenCalledWith({ silently: true })
  })

  it('should offer no button, no edit and no chat when the cluster already has Observe', () => {
    mockClusterState.data = { ...cluster, metrics_parameters: { enabled: true } }
    renderButton()

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText(/Observe is on for this cluster/)).toBeInTheDocument()
    expect(mockEditCluster).not.toHaveBeenCalled()
    expect(mockShowChat).not.toHaveBeenCalled()
  })

  it('should do nothing on a click while the cluster is loading', async () => {
    mockClusterState.data = undefined
    mockClusterState.isInitialLoading = true
    const callback = jest.fn()
    const { userEvent } = renderButton({ callback })

    expect(screen.getByTestId('spinner')).toBeInTheDocument()
    screen.getByRole('button').focus()
    await userEvent.keyboard('{Enter}')

    expect(callback).not.toHaveBeenCalled()
    expect(posthog.capture).not.toHaveBeenCalled()
    expect(mockProceed).not.toHaveBeenCalled()
    expect(mockOpen).not.toHaveBeenCalled()
  })

  it('should read the cluster of the route organization', () => {
    renderButton()

    expect(mockUseCluster).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: 'org-1', clusterId: 'cluster-1' })
    )
  })

  it('should say so, and capture nothing, when the cluster cannot be loaded', async () => {
    mockClusterState.data = undefined
    const callback = jest.fn()
    const { userEvent } = renderButton({ callback })

    await userEvent.click(screen.getByRole('button', { name: 'Turn on Observe' }))

    expect(mockToast).toHaveBeenCalledWith('error', expect.any(String), expect.any(String))
    expect(callback).not.toHaveBeenCalled()
    expect(posthog.capture).not.toHaveBeenCalled()
    expect(mockProceed).not.toHaveBeenCalled()
    expect(mockOpen).not.toHaveBeenCalled()
  })

  it('should open the paywall when locked even while the cluster is loading', async () => {
    paywallState.locked = true
    mockClusterState.data = undefined
    mockClusterState.isInitialLoading = true
    const { userEvent } = renderButton()

    await userEvent.click(screen.getByRole('button', { name: 'Turn on Observe' }))

    expect(mockOpen).toHaveBeenCalledWith('observe.enable')
  })

  it('should keep the confirmation open for a retry when the edit fails with another error', async () => {
    mockEditCluster.mockRejectedValue({ response: { status: 403 } })
    const { userEvent } = renderButton()

    await userEvent.click(screen.getByRole('button', { name: 'Turn on Observe' }))
    await userEvent.type(await screen.findByPlaceholderText('Enter the current name'), 'my-cluster')
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(mockEditCluster).toHaveBeenCalled())
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(mockDeployCluster).not.toHaveBeenCalled()
  })

  it('should close the confirmation when the edit is refused with a 402', async () => {
    mockEditCluster.mockRejectedValue({ response: { status: 402 } })
    const { userEvent } = renderButton()

    await userEvent.click(screen.getByRole('button', { name: 'Turn on Observe' }))
    await userEvent.type(await screen.findByPlaceholderText('Enter the current name'), 'my-cluster')
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(mockDeployCluster).not.toHaveBeenCalled()
  })

  it('should navigate to the cluster logs from the success toast', async () => {
    const { userEvent } = renderButton()

    await userEvent.click(screen.getByRole('button', { name: 'Turn on Observe' }))
    await userEvent.type(await screen.findByPlaceholderText('Enter the current name'), 'my-cluster')
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(mockToast).toHaveBeenCalled())
    mockToast.mock.calls[0][3]()
    expect(mockNavigate).toHaveBeenCalledWith({
      to: '/organization/$organizationId/cluster/$clusterId/cluster-logs',
      params: { organizationId: 'org-1', clusterId: 'cluster-1' },
    })
  })

  it('should navigate to the cluster page from the warning toast', async () => {
    mockDeployCluster.mockRejectedValue(new Error('busy'))
    const { userEvent } = renderButton()

    await userEvent.click(screen.getByRole('button', { name: 'Turn on Observe' }))
    await userEvent.type(await screen.findByPlaceholderText('Enter the current name'), 'my-cluster')
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(mockToast).toHaveBeenCalled())
    mockToast.mock.calls[0][3]()
    expect(mockNavigate).toHaveBeenCalledWith({
      to: '/organization/$organizationId/cluster/$clusterId/overview',
      params: { organizationId: 'org-1', clusterId: 'cluster-1' },
    })
  })

  it('should read the observe.enable gate of the route organization', () => {
    renderButton()

    expect(mockUseBillingPaywall).toHaveBeenCalledWith(
      'org-1',
      { actions: ['observe.enable'] },
      expect.objectContaining({ onContactSales: mockShowChat, variant: 'page' })
    )
    expect(screen.getByTestId('paywall-element')).toBeInTheDocument()
  })

  it('should show a loading state and do nothing while the gate is being read', async () => {
    paywallState.pending = true
    const callback = jest.fn()
    const { userEvent } = renderButton({ callback })

    expect(screen.getByTestId('spinner')).toBeInTheDocument()
    screen.getByRole('button').focus()
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard(' ')

    expect(callback).not.toHaveBeenCalled()
    expect(posthog.capture).not.toHaveBeenCalled()
    expect(mockProceed).not.toHaveBeenCalled()
    expect(mockOpen).not.toHaveBeenCalled()
  })

  it('should let the text override the default label', () => {
    renderButton({ source: 'logs-placeholder', text: 'Unlock with Observe plan' })

    expect(screen.getByRole('button', { name: 'Unlock with Observe plan' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Turn on Observe' })).not.toBeInTheDocument()
  })
})
