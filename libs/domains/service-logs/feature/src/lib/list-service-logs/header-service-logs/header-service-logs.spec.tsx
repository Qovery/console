import { BillingApi, type Gate } from 'qovery-pricing-typescript-axios'
import { type Environment } from 'qovery-typescript-axios'
import { type ReactNode } from 'react'
import { applicationFactoryMock } from '@qovery/shared/factories'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { ServiceLogsProvider } from '../service-logs-context/service-logs-context'
import { HeaderServiceLogs } from './header-service-logs'

const mockService = applicationFactoryMock(1)[0]

jest.mock('@qovery/domains/services/feature', () => ({
  ...jest.requireActual('@qovery/domains/services/feature'),
  useService: () => ({ data: mockService }),
  useLinks: () => ({ data: [] }),
  useDeploymentStatus: () => ({ data: { state: 'DEPLOYED' } }),
}))

jest.mock('../../hooks/use-service-levels/use-service-levels', () => ({
  useServiceLevels: () => ({ data: [], isFetched: true }),
}))
jest.mock('../../hooks/use-service-instances/use-service-instances', () => ({
  useServiceInstances: () => ({ data: [], isFetched: true }),
}))
jest.mock('../../hooks/use-service-deployment-id/use-service-deployment-id', () => ({
  useServiceDeploymentId: () => ({ data: [], isFetched: true }),
}))

const mockCluster = { id: 'cluster-1', name: 'my-cluster', metrics_parameters: { enabled: false } }
const mockEditCluster = jest.fn()
const mockDeployCluster = jest.fn()
jest.mock('@qovery/domains/clusters/feature', () => ({
  useCluster: () => ({ data: mockCluster, isInitialLoading: false }),
  useEditCluster: () => ({ mutateAsync: mockEditCluster }),
  useDeployCluster: () => ({ mutateAsync: mockDeployCluster }),
  clusterRequestWithMetricsEnabled: (cluster: object) => ({ ...cluster, metrics_parameters: { enabled: true } }),
}))

const mockToast = jest.fn()
jest.mock('@qovery/shared/ui', () => ({
  ...jest.requireActual('@qovery/shared/ui'),
  toast: (...args: unknown[]) => mockToast(...args),
}))

const mockPaywallFlag = jest.fn(() => false)
jest.mock('posthog-js/react', () => ({
  ...jest.requireActual('posthog-js/react'),
  useFeatureFlagEnabled: () => mockPaywallFlag(),
}))

const mockSearch: Record<string, unknown> = {}
const mockNavigate = jest.fn()

jest.mock('@tanstack/react-router', () => {
  const mockParams = { organizationId: 'org-1', projectId: '111', environmentId: '222', serviceId: '333' }
  return {
    ...jest.requireActual('@tanstack/react-router'),
    useSearch: () => mockSearch,
    useNavigate: () => mockNavigate,
    useParams: () => mockParams,
    useLocation: () => ({ pathname: '/', search: '' }),
    useRouter: () => ({
      buildLocation: () => ({ href: '/' }),
    }),
    Link: ({ children, ...props }: { children?: ReactNode; [key: string]: unknown }) => (
      <a {...props} href={`${props.to}`}>
        {children}
      </a>
    ),
  }
})

const lockedObserve: Gate = {
  action: 'observe.enable',
  sku: 'observe.clusters',
  name: 'Qovery Observe',
  allowed: false,
  reason: 'not_in_plan',
  limit: 0,
  used: 0,
  requested: 1,
  paywall: {
    sku: 'observe.clusters',
    title: 'Qovery Observe',
    message: 'Observe is not included in your Free plan.',
    headline: 'See what your services do',
    benefits: [],
    audience: 'billing',
    options: [{ type: 'start_trial', label: 'Try it free for 14 days', days: 14 }],
  },
}

const gates = jest.spyOn(BillingApi.prototype, 'gates')

const environment = {
  id: 'env-1',
  cluster_id: 'cluster-1',
  organization: { id: 'org-1' },
  project: { id: 'proj-1' },
} as Environment

const BODY =
  'Without Observe, you can only see live logs. Turn it on to filter by timeframe and go back up to 12 weeks.'

const renderHeader = ({
  isObserveOn,
  isLiveMode,
  isServiceStopped,
}: {
  isObserveOn: boolean
  isLiveMode: boolean
  isServiceStopped?: boolean
}) =>
  renderWithProviders(
    <ServiceLogsProvider environment={environment} serviceId="333" serviceStatus={null}>
      <HeaderServiceLogs
        logs={[]}
        isLiveMode={isLiveMode}
        isObserveOn={isObserveOn}
        isServiceStopped={isServiceStopped}
        refetchHistoryLogs={jest.fn()}
      />
    </ServiceLogsProvider>
  )

describe('HeaderServiceLogs', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    Object.keys(mockSearch).forEach((key) => delete mockSearch[key])
    mockPaywallFlag.mockReturnValue(false)
    gates.mockResolvedValue({ status: 200, data: { organization_id: 'org-1', access: 'billing', gates: [] } } as never)
    mockEditCluster.mockResolvedValue({})
    mockDeployCluster.mockResolvedValue({})
  })

  afterAll(() => {
    gates.mockRestore()
  })

  it('should spin the Live icon for a running service', () => {
    renderHeader({ isObserveOn: true, isLiveMode: true })

    expect(screen.getByRole('button', { name: 'Live' }).querySelector('.animate-spin')).toBeInTheDocument()
  })

  it('should keep the Live icon still for a stopped service', () => {
    renderHeader({ isObserveOn: true, isLiveMode: true, isServiceStopped: true })

    const live = screen.getByRole('button', { name: 'Live' })
    expect(live.querySelector('.animate-spin')).not.toBeInTheDocument()
    expect(live.querySelector('.fa-circle-play')).toBeInTheDocument()
  })

  describe('with Observe', () => {
    it('should keep the date picker, the clock icon and Live going to the last hour', async () => {
      const { container, userEvent } = renderHeader({ isObserveOn: true, isLiveMode: true })

      expect(container.querySelector('.fa-clock')).toBeInTheDocument()
      expect(container.querySelector('.fa-lock')).not.toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Timeframe' }))
      expect(screen.getByText('Apply')).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Live' }))
      const { search } = mockNavigate.mock.calls[0][0]
      expect(search.mode).toBe('history')
      expect(new Date(search.endDate).getTime() - new Date(search.startDate).getTime()).toBe(60 * 60 * 1000)
    })

    it('should keep the date chip and its clear button on a history URL, and go live on Live', async () => {
      Object.assign(mockSearch, {
        startDate: '2026-12-31T08:00:00.000Z',
        endDate: '2026-12-31T09:00:00.000Z',
        mode: 'history',
      })
      const { userEvent } = renderHeader({ isObserveOn: true, isLiveMode: false })

      expect(screen.getByText(/from:/)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Timeframe, requires Observe' })).not.toBeInTheDocument()

      await userEvent.click(screen.getByTestId('clear-timestamp'))
      expect(mockNavigate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: expect.objectContaining({ startDate: undefined, endDate: undefined, mode: 'live' }),
        })
      )

      mockNavigate.mockClear()
      await userEvent.click(screen.getByRole('button', { name: 'Live' }))
      expect(mockNavigate).toHaveBeenCalledWith(
        expect.objectContaining({
          search: expect.objectContaining({ startDate: undefined, endDate: undefined, mode: 'live' }),
        })
      )
    })
  })

  describe('without Observe', () => {
    it('should lock Timeframe and explain it in a popover, without the date picker', async () => {
      const { container, userEvent } = renderHeader({ isObserveOn: false, isLiveMode: true })

      const timeframe = screen.getByRole('button', { name: 'Timeframe, requires Observe' })
      expect(timeframe).toBeEnabled()
      expect(timeframe).not.toHaveAttribute('aria-disabled')
      expect(container.querySelector('.fa-lock')).toBeInTheDocument()
      expect(container.querySelector('.fa-clock')).not.toBeInTheDocument()

      await userEvent.click(timeframe)

      const popover = await screen.findByRole('dialog', { name: 'Log history requires Observe' })
      expect(popover).toHaveTextContent(BODY)
      expect(screen.getByRole('button', { name: 'Turn on Observe' })).toBeInTheDocument()
      expect(screen.queryByText('Apply')).not.toBeInTheDocument()
    })

    it('should do nothing on Live while live', async () => {
      const { userEvent } = renderHeader({ isObserveOn: false, isLiveMode: true })

      await userEvent.click(screen.getByRole('button', { name: 'Live' }))

      expect(mockNavigate).not.toHaveBeenCalled()
    })

    it('should show the lock on a history URL, and go live on Live', async () => {
      Object.assign(mockSearch, {
        startDate: '2026-12-31T08:00:00.000Z',
        endDate: '2026-12-31T09:00:00.000Z',
        mode: 'history',
      })
      const { userEvent } = renderHeader({ isObserveOn: false, isLiveMode: false })

      expect(screen.getByRole('button', { name: 'Timeframe, requires Observe' })).toBeInTheDocument()
      expect(screen.queryByText(/from:/)).not.toBeInTheDocument()
      expect(screen.queryByTestId('clear-timestamp')).not.toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Live' }))

      expect(mockNavigate).toHaveBeenCalledWith(
        expect.objectContaining({ search: { startDate: undefined, endDate: undefined, mode: 'live' } })
      )
    })

    it('should turn on Observe from the popover once confirmed', async () => {
      const { userEvent } = renderHeader({ isObserveOn: false, isLiveMode: true })

      await userEvent.click(screen.getByRole('button', { name: 'Timeframe, requires Observe' }))
      await userEvent.click(await screen.findByRole('button', { name: 'Turn on Observe' }))
      await userEvent.type(await screen.findByPlaceholderText('Enter the current name'), 'my-cluster')
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Log history requires Observe' })).not.toBeInTheDocument()
      )
      await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

      await waitFor(() =>
        expect(mockDeployCluster).toHaveBeenCalledWith({ organizationId: 'org-1', clusterId: 'cluster-1' })
      )
      expect(mockEditCluster).toHaveBeenCalledWith(
        expect.objectContaining({ clusterRequest: expect.objectContaining({ metrics_parameters: { enabled: true } }) })
      )
      expect(mockToast).toHaveBeenCalledWith(
        'success',
        'Observe is being installed',
        expect.any(String),
        expect.any(Function),
        'See cluster logs'
      )
    })

    it('should open the locked paywall over the popover, and return to it on close', async () => {
      mockPaywallFlag.mockReturnValue(true)
      gates.mockResolvedValue({
        status: 200,
        data: { organization_id: 'org-1', access: 'billing', gates: [lockedObserve] },
      } as never)
      const { userEvent } = renderHeader({ isObserveOn: false, isLiveMode: true })

      await userEvent.click(screen.getByRole('button', { name: 'Timeframe, requires Observe' }))
      const turnOn = await screen.findByRole('button', { name: 'Turn on Observe' })
      await waitFor(() => expect(turnOn).toBeEnabled())
      await userEvent.click(turnOn)

      expect(await screen.findByRole('heading', { level: 1, name: 'Qovery Observe' })).toBeInTheDocument()
      // jsdom has no stacking: the class is what keeps the popover under the paywall's z-overlay
      expect(screen.getByRole('dialog', { name: 'Log history requires Observe', hidden: true })).toHaveClass(
        '!z-header'
      )
      expect(screen.getByText(BODY)).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Not now' }))

      await waitFor(() =>
        expect(screen.queryByRole('heading', { level: 1, name: 'Qovery Observe' })).not.toBeInTheDocument()
      )
      expect(screen.getByRole('dialog', { name: 'Log history requires Observe' })).toBeInTheDocument()
      expect(mockEditCluster).not.toHaveBeenCalled()
    })
  })
})
