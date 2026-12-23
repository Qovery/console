import { act } from '@testing-library/react'
import { type ReactNode } from 'react'
import { containerFactoryMock, gitContainerFactoryMock } from '@qovery/shared/factories'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { ServiceLastDeployment } from './service-last-deployment'

const mockUseDeploymentHistory = jest.fn()
const mockLastCommit = jest.fn()
const mockDeployAgenticWorkflow = jest.fn()
const mockDeployService = jest.fn()
let mockServiceStack: { stack?: { id: string; name: string }; mayBeStackPart: boolean } = { mayBeStackPart: false }

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-1', projectId: 'proj-1', environmentId: 'env-1' }),
}))

jest.mock('../../hooks/use-deployment-history/use-deployment-history', () => ({
  useDeploymentHistory: (params: unknown) => mockUseDeploymentHistory(params),
}))

jest.mock('../../hooks/use-deploy-agentic-workflow/use-deploy-agentic-workflow', () => ({
  useDeployAgenticWorkflow: () => ({ mutate: mockDeployAgenticWorkflow, isLoading: false }),
}))

jest.mock('../../hooks/use-service-stack/use-service-stack', () => ({
  useServiceStack: () => mockServiceStack,
}))

jest.mock('../../hooks/use-deploy-service/use-deploy-service', () => ({
  useDeployService: () => ({ mutate: mockDeployService }),
}))

jest.mock('../../last-commit/last-commit', () => ({
  LastCommit: (props: unknown) => {
    mockLastCommit(props)
    return <button type="button">mock-last-commit</button>
  },
}))

jest.mock('../../last-commit-author/last-commit-author', () => ({
  LastCommitAuthor: () => <span>mock-last-commit-author</span>,
}))

jest.mock('@qovery/shared/util-dates', () => ({
  ...jest.requireActual('@qovery/shared/util-dates'),
  dateUTCString: () => 'mocked-date',
  timeAgo: () => 'mocked-time',
}))

jest.mock('@qovery/shared/ui', () => ({
  ...jest.requireActual('@qovery/shared/ui'),
  Link: ({ children, ...props }: { children?: ReactNode; [key: string]: unknown }) => <a {...props}>{children}</a>,
}))

const baseDeployment = {
  identifier: {
    execution_id: 'exec-123',
    service_id: 'service-123',
    service_type: 'APPLICATION',
    name: 'my-app',
  },
  auditing_data: {
    created_at: '2025-01-23T08:55:20.092474Z',
    updated_at: '2025-01-23T08:55:42.898794Z',
    origin: 'CONSOLE',
    triggered_by: 'John Doe',
  },
  status: 'SUCCESS',
  status_details: {
    action: 'DEPLOY',
    status: 'SUCCESS',
    sub_action: 'NONE',
  },
  details: {
    image_name: 'my-image',
    tag: 'v1.2.3',
  },
  icon_uri: 'app://qovery-console/application',
  total_duration: 'PT16.503S',
}

const serviceWithGitRepository = {
  id: 'service-123',
  name: 'my-app',
  serviceType: 'APPLICATION',
  environment: { id: 'env-1' },
  git_repository: {
    provider: 'GITHUB',
    owner: 'qovery',
    url: 'https://github.com/Qovery/console',
    name: 'Qovery/console',
    branch: 'main',
    root_path: '/',
  },
}

describe('ServiceLastDeployment', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockServiceStack = { mayBeStackPart: false }
  })

  it('renders an empty state and deploys the service when no deployment exists', async () => {
    mockUseDeploymentHistory.mockReturnValue({
      data: [],
      isFetched: true,
    })

    const { userEvent } = renderWithProviders(
      <ServiceLastDeployment serviceId="service-123" serviceType="APPLICATION" />
    )

    const emptyState = screen.getByText('Service has never been deployed').closest('.rounded-lg')

    expect(screen.getByText('Service has never been deployed')).toBeInTheDocument()
    expect(screen.getByText('Deploy the service first')).toBeInTheDocument()
    expect(emptyState).toHaveClass('px-4', 'py-4')
    expect(emptyState).not.toHaveClass('h-56')
    await userEvent.click(screen.getByRole('button', { name: /deploy now/i }))

    expect(mockDeployService).toHaveBeenCalledWith({ serviceId: 'service-123', serviceType: 'APPLICATION' })
    expect(mockDeployAgenticWorkflow).not.toHaveBeenCalled()
  })

  it('renders service type name in description when service has service_type', () => {
    mockUseDeploymentHistory.mockReturnValue({
      data: [],
      isFetched: true,
    })

    renderWithProviders(
      <ServiceLastDeployment
        serviceId="service-123"
        serviceType="HELM"
        service={{ id: 'service-123', name: 'my-helm', service_type: 'HELM' } as never}
      />
    )

    expect(screen.getByText('Helm has never been deployed')).toBeInTheDocument()
    expect(screen.getByText('Deploy the helm first')).toBeInTheDocument()
  })

  it('renders an agent task specific empty state and triggers the agent task on click', async () => {
    mockUseDeploymentHistory.mockReturnValue({
      data: [],
      isFetched: true,
    })

    const { userEvent } = renderWithProviders(
      <ServiceLastDeployment
        serviceId="workflow-123"
        serviceType="AGENTIC_WORKFLOW"
        service={{ id: 'workflow-123', name: 'my-agent', service_type: 'AGENTIC_WORKFLOW' } as never}
      />
    )

    expect(screen.getByText('This agent task has never been executed')).toBeInTheDocument()
    expect(screen.getByText('Run the agent task first')).toBeInTheDocument()

    const runButton = screen.getByRole('button', { name: /run now/i })
    expect(runButton).toBeInTheDocument()

    await userEvent.click(runButton)

    expect(mockDeployAgenticWorkflow).toHaveBeenCalledWith({ agenticWorkflowId: 'workflow-123' })
    expect(mockDeployService).not.toHaveBeenCalled()
  })

  it('does not offer a deployment diagnostic for a failed agent task execution', () => {
    mockUseDeploymentHistory.mockReturnValue({
      data: [
        {
          ...baseDeployment,
          status_details: { ...baseDeployment.status_details, status: 'ERROR' },
        },
      ],
      isFetched: true,
    })

    renderWithProviders(
      <ServiceLastDeployment
        serviceId="workflow-123"
        serviceType="AGENTIC_WORKFLOW"
        service={
          {
            id: 'workflow-123',
            name: 'my-agent',
            serviceType: 'AGENTIC_WORKFLOW',
            service_type: 'AGENTIC_WORKFLOW',
          } as never
        }
      />
    )

    expect(screen.queryByText(/deployment error/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /launch diagnostic/i })).not.toBeInTheDocument()
  })

  it('renders the image tag version pill when deployment details contains an image tag', () => {
    mockUseDeploymentHistory.mockReturnValue({
      data: [baseDeployment],
      isFetched: true,
    })

    renderWithProviders(<ServiceLastDeployment serviceId="service-123" serviceType="APPLICATION" />)

    expect(screen.getByRole('button', { name: 'v1.2.3' })).toBeInTheDocument()
  })

  it('prevents the deployment link navigation when clicking the version pill', () => {
    mockUseDeploymentHistory.mockReturnValue({
      data: [baseDeployment],
      isFetched: true,
    })

    renderWithProviders(<ServiceLastDeployment serviceId="service-123" serviceType="APPLICATION" />)

    const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true })

    act(() => {
      screen.getByRole('button', { name: 'v1.2.3' }).dispatchEvent(clickEvent)
    })

    expect(clickEvent.defaultPrevented).toBe(true)
  })

  it('renders commit block when service has a git repository', () => {
    mockUseDeploymentHistory.mockReturnValue({
      data: [baseDeployment],
      isFetched: true,
    })

    renderWithProviders(
      <ServiceLastDeployment
        serviceId="service-123"
        serviceType="APPLICATION"
        service={serviceWithGitRepository as never}
      />
    )

    expect(screen.getByText('mock-last-commit')).toBeInTheDocument()
    expect(screen.getByText('mock-last-commit-author')).toBeInTheDocument()
    expect(screen.getByText('mocked-time ago')).toBeInTheDocument()
    expect(screen.queryByText(/Running since/i)).not.toBeInTheDocument()
    expect(mockLastCommit).toHaveBeenCalledWith(expect.objectContaining({ showDeployFromAnotherVersionButton: false }))
  })

  it('renders the image tag of the last deployment for an image container', () => {
    mockUseDeploymentHistory.mockReturnValue({
      data: [baseDeployment],
      isFetched: true,
    })

    renderWithProviders(
      <ServiceLastDeployment serviceId="service-123" serviceType="CONTAINER" service={containerFactoryMock(1)[0]} />
    )

    expect(screen.getByRole('button', { name: 'v1.2.3' })).toBeInTheDocument()
    expect(mockLastCommit).not.toHaveBeenCalled()
  })

  it('renders the commit and author of a Git container like a Git application', () => {
    mockUseDeploymentHistory.mockReturnValue({
      data: [baseDeployment],
      isFetched: true,
    })
    const container = gitContainerFactoryMock(1)[0]

    renderWithProviders(<ServiceLastDeployment serviceId="service-123" serviceType="CONTAINER" service={container} />)

    expect(screen.getByText('mock-last-commit')).toBeInTheDocument()
    expect(screen.getByText('mock-last-commit-author')).toBeInTheDocument()
    expect(mockLastCommit).toHaveBeenCalledWith(
      expect.objectContaining({ service: container, showDeployFromAnotherVersionButton: false })
    )
  })

  it('renders the last deployment version of a Git container that has no deployed commit yet', () => {
    mockUseDeploymentHistory.mockReturnValue({
      data: [baseDeployment],
      isFetched: true,
    })
    const notYetBuiltContainer = {
      ...gitContainerFactoryMock(1)[0],
      source: {
        git_repository: {
          provider: 'GITHUB' as const,
          owner: 'qovery',
          name: 'qovery/console',
          url: 'https://github.com/qovery/console.git',
          branch: 'main',
          root_path: '/',
          dockerfile_path: 'Dockerfile',
        },
      },
    }

    renderWithProviders(
      <ServiceLastDeployment serviceId="service-123" serviceType="CONTAINER" service={notYetBuiltContainer} />
    )

    expect(screen.getByRole('button', { name: 'v1.2.3' })).toBeInTheDocument()
    expect(screen.queryByText('mocked-time ago')).not.toBeInTheDocument()
    expect(mockLastCommit).not.toHaveBeenCalled()
  })

  it('prevents the deployment link navigation when clicking the last commit button', () => {
    mockUseDeploymentHistory.mockReturnValue({
      data: [baseDeployment],
      isFetched: true,
    })

    renderWithProviders(
      <ServiceLastDeployment
        serviceId="service-123"
        serviceType="APPLICATION"
        service={serviceWithGitRepository as never}
      />
    )

    const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true })

    act(() => {
      screen.getByRole('button', { name: 'mock-last-commit' }).dispatchEvent(clickEvent)
    })

    expect(clickEvent.defaultPrevented).toBe(true)
  })

  it('renders a live relative time when the deployment is ongoing', () => {
    mockUseDeploymentHistory.mockReturnValue({
      data: [
        {
          ...baseDeployment,
          status_details: {
            ...baseDeployment.status_details,
            status: 'ONGOING',
          },
        },
      ],
      isFetched: true,
    })

    renderWithProviders(
      <ServiceLastDeployment
        serviceId="service-123"
        serviceType="APPLICATION"
        service={serviceWithGitRepository as never}
      />
    )

    expect(screen.getByText('mocked-time ago')).toBeInTheDocument()
  })

  it('renders the AI diagnostic panel only when the last deployment failed', () => {
    mockUseDeploymentHistory.mockReturnValue({
      data: [
        {
          ...baseDeployment,
          status: 'ERROR',
          status_details: {
            ...baseDeployment.status_details,
            status: 'ERROR',
          },
        },
      ],
      isFetched: true,
    })

    renderWithProviders(<ServiceLastDeployment serviceId="service-123" serviceType="APPLICATION" />)

    expect(
      screen.getByText('AI Copilot identified likely causes and fixes for this deployment error')
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /launch diagnostic/i })).toBeInTheDocument()
  })

  it.each([
    { action: 'DEPLOY', subAction: 'NONE', label: 'Deploy' },
    { action: 'STOP', subAction: 'NONE', label: 'Stop' },
    { action: 'RESTART', subAction: 'NONE', label: 'Restart' },
    { action: 'DELETE', subAction: 'NONE', label: 'Delete' },
    { action: 'DEPLOY', subAction: 'TERRAFORM_DESTROY', label: 'Destroy' },
  ])('renders "$label" for action $action and sub action $subAction', ({ action, subAction, label }) => {
    mockUseDeploymentHistory.mockReturnValue({
      data: [
        {
          ...baseDeployment,
          status_details: { ...baseDeployment.status_details, action, sub_action: subAction },
        },
      ],
      isFetched: true,
    })

    renderWithProviders(<ServiceLastDeployment serviceId="service-123" serviceType="APPLICATION" />)

    expect(screen.getByText(label)).toBeInTheDocument()
  })

  it('falls back to "Deploy" when the deployment has no action', () => {
    mockUseDeploymentHistory.mockReturnValue({
      data: [{ ...baseDeployment, status_details: { status: 'SUCCESS' } }],
      isFetched: true,
    })

    renderWithProviders(<ServiceLastDeployment serviceId="service-123" serviceType="APPLICATION" />)

    expect(screen.getByText('Deploy')).toBeInTheDocument()
  })

  it('sends a part of a stack that never ran to its stack, with no deploy of its own', () => {
    mockServiceStack = { stack: { id: 'website-id', name: 'Qovery Website' }, mayBeStackPart: true }
    mockUseDeploymentHistory.mockReturnValue({ data: [], isFetched: true })

    renderWithProviders(
      <ServiceLastDeployment
        serviceId="bucket-id"
        serviceType="TERRAFORM"
        service={{ id: 'bucket-id', name: 'qovery-website-bucket', service_type: 'TERRAFORM' } as never}
      />
    )

    expect(screen.getByText('Terraform has never been deployed')).toBeInTheDocument()
    expect(screen.getByText('Deploy Qovery Website first')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /deploy now/i })).not.toBeInTheDocument()
  })

  it("offers no deploy of its own to a blueprint service while the stacks can't be read", () => {
    mockServiceStack = { mayBeStackPart: true }
    mockUseDeploymentHistory.mockReturnValue({ data: [], isFetched: true })

    renderWithProviders(
      <ServiceLastDeployment
        serviceId="bucket-id"
        serviceType="TERRAFORM"
        service={{ id: 'bucket-id', name: 'qovery-website-bucket', service_type: 'TERRAFORM' } as never}
      />
    )

    expect(screen.getByText('Deploy the terraform first')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /deploy now/i })).not.toBeInTheDocument()
  })
})
