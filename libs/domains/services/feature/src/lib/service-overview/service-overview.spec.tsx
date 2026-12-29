import { DatabaseModeEnum } from 'qovery-typescript-axios'
import { type ReactNode } from 'react'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { ServiceOverview } from './service-overview'

const mockUseService = jest.fn()
const mockUseRunningStatus = jest.fn()
let mockServiceStack: {
  stack?: { id: string; name: string; site?: object; members?: { service_id: string; tag: string }[] }
  mayBeStackPart: boolean
} = { mayBeStackPart: false }

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ environmentId: 'env-1', serviceId: 'service-1' }),
}))

jest.mock('@qovery/shared/ui', () => ({
  ...jest.requireActual('@qovery/shared/ui'),
  Heading: ({ children }: { children?: ReactNode }) => <h2>{children}</h2>,
  Section: ({ children }: { children?: ReactNode }) => <section>{children}</section>,
  Link: ({ children }: { children?: ReactNode }) => <a href="https://qovery.com">{children}</a>,
  Icon: () => <span>icon</span>,
  Navbar: {
    Root: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
    Item: ({
      children,
      href,
      onClick,
    }: {
      children?: ReactNode
      href?: string
      onClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void
    }) => (
      <a href={href} onClick={onClick}>
        {children}
      </a>
    ),
  },
}))

jest.mock('../hooks/use-service/use-service', () => ({
  useService: () => mockUseService(),
}))

jest.mock('../hooks/use-service-stack/use-service-stack', () => ({
  useServiceStack: () => mockServiceStack,
}))

jest.mock('../hooks/use-running-status/use-running-status', () => ({
  useRunningStatus: () => mockUseRunningStatus(),
}))

jest.mock('./service-header/service-header', () => ({
  ServiceHeader: ({ service }: { service: { icon_uri?: string } }) => (
    <div data-icon={service.icon_uri}>service-header</div>
  ),
}))

jest.mock('./instance-metrics/instance-metrics', () => ({
  InstanceMetrics: () => <div>instance-metrics</div>,
}))

jest.mock('./service-instance/service-instance', () => ({
  ServiceInstance: () => <div>service-instance</div>,
}))

jest.mock('./service-last-deployment/service-last-deployment', () => ({
  ServiceLastDeployment: () => <div>service-last-deployment</div>,
}))

jest.mock('../agentic-workflow-runs/agentic-workflow-runs', () => ({
  AgenticWorkflowLastRun: () => <div>agentic-workflow-last-run</div>,
}))

jest.mock('../keda/scaled-object-status/scaled-object-status', () => ({
  ScaledObjectStatus: () => <div>scaled-object-status</div>,
}))

jest.mock('../need-redeploy-flag/need-redeploy-flag', () => ({
  NeedRedeployFlag: () => <div>need-redeploy-flag</div>,
}))

const mockRecentActivitySection = jest.fn()
jest.mock('@qovery/domains/audit-logs/feature', () => ({
  RecentActivitySection: (props: unknown) => {
    mockRecentActivitySection(props)
    return <div>recent-activity</div>
  },
}))

jest.mock('@qovery/domains/variables/feature', () => ({
  OutputVariables: () => <div>output-variables</div>,
}))

describe('ServiceOverview', () => {
  const environment = {
    id: 'env-1',
    organization: { id: 'org-1' },
    project: { id: 'project-1' },
  } as never

  beforeEach(() => {
    jest.clearAllMocks()
    mockUseRunningStatus.mockReturnValue({ data: null })
    mockServiceStack = { mayBeStackPart: false }
  })

  it('renders nothing when service is missing', () => {
    mockUseService.mockReturnValue({ data: undefined })

    renderWithProviders(<ServiceOverview environment={environment} />)

    expect(screen.queryByText('service-header')).not.toBeInTheDocument()
  })

  it('renders service instance block for managed database', () => {
    mockUseService.mockReturnValue({
      data: { id: 'service-db-1', serviceType: 'DATABASE', mode: DatabaseModeEnum.MANAGED },
    })

    renderWithProviders(<ServiceOverview environment={environment} />)

    expect(screen.getByText('service-instance')).toBeInTheDocument()
  })

  it('renders terraform resources section and hides service instances block', async () => {
    mockUseService.mockReturnValue({
      data: { id: 'service-tf-1', serviceType: 'TERRAFORM', autoscaling: { mode: 'FIXED' } },
    })

    const { userEvent } = renderWithProviders(
      <ServiceOverview environment={environment} terraformResourcesSection={<div>terraform-resources</div>} />
    )

    expect(screen.getByText('output-variables')).toBeInTheDocument()
    expect(screen.queryByText('terraform-resources')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: /infrastructure resources/i }))
    expect(screen.getByText('terraform-resources')).toBeInTheDocument()
    expect(screen.queryByText('service-instance')).not.toBeInTheDocument()
  })

  it('renders scaled object block for keda autoscaling', () => {
    mockUseService.mockReturnValue({
      data: { id: 'service-app-keda', serviceType: 'APPLICATION', autoscaling: { mode: 'KEDA' } },
    })
    mockUseRunningStatus.mockReturnValue({
      data: { scaled_object: { name: 'app-keda-so' } },
    })

    renderWithProviders(<ServiceOverview environment={environment} />)

    expect(screen.getByText('Scaled Object (KEDA)')).toBeInTheDocument()
    expect(screen.getByText('scaled-object-status')).toBeInTheDocument()
  })

  it('renders ArgoCD overview without Qovery runtime sections', () => {
    mockUseService.mockReturnValue({
      data: {
        id: 'argocd-service-1',
        service_type: 'ARGOCD_APP',
        serviceType: 'ARGOCD_APP',
        autoscaling: { mode: 'FIXED' },
      },
    })

    renderWithProviders(<ServiceOverview environment={environment} />)

    expect(screen.getByText('service-header')).toBeInTheDocument()
    expect(screen.getByText('instance-metrics')).toBeInTheDocument()
    expect(screen.queryByText('need-redeploy-flag')).not.toBeInTheDocument()
    expect(screen.queryByText('service-last-deployment')).not.toBeInTheDocument()
    expect(screen.queryByText('service-instance')).not.toBeInTheDocument()
    expect(screen.queryByText('recent-activity')).not.toBeInTheDocument()
  })

  it.each(['APPLICATION', 'DATABASE', 'TERRAFORM', 'AGENTIC_WORKFLOW'])(
    'renders the recent activity of the %s service',
    (serviceType) => {
      mockUseService.mockReturnValue({
        data: {
          id: 'service-1',
          serviceType,
          autoscaling: { mode: 'FIXED' },
          webhook: { url: 'https://example.com/webhook' },
        },
      })

      renderWithProviders(<ServiceOverview environment={environment} />)

      expect(screen.getByText('recent-activity')).toBeInTheDocument()
      expect(mockRecentActivitySection).toHaveBeenCalledWith({
        scope: { type: 'service', projectId: 'project-1', environmentId: 'env-1', serviceId: 'service-1' },
      })
    }
  )

  it('renders the instances block for an agentic workflow', () => {
    mockUseService.mockReturnValue({
      data: {
        id: 'workflow-1',
        service_type: 'AGENTIC_WORKFLOW',
        serviceType: 'AGENTIC_WORKFLOW',
        webhook: { url: 'https://api.qovery.com/agentic-workflow/webhook-1' },
      },
    })

    renderWithProviders(<ServiceOverview environment={environment} />)

    expect(screen.getByText('service-instance')).toBeInTheDocument()
    expect(screen.getByText('Webhook')).toBeInTheDocument()
    expect(screen.getByLabelText('Webhook URL')).toHaveValue('https://api.qovery.com/agentic-workflow/webhook-1')
    expect(screen.getByRole('heading', { name: 'Last run' })).toBeInTheDocument()
    expect(screen.getByText('See all runs')).toBeInTheDocument()
    expect(screen.getByText('agentic-workflow-last-run')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Last deployment' })).toBeInTheDocument()
    expect(screen.getByText('service-last-deployment')).toBeInTheDocument()
    expect(
      screen
        .getByRole('heading', { name: 'Last deployment' })
        .compareDocumentPosition(screen.getByRole('heading', { name: 'Last run' })) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
  })

  it('renders the schedule instead of the webhook for a scheduled agentic workflow', () => {
    mockUseService.mockReturnValue({
      data: {
        id: 'workflow-1',
        service_type: 'AGENTIC_WORKFLOW',
        serviceType: 'AGENTIC_WORKFLOW',
        webhook: { url: 'https://api.qovery.com/agentic-workflow/webhook-1' },
        schedule: {
          cron_expression: '0 8 * * 1-5',
          timezone: 'Europe/Paris',
          next_run_at: '2026-09-14T06:00:00Z',
        },
      },
    })

    renderWithProviders(<ServiceOverview environment={environment} />)

    expect(screen.queryByText('Webhook')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Webhook URL')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Schedule' })).toBeInTheDocument()
    expect(screen.getByLabelText('Schedule')).toHaveValue('At 08:00 AM, Monday through Friday (Europe/Paris)')
  })

  it.each(['APPLICATION', 'CONTAINER', 'HELM', 'JOB'])('renders core overview blocks for %s service', (serviceType) => {
    mockUseService.mockReturnValue({
      data: {
        id: `service-${serviceType.toLowerCase()}`,
        serviceType,
        autoscaling: { mode: 'FIXED' },
        job_type: 'CRON',
      },
    })

    renderWithProviders(<ServiceOverview environment={environment} />)

    expect(screen.getByText('service-header')).toBeInTheDocument()
    expect(screen.getByText('need-redeploy-flag')).toBeInTheDocument()
    expect(screen.getByText('service-last-deployment')).toBeInTheDocument()
    expect(screen.getByText('service-instance')).toBeInTheDocument()
  })

  it('tells a part of a stack where it is deployed and deleted, and offers no deploy of its own', () => {
    mockServiceStack = {
      stack: {
        id: 'website-id',
        name: 'Qovery Website',
        site: {},
        members: [{ service_id: 'bucket-id', tag: 'AWS/s3/default/1.5.0' }],
      },
      mayBeStackPart: true,
    }
    mockUseService.mockReturnValue({
      data: {
        id: 'bucket-id',
        serviceType: 'TERRAFORM',
        icon_uri: 'app://qovery-console/react',
        autoscaling: { mode: 'FIXED' },
      },
    })

    renderWithProviders(<ServiceOverview environment={environment} />)

    expect(screen.getByText('service-header')).toHaveAttribute('data-icon', 'app://qovery-console/s3')
    expect(screen.getByText(/deploy and delete it from its stack/)).toHaveTextContent(
      'Part of Qovery Website: deploy and delete it from its stack.'
    )
    expect(screen.queryByText(/the list of stacks couldn't load/)).not.toBeInTheDocument()
    expect(screen.queryByText('need-redeploy-flag')).not.toBeInTheDocument()
  })

  it("says why a blueprint service has no deploy of its own while the stacks can't be read", () => {
    mockServiceStack = { mayBeStackPart: true }
    mockUseService.mockReturnValue({
      data: { id: 'bucket-id', serviceType: 'TERRAFORM', autoscaling: { mode: 'FIXED' }, blueprint_id: 'blueprint' },
    })

    renderWithProviders(<ServiceOverview environment={environment} />)

    expect(
      screen.getByText(
        "Deploy and delete are off for this service: the list of stacks couldn't load. Reload the page to try again."
      )
    ).toBeInTheDocument()
    expect(screen.queryByText('need-redeploy-flag')).not.toBeInTheDocument()
    expect(screen.queryByText(/deploy and delete it from its stack/)).not.toBeInTheDocument()
  })

  it('shows no stack notice on a Terraform service no stack claims', () => {
    mockUseService.mockReturnValue({
      data: { id: 'standalone-id', serviceType: 'TERRAFORM', autoscaling: { mode: 'FIXED' } },
    })

    renderWithProviders(<ServiceOverview environment={environment} />)

    expect(screen.queryByText(/deploy and delete it from its stack/)).not.toBeInTheDocument()
    expect(screen.queryByText(/the list of stacks couldn't load/)).not.toBeInTheDocument()
    expect(screen.getByText('need-redeploy-flag')).toBeInTheDocument()
  })
})
