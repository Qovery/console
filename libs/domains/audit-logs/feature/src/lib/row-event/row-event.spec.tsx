import {
  OrganizationEventOrigin,
  type OrganizationEventResponse,
  OrganizationEventSubTargetType,
  OrganizationEventTargetType,
  OrganizationEventType,
} from 'qovery-typescript-axios'
import { type ReactNode } from 'react'
import { eventsFactoryMock } from '@qovery/shared/factories'
import { dateFullFormat } from '@qovery/shared/util-dates'
import { upperCaseFirstLetter } from '@qovery/shared/util-js'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import RowEvent, { type RowEventProps } from './row-event'

const mockLink = jest.fn()
jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: '1' }),
  useNavigate: () => jest.fn(),
  useLocation: () => ({ pathname: '/', search: '' }),
  useRouter: () => ({
    buildLocation: () => ({ href: '/' }),
  }),
  Link: ({ children, ...props }: { children?: ReactNode; [key: string]: unknown }) => {
    mockLink(props)
    return (
      <a {...props} href={`${props.to}`}>
        {children}
      </a>
    )
  },
}))

const mockEvent: OrganizationEventResponse = eventsFactoryMock(1)[0]
const props: RowEventProps = {
  event: mockEvent,
  isPlaceholder: false,
  expanded: false,
  setExpanded: jest.fn(),
  columnsWidth: '',
}

describe('RowEvent', () => {
  it('should render successfully', () => {
    const { baseElement } = renderWithProviders(<RowEvent {...props} />)
    expect(baseElement).toBeTruthy()
  })

  it('should render 7 skeletons while loading', () => {
    renderWithProviders(<RowEvent {...props} isPlaceholder />)
    expect(screen.getAllByRole('generic', { busy: true })).toHaveLength(7)
  })

  it('should render 7 cells with good content', () => {
    renderWithProviders(<RowEvent {...props} />)

    screen.getByText(dateFullFormat(mockEvent.timestamp!))
    screen.getByTestId('tag')
    screen.getByText(upperCaseFirstLetter(mockEvent.target_type))
    screen.getByText(mockEvent.target_name!)
    screen.getByText(': ' + upperCaseFirstLetter(mockEvent.sub_target_type!)?.replace('_', ' '))
    screen.getByText(mockEvent.triggered_by!)
    screen.getByText(upperCaseFirstLetter(mockEvent.origin)!)
  })

  it('should show expanded panel on click', async () => {
    const { userEvent } = renderWithProviders(<RowEvent {...props} />)

    expect(screen.queryByTestId('expanded-panel')).not.toBeInTheDocument()
    const button = screen.getByTestId('row-event')

    await userEvent.click(button)
    expect(props.setExpanded).toHaveBeenCalledWith(true)
  })

  it('should render link for target', () => {
    renderWithProviders(<RowEvent {...props} />)
    const target = screen.getByText(props.event?.target_name || '')

    expect(target).toHaveAttribute('href', '/organization/1/settings')
  })

  it.each([
    OrganizationEventTargetType.APPLICATION,
    OrganizationEventTargetType.CONTAINER,
    OrganizationEventTargetType.JOB,
    OrganizationEventTargetType.HELM,
    OrganizationEventTargetType.TERRAFORM,
    OrganizationEventTargetType.DATABASE,
    OrganizationEventTargetType.AGENTIC_WORKFLOW,
  ])('should render unified service link for %s target', (targetType) => {
    renderWithProviders(
      <RowEvent
        {...props}
        event={{
          ...props.event,
          target_type: targetType,
          target_id: 'service-1',
          target_name: 'service-name',
          project_id: 'project-1',
          environment_id: 'environment-1',
        }}
      />
    )

    expect(screen.getByText('service-name')).toHaveAttribute(
      'href',
      '/organization/1/project/project-1/environment/environment-1/service/service-1/overview'
    )
  })

  it('should render an unsupported target type without crashing', () => {
    renderWithProviders(
      <RowEvent
        {...props}
        event={{
          ...props.event,
          target_type: 'NEW_TARGET_TYPE' as OrganizationEventTargetType,
          target_name: 'unsupported-target',
        }}
      />
    )

    expect(screen.getByText('unsupported-target')).not.toHaveAttribute('href')
  })

  it.each([OrganizationEventType.POLICY_FAILED, OrganizationEventType.ACCESS_DENIED])(
    'should render %s as a failed event',
    (eventType) => {
      renderWithProviders(<RowEvent {...props} event={{ ...props.event, event_type: eventType }} />)

      expect(screen.getByTestId('tag').querySelector('.text-negative')).toBeInTheDocument()
    }
  )

  it.each([
    [OrganizationEventType.OPERATOR_UPDATE, 'Operator Update', 'fa-rocket-launch'],
    [OrganizationEventType.MAINTENANCE_OPERATOR, 'Maintenance · Operator Update', 'fa-wrench'],
    [OrganizationEventType.TRIGGER_DEPLOY, 'Trigger Deploy', 'fa-rocket-launch'],
    [OrganizationEventType.MAINTENANCE, 'Maintenance', 'fa-wrench'],
  ])('should render %s with its label and icon', (eventType, label, iconClass) => {
    renderWithProviders(
      <RowEvent
        {...props}
        event={{
          ...props.event,
          event_type: eventType,
          target_type: OrganizationEventTargetType.CLUSTER,
          sub_target_type: null,
        }}
      />
    )

    expect(screen.getByTestId('tag')).toHaveTextContent(new RegExp(`^${label}$`))
    expect(screen.getByTestId('row-event').querySelector(`.${iconClass}`)).toBeInTheDocument()
  })

  it('should render Agent task for the agentic workflow target type', () => {
    renderWithProviders(
      <RowEvent
        {...props}
        event={{
          ...props.event,
          target_type: OrganizationEventTargetType.AGENTIC_WORKFLOW,
        }}
      />
    )

    expect(screen.getByText('Agent task')).toBeInTheDocument()
  })

  it.each([
    [OrganizationEventTargetType.ORGANIZATION, '/organization/1/settings'],
    [OrganizationEventTargetType.MEMBERS_AND_ROLES, '/organization/1/settings/members'],
    [OrganizationEventTargetType.PROJECT, '/organization/1/project/project-1/settings/general'],
    [OrganizationEventTargetType.ENVIRONMENT, '/organization/1/project/project-1/environment/environment-1'],
    [OrganizationEventTargetType.CLUSTER, '/organization/1/cluster/cluster-1/settings'],
    [OrganizationEventTargetType.WEBHOOK, '/organization/1/settings/notifications'],
    [OrganizationEventTargetType.CONTAINER_REGISTRY, '/organization/1/settings/container-registries'],
    [OrganizationEventTargetType.ENTERPRISE_CONNECTION, '/organization/1/settings/members'],
    [OrganizationEventTargetType.HELM_REPOSITORY, '/organization/1/settings/helm-repositories'],
  ])('should render valid console v5 link for %s target', (targetType, href) => {
    const targetIdByType: Partial<Record<OrganizationEventTargetType, string>> = {
      [OrganizationEventTargetType.PROJECT]: 'project-1',
      [OrganizationEventTargetType.ENVIRONMENT]: 'environment-1',
      [OrganizationEventTargetType.CLUSTER]: 'cluster-1',
    }

    renderWithProviders(
      <RowEvent
        {...props}
        event={{
          ...props.event,
          target_type: targetType,
          target_id: targetIdByType[targetType] ?? 'target-1',
          target_name: 'target-name',
          project_id: 'project-1',
          environment_id: 'environment-1',
        }}
      />
    )

    expect(screen.getByText('target-name')).toHaveAttribute('href', href)
  })

  it('should link skill preset events to the skill presets settings', () => {
    const skillLoad = {
      ...mockEvent,
      event_type: 'SKILL_LOAD',
      target_type: OrganizationEventTargetType.ORGANIZATION,
      sub_target_type: 'SKILL_PRESET',
      target_name: 'Acme',
      change: JSON.stringify({ skill_name: 'qovery-deploy', source: 'ROLE', from_cache: true }),
    } as unknown as OrganizationEventResponse
    renderWithProviders(<RowEvent {...props} event={skillLoad} />)

    expect(screen.getByRole('link', { name: 'Acme' })).toHaveAttribute('href', '/organization/1/agents/skill-presets')
  })

  it('should describe a skill preset save refused by the security review', () => {
    const rejected = {
      ...mockEvent,
      event_type: 'SKILL_PRESET_REJECTED',
      target_type: OrganizationEventTargetType.ORGANIZATION,
      sub_target_type: 'SKILL_PRESET',
      change: JSON.stringify({
        attempted_change: 'UPDATE',
        name: 'Backend team',
        findings: [
          { source: 'RULES', rule_id: 'dump-secrets', location: 'team context', line: 1, reason: 'r' },
          { source: 'MODEL', rule_id: 'data-exfiltration', location: 'team context', line: 2, reason: 'r' },
        ],
      }),
    } as unknown as OrganizationEventResponse
    renderWithProviders(<RowEvent {...props} event={rejected} />)

    expect(
      screen.getByText('· Rejected by the security review · 2 findings (rule check, model review)', { exact: false })
    ).toBeInTheDocument()
    expect(screen.getByText('Skill Preset Rejected')).toHaveClass('text-negative')
  })

  it('should still describe a refused save whose findings are not a list', () => {
    const rejected = {
      ...mockEvent,
      event_type: 'SKILL_PRESET_REJECTED',
      target_type: OrganizationEventTargetType.ORGANIZATION,
      sub_target_type: 'SKILL_PRESET',
      change: JSON.stringify({ findings: { source: 'RULES' } }),
    } as unknown as OrganizationEventResponse
    renderWithProviders(<RowEvent {...props} event={rejected} />)

    expect(screen.getByText('· Rejected by the security review · 0 findings', { exact: false })).toBeInTheDocument()
  })

  it('should render a skill viewed in the Console', () => {
    const viewed = {
      ...mockEvent,
      event_type: 'SKILL_VIEW',
      target_type: OrganizationEventTargetType.ORGANIZATION,
      sub_target_type: 'SKILL_PRESET',
      change: JSON.stringify({ skill_name: 'qovery-deploy', source: 'ROLE', from_cache: false }),
    } as unknown as OrganizationEventResponse
    renderWithProviders(<RowEvent {...props} event={viewed} />)

    expect(screen.getByText('Viewed in the Console')).toBeInTheDocument()
  })

  describe('IP allowlist events', () => {
    const ipAllowlistEvent = (eventType: OrganizationEventType): OrganizationEventResponse => ({
      id: 'event-ip-1',
      timestamp: '2026-12-28T13:54:00Z',
      event_type: eventType,
      target_type: OrganizationEventTargetType.ORGANIZATION,
      sub_target_type: OrganizationEventSubTargetType.API_TOKEN,
      target_name: 'ci-token',
      origin: OrganizationEventOrigin.API,
      triggered_by: 'ci-token',
      change: JSON.stringify({ client_ip: '203.0.113.7', requests: 12 }),
    })

    it('should render a refused event in red with the exclamation icon', () => {
      renderWithProviders(<RowEvent {...props} event={ipAllowlistEvent(OrganizationEventType.IP_ALLOWLIST_REFUSED)} />)

      expect(screen.getByText('Ip Allowlist Refused')).toHaveClass('text-negative')
      expect(screen.getByTestId('row-event').querySelector('.fa-circle-exclamation.text-negative')).toBeInTheDocument()
    })

    it('should render a report-only event without the failed colour or icon', () => {
      renderWithProviders(
        <RowEvent {...props} event={ipAllowlistEvent(OrganizationEventType.IP_ALLOWLIST_WOULD_REFUSE)} />
      )

      expect(screen.getByText('Ip Allowlist Would Refuse')).toHaveClass('text-brand')
      expect(screen.getByTestId('row-event').querySelector('.text-negative')).not.toBeInTheDocument()
      expect(screen.getByTestId('row-event').querySelector('.fa-circle-exclamation')).not.toBeInTheDocument()
    })
  })
})

describe('RowEvent without the target columns', () => {
  const serviceEvent: OrganizationEventResponse = {
    ...mockEvent,
    target_type: OrganizationEventTargetType.APPLICATION,
    target_name: 'service-name',
  }

  it('should render the target and its type by default', () => {
    renderWithProviders(<RowEvent {...props} event={serviceEvent} />)

    expect(screen.getByText('service-name')).toBeInTheDocument()
    expect(screen.getByText('Application')).toBeInTheDocument()
  })

  it('should render neither the target nor its type', () => {
    renderWithProviders(<RowEvent {...props} event={serviceEvent} hideTargetColumns />)

    expect(screen.queryByText('service-name')).not.toBeInTheDocument()
    expect(screen.queryByText('Application')).not.toBeInTheDocument()
    screen.getByText(serviceEvent.triggered_by!)
    screen.getByText(upperCaseFirstLetter(serviceEvent.origin)!)
  })
})

describe('RowEvent className', () => {
  it('should let the given classes override the default ones', () => {
    renderWithProviders(<RowEvent {...props} className="h-10 bg-surface-neutral-subtle" />)

    const row = screen.getByTestId('row-event')
    expect(row).toHaveClass('h-10', 'bg-surface-neutral-subtle', 'border-b')
    expect(row).not.toHaveClass('h-12')
  })
})

describe('RowEvent deployment logs link', () => {
  const PROJECT_ID = '3f8c5e2a-1b4d-4c6e-9a7f-0d2e4b6c8a1f'
  const ENVIRONMENT_ID = '7a1d9c3e-5f2b-4e8a-b6c4-2e9f1a3d5b7c'
  const SERVICE_ID = 'c4e6a8b0-2d4f-4a6c-8e0b-4f6a8c0e2b4d'
  const EXECUTION_ID = '0f2e4d6c-8b0a-4c2e-9f4d-6b8a0c2e4f6d-3'

  const deployEvent = (overrides: Partial<OrganizationEventResponse> = {}): OrganizationEventResponse => ({
    ...mockEvent,
    event_type: OrganizationEventType.DEPLOYED,
    sub_target_type: undefined,
    target_type: OrganizationEventTargetType.APPLICATION,
    target_id: SERVICE_ID,
    target_name: 'front-end',
    project_id: PROJECT_ID,
    environment_id: ENVIRONMENT_ID,
    change: JSON.stringify({ execution_id: EXECUTION_ID }),
    ...overrides,
  })

  const validTargetIds = {
    projects: new Set([PROJECT_ID]),
    environments: new Set([ENVIRONMENT_ID]),
    services: new Set([SERVICE_ID]),
  }

  const deploymentLogsLinkProps = () => {
    const href = screen.getByRole('link', { name: 'Deployment logs' }).getAttribute('href')
    return mockLink.mock.calls.map(([linkProps]) => linkProps).find(({ to }) => to === href)
  }

  beforeEach(() => {
    mockLink.mockClear()
  })

  it.each([
    OrganizationEventTargetType.APPLICATION,
    OrganizationEventTargetType.CONTAINER,
    OrganizationEventTargetType.JOB,
    OrganizationEventTargetType.HELM,
    OrganizationEventTargetType.TERRAFORM,
    OrganizationEventTargetType.DATABASE,
    OrganizationEventTargetType.AGENTIC_WORKFLOW,
  ])('should open the deployment logs of a %s', (targetType) => {
    renderWithProviders(
      <RowEvent {...props} event={deployEvent({ target_type: targetType })} validTargetIds={validTargetIds} />
    )

    expect(screen.getByRole('link', { name: 'Deployment logs' })).toBeInTheDocument()
    expect(deploymentLogsLinkProps()).toMatchObject({
      to: '/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/deployments/logs/$executionId',
      params: {
        organizationId: '1',
        projectId: PROJECT_ID,
        environmentId: ENVIRONMENT_ID,
        serviceId: SERVICE_ID,
        executionId: EXECUTION_ID,
      },
    })
  })

  it('should open the deployment of an environment', () => {
    renderWithProviders(
      <RowEvent
        {...props}
        event={deployEvent({
          target_type: OrganizationEventTargetType.ENVIRONMENT,
          target_id: ENVIRONMENT_ID,
          environment_id: undefined,
        })}
        validTargetIds={validTargetIds}
      />
    )

    expect(deploymentLogsLinkProps()).toMatchObject({
      to: '/organization/$organizationId/project/$projectId/environment/$environmentId/deployment/$deploymentId',
      params: {
        organizationId: '1',
        projectId: PROJECT_ID,
        environmentId: ENVIRONMENT_ID,
        deploymentId: EXECUTION_ID,
      },
    })
  })

  it.each([
    ['a malformed execution id', deployEvent({ change: JSON.stringify({ execution_id: `${EXECUTION_ID}/../x` }) })],
    [
      'an execution id with no version',
      deployEvent({ change: JSON.stringify({ execution_id: EXECUTION_ID.slice(0, -2) }) }),
    ],
    ['an execution id that is not a string', deployEvent({ change: JSON.stringify({ execution_id: 3 }) })],
    ['no execution id', deployEvent({ change: JSON.stringify({ name: 'front-end' }) })],
    ['a change that is not JSON', deployEvent({ change: 'not json' })],
    ['a deleted target', deployEvent({ target_id: '6d8f0b2d-4f6b-4d8f-a0b2-8f0b2d4f6b8d' })],
    ['a delete event', deployEvent({ event_type: OrganizationEventType.DELETE })],
    ['a target type with no deployment', deployEvent({ target_type: OrganizationEventTargetType.CLUSTER })],
    ['a project target', deployEvent({ target_type: OrganizationEventTargetType.PROJECT, target_id: PROJECT_ID })],
    ['a service row with no environment', deployEvent({ environment_id: undefined })],
  ])('should show no deployment logs link for %s', (_, event) => {
    renderWithProviders(<RowEvent {...props} event={event} validTargetIds={validTargetIds} />)

    expect(screen.queryByRole('link', { name: 'Deployment logs' })).not.toBeInTheDocument()
  })

  it('should keep the event name beside an icon link named by its tooltip', async () => {
    const { userEvent } = renderWithProviders(
      <RowEvent {...props} event={deployEvent()} validTargetIds={validTargetIds} />
    )

    const link = screen.getByRole('link', { name: 'Deployment logs' })
    expect(link).not.toHaveTextContent('Deployment logs')
    expect(screen.getByText('Deployed')).toBeInTheDocument()

    await userEvent.hover(link)

    expect(await screen.findByRole('tooltip')).toHaveTextContent('Deployment logs')
  })

  it('should open the logs without expanding the row', async () => {
    const setExpanded = jest.fn()
    const { userEvent } = renderWithProviders(
      <RowEvent {...props} event={deployEvent()} setExpanded={setExpanded} validTargetIds={validTargetIds} />
    )

    await userEvent.click(screen.getByRole('link', { name: 'Deployment logs' }))

    expect(setExpanded).not.toHaveBeenCalled()
  })

  it('should keep the link on a service tab, which has no target column', () => {
    renderWithProviders(<RowEvent {...props} event={deployEvent()} validTargetIds={validTargetIds} hideTargetColumns />)

    expect(screen.getByRole('link', { name: 'Deployment logs' })).toBeInTheDocument()
  })
})
