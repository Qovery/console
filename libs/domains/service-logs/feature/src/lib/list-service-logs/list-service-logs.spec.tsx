import { subHours } from 'date-fns'
import { type Cluster, ClustersApi, type Environment } from 'qovery-typescript-axios'
import { type ReactNode, useState } from 'react'
import { type NormalizedServiceLog } from '@qovery/domains/service-logs/data-access'
import { applicationFactoryMock } from '@qovery/shared/factories'
import { act, renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import ListServiceLogs from './list-service-logs'

let mockService: unknown = applicationFactoryMock(1)[0]
let mockDeploymentState = 'DEPLOYED'
let mockRunningState: string | undefined
let mockHasLiveLogs = true
let mockLastDeploymentDate: string | undefined

jest.mock('@qovery/domains/services/feature', () => ({
  ...jest.requireActual('@qovery/domains/services/feature'),
  useService: () => ({ data: mockService }),
  useRunningStatus: () => ({ data: { pods: [], state: mockRunningState } }),
  useLinks: () => ({ data: [] }),
  useDeploymentStatus: () => ({
    data: { state: mockDeploymentState, last_deployment_date: mockLastDeploymentDate },
  }),
}))

jest.mock('@qovery/domains/observability/feature', () => ({
  EnableObservabilityButton: ({ source }: { source: string }) => (
    <button type="button" data-source={source}>
      Turn on Observe
    </button>
  ),
}))

const liveLog: NormalizedServiceLog = {
  timestamp: '1767175200000',
  message: 'GET /health 200 1ms',
  instance: 'app-x7k2p',
  container: 'app',
  level: 'info',
}

jest.mock('../hooks/use-service-live-logs/use-service-live-logs', () => ({
  useServiceLiveLogs: ({ enabled }: { enabled?: boolean }) => ({
    data: enabled && mockHasLiveLogs ? [liveLog] : [],
    isScrollPaused: false,
    setPauseLogs: jest.fn(),
    bufferedLogsCount: 0,
    isFetched: Boolean(enabled),
    isLoading: false,
  }),
}))

jest.mock('../hooks/use-service-levels/use-service-levels', () => ({
  useServiceLevels: () => ({ data: [], isFetched: true }),
}))
jest.mock('../hooks/use-service-instances/use-service-instances', () => ({
  useServiceInstances: () => ({ data: [], isFetched: true }),
}))
jest.mock('../hooks/use-service-deployment-id/use-service-deployment-id', () => ({
  useServiceDeploymentId: () => ({ data: [], isFetched: true }),
}))

window.HTMLElement.prototype.scroll = jest.fn()

const mockSearch: Record<string, unknown> = {}
const mockNavigate = jest.fn()

jest.mock('@tanstack/react-router', () => {
  const mockParams = { organizationId: '000', projectId: '111', environmentId: '222', serviceId: '333' }
  return {
    ...jest.requireActual('@tanstack/react-router'),
    getRouteApi: () => ({
      useParams: () => mockParams,
      useSearch: () => mockSearch,
    }),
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

const getClusterLogs = jest.spyOn(ClustersApi.prototype, 'getClusterLogs')

const historyQueryCalls = () => getClusterLogs.mock.calls.filter(([, path]) => path === '/loki/api/v1/query_range')

const environment = {
  id: 'env-1',
  cluster_id: 'cluster-1',
  organization: { id: 'org-1' },
  project: { id: 'proj-1' },
} as Environment

const clusterWithObserve = (enabled: boolean) =>
  ({
    id: 'cluster-1',
    name: 'cluster-1',
    organization: { id: 'org-1' },
    metrics_parameters: { enabled },
  }) as Cluster

const listElement = ({ observe }: { observe: boolean }) => (
  <ListServiceLogs
    environment={environment}
    serviceStatus={{ id: 'status-1', state: 'DEPLOYED', execution_id: 'exec-1' } as never}
    cluster={clusterWithObserve(observe)}
  />
)

const renderList = ({ observe }: { observe: boolean }) => renderWithProviders(listElement({ observe }))

// `rerender` remounts the tree through the providers wrapper, so re-render from inside it
function RefreshableList({ observe = false }: { observe?: boolean }) {
  const [, setRefreshCount] = useState(0)

  return (
    <>
      <button type="button" onClick={() => setRefreshCount((count) => count + 1)}>
        Refresh
      </button>
      {listElement({ observe })}
    </>
  )
}

describe('ListServiceLogs', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    getClusterLogs.mockResolvedValue({ data: { response: '{"data":{"result":[]}}' } } as never)
    Object.keys(mockSearch).forEach((key) => delete mockSearch[key])
    mockService = applicationFactoryMock(1)[0]
    mockDeploymentState = 'DEPLOYED'
    mockRunningState = undefined
    mockHasLiveLogs = true
    mockLastDeploymentDate = undefined
  })

  afterAll(() => {
    getClusterLogs.mockRestore()
  })

  it('should render successfully', () => {
    const { baseElement } = renderList({ observe: true })
    expect(baseElement).toBeTruthy()
  })

  describe('live mode without logs', () => {
    beforeEach(() => {
      mockHasLiveLogs = false
    })

    afterEach(() => {
      jest.useRealTimers()
    })

    it('should show the stopped state without past logs when Observe is off', () => {
      mockDeploymentState = 'STOPPED'
      mockLastDeploymentDate = subHours(new Date(), 2).toISOString()

      renderList({ observe: false })

      expect(screen.getByText('This service is stopped')).toBeInTheDocument()
      expect(screen.queryByText('View past logs')).not.toBeInTheDocument()
    })

    it('should give the stop date and past logs, with a still Live button, when Observe is on', () => {
      mockDeploymentState = 'STOPPED'
      mockLastDeploymentDate = subHours(new Date(), 2).toISOString()

      renderList({ observe: true })

      expect(screen.getByText(/It was stopped 2 hours ago/)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'View past logs' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /live/i }).querySelector('.animate-spin')).not.toBeInTheDocument()
    })

    it.each([
      ['STOPPED', 'STOPPED'],
      ['STOPPED', 'COMPLETED'],
      ['STOPPED', 'UNAVAILABLE'],
    ])('should call a %s service with running state %s stopped', (deploymentState, runningState) => {
      mockDeploymentState = deploymentState
      mockRunningState = runningState

      renderList({ observe: false })

      expect(screen.getByText('This service is stopped')).toBeInTheDocument()
    })

    it.each([
      ['STOPPED', 'RUNNING'],
      ['STOPPED', 'WARNING'],
      ['STOPPED', 'ERROR'],
      ['STOPPED', 'STARTING'],
      ['STOPPED', 'STOPPING'],
      ['DEPLOYING', undefined],
      ['DEPLOY_QUEUED', undefined],
      ['STOP_QUEUED', undefined],
      ['STOPPING', undefined],
    ])('should not call a %s service with running state %s stopped', (deploymentState, runningState) => {
      mockDeploymentState = deploymentState
      mockRunningState = runningState

      renderList({ observe: false })

      expect(screen.getByText('Service logs are loading…')).toBeInTheDocument()
      expect(screen.queryByText('This service is stopped')).not.toBeInTheDocument()
    })

    it.each([
      ['STOPPED', 'This service is stopped'],
      ['READY', "This service hasn't been deployed yet"],
    ])('should load again once a %s service is queued for deployment', async (deploymentState, title) => {
      jest.useFakeTimers()
      mockDeploymentState = deploymentState
      const { userEvent } = renderWithProviders(<RefreshableList />)
      expect(screen.getByText(title)).toBeInTheDocument()

      act(() => {
        jest.advanceTimersByTime(4000)
      })
      mockDeploymentState = 'DEPLOY_QUEUED'
      await userEvent.click(screen.getByRole('button', { name: 'Refresh' }))

      expect(screen.getByText('Service logs are loading…')).toBeInTheDocument()
    })
  })

  describe('without Observe', () => {
    it('should say log history requires Observe on a history URL, and never query history', async () => {
      Object.assign(mockSearch, {
        startDate: '2026-12-31T08:00:00.000Z',
        endDate: '2026-12-31T09:00:00.000Z',
      })

      renderList({ observe: false })

      expect(await screen.findByText('Log history requires Observe')).toBeInTheDocument()
      expect(historyQueryCalls()).toHaveLength(0)
    })

    it('should still render live log rows', async () => {
      Object.assign(mockSearch, { mode: 'live' })

      renderList({ observe: false })

      expect(await screen.findByText('GET /health 200 1ms')).toBeInTheDocument()
      expect(screen.queryByText('Log history requires Observe')).not.toBeInTheDocument()
    })

    it('should say log history requires Observe on a history URL without dates, and never query history', async () => {
      Object.assign(mockSearch, { mode: 'history' })

      renderList({ observe: false })

      expect(await screen.findByText('Log history requires Observe')).toBeInTheDocument()
      expect(
        screen.getByText(
          'Without Observe, you can only see live logs. Turn it on to filter by timeframe and go back up to 12 weeks.'
        )
      ).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Turn on Observe' })).toHaveAttribute('data-source', 'logs-placeholder')
      expect(screen.queryByText(/No logs found for your request/)).not.toBeInTheDocument()
      expect(historyQueryCalls()).toHaveLength(0)
    })

    it('should go back to live logs and keep the other filters', async () => {
      Object.assign(mockSearch, {
        startDate: '2026-12-31T08:00:00.000Z',
        endDate: '2026-12-31T09:00:00.000Z',
        mode: 'history',
        level: 'ERROR',
        instance: 'app-x7k2p',
      })

      const { userEvent } = renderList({ observe: false })

      await userEvent.click(await screen.findByRole('button', { name: 'Back to live logs' }))

      expect(mockNavigate).toHaveBeenCalledWith(
        expect.objectContaining({
          search: {
            startDate: undefined,
            endDate: undefined,
            mode: 'live',
            level: 'ERROR',
            instance: 'app-x7k2p',
          },
        })
      )
    })

    it('should keep the managed database placeholder on a history URL', async () => {
      mockService = { ...applicationFactoryMock(1)[0], serviceType: 'DATABASE', mode: 'MANAGED', name: 'my-db' }
      Object.assign(mockSearch, {
        startDate: '2026-12-31T08:00:00.000Z',
        endDate: '2026-12-31T09:00:00.000Z',
      })

      renderList({ observe: false })

      expect(await screen.findByText(/Managed databases are handled by your cloud provider/)).toBeInTheDocument()
      expect(screen.queryByText('Log history requires Observe')).not.toBeInTheDocument()
      expect(historyQueryCalls()).toHaveLength(0)
    })
  })

  describe('with Observe', () => {
    afterEach(() => {
      jest.useRealTimers()
    })

    it('should not load again in history mode once a stopped service is queued for deployment', async () => {
      jest.useFakeTimers()
      Object.assign(mockSearch, { mode: 'history' })
      mockDeploymentState = 'STOPPED'
      const { userEvent } = renderWithProviders(<RefreshableList observe />)

      // Waits for the history query, then the placeholder's 4 s loader
      expect(await screen.findByText(/No service logs available for/, undefined, { timeout: 5000 })).toBeInTheDocument()

      mockDeploymentState = 'DEPLOY_QUEUED'
      await userEvent.click(screen.getByRole('button', { name: 'Refresh' }))

      expect(screen.queryByText('Service logs are loading…')).not.toBeInTheDocument()
    })

    it('should query history on a history URL, as before', async () => {
      Object.assign(mockSearch, {
        startDate: '2026-12-31T08:00:00.000Z',
        endDate: '2026-12-31T09:00:00.000Z',
      })

      renderList({ observe: true })

      await waitFor(() => expect(historyQueryCalls().length).toBeGreaterThan(0))
      expect(historyQueryCalls()[0][0]).toBe('cluster-1')
      expect(screen.queryByText('Log history requires Observe')).not.toBeInTheDocument()
    })
  })
})
