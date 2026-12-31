import { type ReactNode } from 'react'
import { StageStatusChip } from '@qovery/shared/ui'
import { renderWithProviders, screen, within } from '@qovery/shared/util-tests'
import { EnvironmentDeploymentList } from './environment-deployment-list'

const mockEnvironment = {
  id: 'env-123',
  name: 'test-env',
  organization: { id: 'org-123' },
  project: { id: 'proj-123' },
  mode: 'DEVELOPMENT',
}

const defaultDeploymentHistory = [
  {
    identifier: {
      execution_id: 'exec-123',
    },
    status: 'DEPLOYED',
    action_status: 'SUCCESS',
    trigger_action: 'DEPLOY',
    total_duration: 'PT60M',
    stages: [
      {
        name: 'build',
        status: 'SUCCESS',
        duration: 'PT60M',
        services: [
          {
            identifier: {
              name: 'web-service',
              service_id: 'service-123',
              execution_id: 'exec-123',
              service_type: 'APPLICATION',
            },
            status_details: {
              status: 'SUCCESS',
            },
            total_duration: 'PT60M',
            auditing_data: {
              created_at: '2024-01-30T12:00:00Z',
              updated_at: '2024-01-30T12:01:00Z',
              origin: 'CONSOLE',
              triggered_by: 'User',
            },
          },
        ],
      },
    ],
    auditing_data: {
      created_at: '2024-01-30T12:00:00Z',
      updated_at: '2024-01-30T12:01:00Z',
      origin: 'CONSOLE',
      triggered_by: 'User',
    },
  },
]

const defaultDeploymentQueue = [
  {
    trigger_action: 'DEPLOY',
    stages: [
      {
        status: 'QUEUED',
        services: [
          {
            identifier: {
              name: 'api-service',
              service_id: 'service-456',
              service_type: 'APPLICATION',
            },
          },
        ],
      },
    ],
    auditing_data: {
      created_at: '2024-01-30T12:02:00Z',
      origin: 'CONSOLE',
      triggered_by: 'User',
    },
  },
]

let mockDeploymentHistory = defaultDeploymentHistory
let mockDeploymentQueue = defaultDeploymentQueue
const mockNavigate = jest.fn()

jest.mock('../hooks/use-environment/use-environment', () => ({
  useEnvironment: () => ({
    data: mockEnvironment,
    isFetched: true,
  }),
}))

jest.mock('../hooks/use-deployment-history/use-deployment-history', () => ({
  useDeploymentHistory: () => ({
    data: mockDeploymentHistory,
    isFetched: true,
  }),
}))

jest.mock('../hooks/use-deployment-queue/use-deployment-queue', () => ({
  useDeploymentQueue: () => ({
    data: mockDeploymentQueue,
    isFetched: true,
  }),
}))

jest.mock('@tanstack/react-router', () => {
  return {
    ...jest.requireActual('@tanstack/react-router'),
    useParams: () => ({ organizationId: '1' }),
    useNavigate: () => mockNavigate,
    useLocation: () => ({ pathname: '/', search: '' }),
    useRouter: () => ({
      buildLocation: () => ({ href: '/' }),
    }),
    Link: ({ children, ...props }: { children?: ReactNode; [key: string]: unknown }) => <a {...props}>{children}</a>,
  }
})

describe('EnvironmentDeploymentList', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockDeploymentHistory = defaultDeploymentHistory
    mockDeploymentQueue = defaultDeploymentQueue
  })

  it('should render columns and deployment data', async () => {
    renderWithProviders(<EnvironmentDeploymentList />)

    expect(screen.getByText('Date')).toBeInTheDocument()
    expect(screen.getByText('Status')).toBeInTheDocument()
    expect(screen.getByText('Pipeline')).toBeInTheDocument()
    expect(screen.getByText('Duration')).toBeInTheDocument()
    expect(screen.getByText('Trigger by')).toBeInTheDocument()

    expect(screen.getByText('exec-123')).toBeInTheDocument()
    expect(screen.getByText(/30 Jan, \d{2}:00/)).toBeInTheDocument()
    expect(screen.queryByText(/30 Jan, \d{2}:00 [AP]M/)).not.toBeInTheDocument()
    expect(screen.getAllByText('Deploy')[0]).toBeInTheDocument()
    expect(screen.getAllByText('User')[0]).toBeInTheDocument()
  })

  it('shows a dashed queued status and keeps the clocks on the pipeline stage and deployment menu', () => {
    renderWithProviders(<EnvironmentDeploymentList />)

    const queuedRow = screen.getByRole('row', { name: /In queue/ })
    const [dateCell, statusCell, pipelineCell] = within(queuedRow).getAllByRole('cell')
    const menu = within(dateCell).getByRole('button', { name: 'Manage Deployment' })
    const stage = within(pipelineCell).getByRole('button')
    const { container: queuedStage } = renderWithProviders(<StageStatusChip status="QUEUED" />)

    expect(statusCell.querySelector('.fa-regular.fa-circle-dashed')).toBeInTheDocument()
    expect(stage.querySelector('svg')).toBeInTheDocument()
    expect(stage.firstElementChild).toEqual(queuedStage.firstElementChild)
    expect(menu.querySelector('.fa-clock')).toBeInTheDocument()
  })

  it('should navigate to deployment details when clicking a deployment row', async () => {
    const { userEvent } = renderWithProviders(<EnvironmentDeploymentList />)

    await userEvent.click(screen.getByText('exec-123'))

    expect(mockNavigate).toHaveBeenCalledWith({
      to: '/organization/$organizationId/project/$projectId/environment/$environmentId/deployment/$deploymentId',
      params: {
        organizationId: 'org-123',
        projectId: 'proj-123',
        environmentId: 'env-123',
        deploymentId: 'exec-123',
      },
    })
  })

  it('should render empty state when no deployment data is available', async () => {
    mockDeploymentHistory = []
    mockDeploymentQueue = []

    renderWithProviders(<EnvironmentDeploymentList />)

    expect(screen.getByText('No deployment started')).toBeInTheDocument()
    expect(screen.getByText('Manage the deployments from the overview tab')).toBeInTheDocument()
  })
})
