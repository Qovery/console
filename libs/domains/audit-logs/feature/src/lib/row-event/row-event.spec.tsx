import {
  type OrganizationEventResponse,
  OrganizationEventTargetType,
  OrganizationEventType,
} from 'qovery-typescript-axios'
import { type ReactNode } from 'react'
import { eventsFactoryMock } from '@qovery/shared/factories'
import { dateFullFormat } from '@qovery/shared/util-dates'
import { upperCaseFirstLetter } from '@qovery/shared/util-js'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import RowEvent, { type RowEventProps } from './row-event'

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: '1' }),
  useNavigate: () => jest.fn(),
  useLocation: () => ({ pathname: '/', search: '' }),
  useRouter: () => ({
    buildLocation: () => ({ href: '/' }),
  }),
  Link: ({ children, ...props }: { children?: ReactNode; [key: string]: unknown }) => (
    <a {...props} href={`${props.to}`}>
      {children}
    </a>
  ),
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
