import { DatabaseModeEnum, type Environment, StateEnum } from 'qovery-typescript-axios'
import { type ReactNode } from 'react'
import { useDeployService, useDeploymentStatus, useService } from '@qovery/domains/services/feature'
import { act, renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { useServiceDeploymentId } from '../hooks/use-service-deployment-id/use-service-deployment-id'
import { LoaderPlaceholder, ServiceLogsPlaceholder, type ServiceLogsPlaceholderProps } from './service-logs-placeholder'

jest.mock('@qovery/domains/services/feature', () => ({
  useDeploymentStatus: jest.fn(),
  useDeployService: jest.fn(),
  useService: jest.fn(),
}))

jest.mock('../hooks/use-service-deployment-id/use-service-deployment-id', () => ({
  useServiceDeploymentId: jest.fn(),
}))

let mockSearch: Record<string, unknown> = {}

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useSearch: () => mockSearch,
  useNavigate: () => jest.fn(),
  useParams: () => ({ organizationId: '1', serviceId: 'service-123' }),
  useLocation: () => ({ pathname: '/', search: '' }),
  useRouter: () => ({
    buildLocation: () => ({ href: '/' }),
  }),
  Link: ({ children, search, ...props }: { children?: ReactNode; [key: string]: unknown }) => (
    <a {...props} href={`${props.to}`} data-search={JSON.stringify(search)}>
      {children}
    </a>
  ),
}))

const mockUseDeploymentStatus = useDeploymentStatus as jest.Mock
const mockUseServiceDeploymentId = useServiceDeploymentId as jest.Mock
const mockUseDeployService = useDeployService as jest.Mock
const mockUseService = useService as jest.Mock
const mockDeployService = jest.fn()

const environmentMock = {
  id: 'env-123',
  cluster_id: 'cluster-123',
  organization: { id: 'org-1' },
  project: { id: 'proj-1' },
} as Environment

describe('LoaderPlaceholder', () => {
  it('renders with default title', () => {
    renderWithProviders(<LoaderPlaceholder />)
    expect(screen.getByText('Service logs are loading…')).toBeInTheDocument()
  })

  it('renders with custom title', () => {
    renderWithProviders(<LoaderPlaceholder title="Custom loading message" />)
    expect(screen.getByText('Custom loading message')).toBeInTheDocument()
  })

  it('renders with description', () => {
    renderWithProviders(<LoaderPlaceholder title="Loading..." description="Please wait" />)
    expect(screen.getByText('Loading...')).toBeInTheDocument()
    expect(screen.getByText('Please wait')).toBeInTheDocument()
  })
})

describe('ServiceLogsPlaceholder', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.useFakeTimers()
    mockSearch = {}
    mockUseServiceDeploymentId.mockReturnValue({
      data: [],
    })
    mockUseService.mockReturnValue({ data: { id: 'service-123', serviceType: 'APPLICATION' } })
    mockUseDeployService.mockReturnValue({ mutate: mockDeployService, isLoading: false })
  })

  afterEach(() => {
    act(() => {
      jest.runOnlyPendingTimers()
    })
    jest.useRealTimers()
  })

  describe('Managed Database', () => {
    it('renders managed database message immediately', () => {
      mockUseDeploymentStatus.mockReturnValue({
        data: { state: StateEnum.READY, execution_id: 'exec-123' },
      })

      renderWithProviders(
        <ServiceLogsPlaceholder
          environment={environmentMock}
          type="live"
          serviceName="my-db"
          databaseMode={DatabaseModeEnum.MANAGED}
          itemsLength={0}
          isFetched={true}
        />
      )

      expect(screen.getByText('No logs are available for your service my-db')).toBeInTheDocument()
      expect(
        screen.getByText(
          'Managed databases are handled by your cloud provider. Logs are accessible in your cloud provider console'
        )
      ).toBeInTheDocument()
    })

    it('keeps its own message for a stopped managed database', () => {
      mockUseDeploymentStatus.mockReturnValue({
        data: { state: StateEnum.STOPPED, execution_id: 'exec-123' },
      })

      renderWithProviders(
        <ServiceLogsPlaceholder
          environment={environmentMock}
          type="live"
          serviceName="my-db"
          databaseMode={DatabaseModeEnum.MANAGED}
          itemsLength={0}
          isFetched={true}
          isServiceStopped
        />
      )

      expect(screen.getByText(/Managed databases are handled by your cloud provider/)).toBeInTheDocument()
      expect(screen.queryByText('This service is stopped')).not.toBeInTheDocument()
    })
  })

  describe('Live Logs - Deploying State', () => {
    it('shows loader initially when deploying with no logs', () => {
      mockUseDeploymentStatus.mockReturnValue({
        data: { state: StateEnum.DEPLOYING, execution_id: 'exec-123' },
      })

      renderWithProviders(
        <ServiceLogsPlaceholder
          environment={environmentMock}
          type="live"
          serviceName="my-app"
          databaseMode={DatabaseModeEnum.CONTAINER}
          itemsLength={0}
          isFetched={false}
        />
      )

      expect(screen.getByText('Service logs are loading…')).toBeInTheDocument()
    })

    it('shows placeholder after timeout when deploying with no logs', async () => {
      mockUseDeploymentStatus.mockReturnValue({
        data: { state: StateEnum.DEPLOYING, execution_id: 'exec-123' },
      })

      renderWithProviders(
        <ServiceLogsPlaceholder
          environment={environmentMock}
          type="live"
          serviceName="my-app"
          databaseMode={DatabaseModeEnum.CONTAINER}
          itemsLength={0}
          isFetched={false}
        />
      )

      act(() => {
        jest.advanceTimersByTime(4000)
      })

      await waitFor(() => {
        expect(screen.getByText('No logs are available for your service my-app')).toBeInTheDocument()
        expect(screen.getByText('Please check the service configuration')).toBeInTheDocument()
      })
    })
  })

  const renderPlaceholder = (props: Partial<ServiceLogsPlaceholderProps> = {}) =>
    renderWithProviders(
      <ServiceLogsPlaceholder
        environment={environmentMock}
        type="live"
        serviceName="my-app"
        databaseMode={DatabaseModeEnum.CONTAINER}
        itemsLength={0}
        isFetched={false}
        {...props}
      />
    )

  describe('Live Logs - Stopped service', () => {
    const stoppedAt = '2026-12-31T10:00:00.000Z'

    beforeEach(() => {
      jest.setSystemTime(new Date('2026-12-31T12:00:00.000Z'))
      mockUseDeploymentStatus.mockReturnValue({ data: { state: StateEnum.STOPPED, execution_id: 'exec-456' } })
    })

    it('says at once that the service is stopped, without past logs when Observe is off', () => {
      renderPlaceholder({ isServiceStopped: true, stoppedAt })

      expect(screen.getByText('This service is stopped')).toBeInTheDocument()
      expect(
        screen.getByText(
          "It was stopped 2 hours ago, so there are no live logs. New logs will show here once it's running again."
        )
      ).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Deploy' })).toBeInTheDocument()
      expect(screen.queryByText('View past logs')).not.toBeInTheDocument()
      expect(screen.queryByText('Service logs are loading…')).not.toBeInTheDocument()
    })

    it('links to the logs around the stop when Observe is on, keeping the other filters', () => {
      mockSearch = { level: 'ERROR' }

      renderPlaceholder({ isServiceStopped: true, stoppedAt, isObserveOn: true })

      const link = screen.getByRole('link', { name: 'View past logs' })
      expect(JSON.parse(link.getAttribute('data-search') ?? '')).toEqual({
        level: 'ERROR',
        mode: 'history',
        startDate: '2026-12-31T09:00:00.000Z',
        endDate: '2026-12-31T10:01:00.000Z',
      })
    })

    it('has no past logs link when the stop is older than the history limit', () => {
      renderPlaceholder({ isServiceStopped: true, stoppedAt: '2026-10-01T10:00:00.000Z', isObserveOn: true })

      expect(screen.getByText('This service is stopped')).toBeInTheDocument()
      expect(screen.queryByText('View past logs')).not.toBeInTheDocument()
    })

    it('keeps the stopped state when the only line is "No pods found"', () => {
      renderPlaceholder({ isServiceStopped: true, stoppedAt, itemsLength: 1, isFetched: true })

      expect(screen.getByText('This service is stopped')).toBeInTheDocument()
    })

    it('leaves out the time without a stop date', () => {
      renderPlaceholder({ isServiceStopped: true, isObserveOn: true })

      expect(
        screen.getByText("It's stopped, so there are no live logs. New logs will show here once it's running again.")
      ).toBeInTheDocument()
      expect(screen.queryByText('View past logs')).not.toBeInTheDocument()
    })

    it('disables Deploy while the deployment is being queued', () => {
      mockUseDeployService.mockReturnValue({ mutate: mockDeployService, isLoading: true })

      renderPlaceholder({ isServiceStopped: true, stoppedAt })

      expect(screen.getByRole('button', { name: 'Deploy' })).toBeDisabled()
    })

    it.each(['TERRAFORM', 'ARGOCD_APP', 'AGENTIC_WORKFLOW'])('has no Deploy for a %s service', (serviceType) => {
      mockUseService.mockReturnValue({ data: { id: 'service-123', serviceType, service_type: serviceType } })

      renderPlaceholder({ isServiceStopped: true, stoppedAt })

      expect(screen.getByText('This service is stopped')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Deploy' })).not.toBeInTheDocument()
    })

    it('has no actions row when there is no action', () => {
      mockUseService.mockReturnValue({ data: { id: 'service-123', serviceType: 'TERRAFORM' } })

      renderPlaceholder({ isServiceStopped: true, stoppedAt })

      // Icon and text only
      expect(screen.getByText('This service is stopped').closest('.rounded-lg')?.children).toHaveLength(2)
    })
  })

  describe('Live Logs - Deploy', () => {
    beforeEach(() => {
      jest.useRealTimers()
      mockUseDeploymentStatus.mockReturnValue({ data: { state: StateEnum.STOPPED, execution_id: 'exec-456' } })
    })

    it('deploys the service', async () => {
      const { userEvent } = renderPlaceholder({ isServiceStopped: true })

      await userEvent.click(screen.getByRole('button', { name: 'Deploy' }))

      expect(mockDeployService).toHaveBeenCalledWith({ serviceId: 'service-123', serviceType: 'APPLICATION' })
    })
  })

  describe('Live Logs - Never deployed service', () => {
    it('says at once that the service was never deployed', () => {
      mockUseDeploymentStatus.mockReturnValue({ data: { state: StateEnum.READY, execution_id: 'exec-123' } })

      renderPlaceholder()

      expect(screen.getByText("This service hasn't been deployed yet")).toBeInTheDocument()
      expect(screen.getByText('Deploy it to see its live logs here.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Deploy' })).toBeInTheDocument()
      expect(screen.queryByText('Service logs are loading…')).not.toBeInTheDocument()
    })
  })

  describe('Live Logs - Stopped deployment with pods still running', () => {
    it('keeps the loader, then the previous message', () => {
      mockUseDeploymentStatus.mockReturnValue({ data: { state: StateEnum.STOPPED, execution_id: 'exec-456' } })

      renderPlaceholder()

      expect(screen.getByText('Service logs are loading…')).toBeInTheDocument()

      act(() => {
        jest.advanceTimersByTime(4000)
      })

      expect(screen.getByText('No service logs available for my-app')).toBeInTheDocument()
      expect(screen.queryByText('This service is stopped')).not.toBeInTheDocument()
    })
  })

  describe('History Logs - Ready/Stopped State', () => {
    it.each([StateEnum.READY, StateEnum.STOPPED])('keeps the previous message for a %s service', (state) => {
      mockUseDeploymentStatus.mockReturnValue({ data: { state, execution_id: 'exec-123' } })

      renderPlaceholder({ type: 'history', isServiceStopped: state === StateEnum.STOPPED })

      act(() => {
        jest.advanceTimersByTime(4000)
      })

      expect(screen.getByText('No service logs available for my-app')).toBeInTheDocument()
      expect(screen.getByText('Please check if the service is up and running')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: /Go to latest deployment/ })).toBeInTheDocument()
    })
  })

  describe('History Logs', () => {
    it('shows loader when not fetched', () => {
      mockUseDeploymentStatus.mockReturnValue({
        data: { state: StateEnum.READY, execution_id: 'exec-123' },
      })

      renderWithProviders(
        <ServiceLogsPlaceholder
          environment={environmentMock}
          type="history"
          serviceName="my-app"
          databaseMode={DatabaseModeEnum.CONTAINER}
          itemsLength={0}
          isFetched={false}
        />
      )

      expect(screen.getByText('Service logs are loading…')).toBeInTheDocument()
    })

    it('shows no logs message when fetched and loading timeout passed', async () => {
      mockUseDeploymentStatus.mockReturnValue({
        data: { state: StateEnum.DEPLOYING, execution_id: 'exec-123' },
      })

      renderWithProviders(
        <ServiceLogsPlaceholder
          environment={environmentMock}
          type="history"
          serviceName="my-app"
          databaseMode={DatabaseModeEnum.CONTAINER}
          itemsLength={5}
          isFetched={true}
        />
      )

      act(() => {
        jest.advanceTimersByTime(4000)
      })

      await waitFor(() => {
        expect(screen.getByText('No logs are available for your service my-app')).toBeInTheDocument()
      })
    })
  })

  describe('LoaderPlaceholder when not fetched', () => {
    it('renders LoaderPlaceholder when isFetched is false', () => {
      mockUseDeploymentStatus.mockReturnValue({
        data: { state: StateEnum.DEPLOYED, execution_id: 'exec-123' },
      })

      renderWithProviders(
        <ServiceLogsPlaceholder
          environment={environmentMock}
          type="live"
          serviceName="my-app"
          databaseMode={DatabaseModeEnum.CONTAINER}
          itemsLength={0}
          isFetched={false}
        />
      )

      expect(screen.getByText('Service logs are loading…')).toBeInTheDocument()
    })
  })
})
