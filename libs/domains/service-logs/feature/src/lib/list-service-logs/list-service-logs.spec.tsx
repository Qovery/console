import { type Cluster, ClustersApi, type Environment } from 'qovery-typescript-axios'
import { type ReactNode } from 'react'
import { type NormalizedServiceLog } from '@qovery/domains/service-logs/data-access'
import { applicationFactoryMock } from '@qovery/shared/factories'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import ListServiceLogs from './list-service-logs'

let mockService: unknown = applicationFactoryMock(1)[0]

jest.mock('@qovery/domains/services/feature', () => ({
  ...jest.requireActual('@qovery/domains/services/feature'),
  useService: () => ({ data: mockService }),
  useRunningStatus: () => ({ data: { pods: [] } }),
  useLinks: () => ({ data: [] }),
  useDeploymentStatus: () => ({ data: { state: 'DEPLOYED' } }),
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
  level: 'INFO',
}

jest.mock('../hooks/use-service-live-logs/use-service-live-logs', () => ({
  useServiceLiveLogs: ({ enabled }: { enabled?: boolean }) => ({
    data: enabled ? [liveLog] : [],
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

jest.mock('@tanstack/react-router', () => {
  const mockParams = { organizationId: '000', projectId: '111', environmentId: '222', serviceId: '333' }
  return {
    ...jest.requireActual('@tanstack/react-router'),
    getRouteApi: () => ({
      useParams: () => mockParams,
      useSearch: () => mockSearch,
    }),
    useSearch: () => mockSearch,
    useNavigate: () => jest.fn(),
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

const renderList = ({ observe }: { observe: boolean }) =>
  renderWithProviders(
    <ListServiceLogs
      environment={environment}
      serviceStatus={{ id: 'status-1', state: 'DEPLOYED', execution_id: 'exec-1' } as never}
      cluster={clusterWithObserve(observe)}
    />
  )

describe('ListServiceLogs', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    getClusterLogs.mockResolvedValue({ data: { response: '{"data":{"result":[]}}' } } as never)
    Object.keys(mockSearch).forEach((key) => delete mockSearch[key])
    mockService = applicationFactoryMock(1)[0]
  })

  afterAll(() => {
    getClusterLogs.mockRestore()
  })

  it('should render successfully', () => {
    const { baseElement } = renderList({ observe: true })
    expect(baseElement).toBeTruthy()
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
  })
})
