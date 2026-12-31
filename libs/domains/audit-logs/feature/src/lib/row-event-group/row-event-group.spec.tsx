import { useParams } from '@tanstack/react-router'
import {
  OrganizationEventOrigin,
  type OrganizationEventResponse,
  OrganizationEventTargetType,
  OrganizationEventType,
} from 'qovery-typescript-axios'
import { renderWithProviders, screen, within } from '@qovery/shared/util-tests'
import { groupAuditEvents } from '../utils/group-audit-events'
import RowEventGroup, { type AuditEventGroup, type RowEventGroupProps } from './row-event-group'

// Local times, so the span reads the same in every time zone.
const at = (day: number, hours: number, minutes: number, seconds = 0) =>
  new Date(2026, 11, day, hours, minutes, seconds).toISOString()

const deployQueued = (
  id: string,
  timestamp: string,
  overrides: Partial<OrganizationEventResponse> = {}
): OrganizationEventResponse => ({
  id,
  timestamp,
  event_type: OrganizationEventType.DEPLOY_QUEUED,
  target_type: OrganizationEventTargetType.APPLICATION,
  target_id: id,
  target_name: id,
  project_id: 'project-1',
  project_name: 'Shop',
  environment_id: 'environment-1',
  environment_name: 'production',
  triggered_by: 'Alice',
  origin: OrganizationEventOrigin.CONSOLE,
  ...overrides,
})

const groupOf = (events: OrganizationEventResponse[]): AuditEventGroup => {
  const [row] = groupAuditEvents(events)
  if (row?.kind !== 'group') throw new Error('expected one group')
  return row
}

const threeDeploys = groupOf([
  deployQueued('web', at(28, 13, 54, 45)),
  deployQueued('worker', at(28, 13, 54, 20)),
  deployQueued('postgres', at(28, 13, 54, 0)),
])

const renderGroup = (overrides: Partial<RowEventGroupProps> = {}) => {
  const props: RowEventGroupProps = {
    group: threeDeploys,
    columnsWidth: '18% 15% 25% 15% 15% 12%',
    isOpen: false,
    onToggle: jest.fn(),
    renderMember: (event, id, className) => (
      <div key={id} data-testid="member" className={className}>
        {event.target_name}
      </div>
    ),
    ...overrides,
  }
  return { props, ...renderWithProviders(<RowEventGroup {...props} />) }
}

describe('RowEventGroup', () => {
  beforeEach(() => {
    jest.mocked(useParams).mockReturnValue({ organizationId: 'org-1' })
  })

  it('should show the span from the oldest to the newest event, with the UTC times and the duration in its tooltip', async () => {
    const { userEvent } = renderGroup()

    const span = screen.getByText('28 Dec, 13:54–13:54')
    await userEvent.hover(span)

    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip).toHaveTextContent(`From: ${new Date(at(28, 13, 54, 0)).toUTCString()}`)
    expect(tooltip).toHaveTextContent(`To: ${new Date(at(28, 13, 54, 45)).toUTCString()}`)
    expect(tooltip).toHaveTextContent('Over 45 s')
    expect(screen.queryByText(/ago/)).not.toBeInTheDocument()
  })

  it('should give both days to a span that crosses midnight', () => {
    renderGroup({
      group: groupOf([
        deployQueued('web', at(29, 0, 4)),
        deployQueued('worker', at(29, 0, 0)),
        deployQueued('postgres', at(28, 23, 58)),
      ]),
    })

    expect(screen.getByText('28 Dec, 23:58–29 Dec, 00:04')).toBeInTheDocument()
  })

  it('should show the event name with a neutral count badge', () => {
    renderGroup()

    expect(screen.getByText('Deploy Queued')).toHaveClass('text-brand')
    expect(screen.getByText('3 times')).toBeInTheDocument()
  })

  it('should render a failed group in red', () => {
    renderGroup({
      group: groupOf(
        ['web', 'worker', 'postgres'].map((id) =>
          deployQueued(id, at(28, 13, 54), { event_type: OrganizationEventType.DEPLOY_FAILED })
        )
      ),
    })

    expect(screen.getByText('Deploy Failed')).toHaveClass('text-negative')
  })

  it('should list up to 3 targets, then the number of the others', async () => {
    const names = ['web', 'worker', 'postgres', ...Array.from({ length: 13 }, (_, index) => `job-${index}`)]
    const { userEvent } = renderGroup({
      group: groupOf(names.map((name, index) => deployQueued(name, at(28, 13, 54, 59 - index)))),
    })

    const targets = screen.getByTestId('group-targets')
    expect(targets).toHaveTextContent(/^web, worker, postgres \+13$/)

    await userEvent.hover(targets)
    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip).toHaveTextContent('Project: Shop')
    expect(tooltip).toHaveTextContent('Environment: production')
    expect(within(tooltip).getByText('job-12')).toBeInTheDocument()
  })

  it('should name the environment of each target when the group spans several', async () => {
    const { userEvent } = renderGroup({
      group: groupOf([
        deployQueued('web-production', at(28, 13, 54, 2), { target_name: 'web' }),
        deployQueued('web-staging', at(28, 13, 54, 1), { target_name: 'web', environment_name: 'staging' }),
        deployQueued('worker', at(28, 13, 54, 0)),
      ]),
    })

    const targets = screen.getByTestId('group-targets')
    expect(targets).toHaveTextContent('web (production), web (staging), worker')

    await userEvent.hover(targets)
    const tooltip = await screen.findByRole('tooltip')
    expect(within(tooltip).getByText('web · staging')).toBeInTheDocument()
  })

  it('should keep the link of a single target', () => {
    renderGroup({
      group: groupOf(
        ['a', 'b', 'c'].map((id) => deployQueued(id, at(28, 13, 54), { target_id: 'web', target_name: 'web' }))
      ),
    })

    expect(screen.getByText('web').closest('a')).toHaveAttribute(
      'to',
      '/organization/org-1/project/project-1/environment/environment-1/service/web/overview'
    )
  })

  it('should not toggle the group from a click on its target link', async () => {
    const { userEvent, props } = renderGroup({
      group: groupOf(
        ['a', 'b', 'c'].map((id) => deployQueued(id, at(28, 13, 54), { target_id: 'web', target_name: 'web' }))
      ),
    })

    await userEvent.click(screen.getByText('web'))

    expect(props.onToggle).not.toHaveBeenCalled()
  })

  it('should toggle once from the expand button and from the row', async () => {
    const { userEvent, props } = renderGroup()

    await userEvent.click(screen.getByRole('button', { name: 'Expand 3 Deploy Queued events' }))
    expect(props.onToggle).toHaveBeenCalledTimes(1)

    await userEvent.click(screen.getByText('3 times'))
    expect(props.onToggle).toHaveBeenCalledTimes(2)
  })

  it('should render no member while closed', () => {
    renderGroup()

    const button = screen.getByRole('button', { name: 'Expand 3 Deploy Queued events' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).not.toHaveAttribute('aria-controls')
    expect(screen.queryByTestId('member')).not.toBeInTheDocument()
  })

  it('should render the members, indented, in the container the open button controls', () => {
    renderGroup({ isOpen: true })

    const button = screen.getByRole('button', { name: 'Collapse 3 Deploy Queued events' })
    expect(button).toHaveAttribute('aria-expanded', 'true')
    const members = screen.getAllByTestId('member')
    expect(members.map((member) => member.textContent)).toEqual(['web', 'worker', 'postgres'])
    expect(members[0].parentElement).toHaveAttribute('id', button.getAttribute('aria-controls'))
    expect(members[0]).toHaveClass('bg-surface-neutral-subtle')
  })

  it('should render neither the targets nor their types on the grid it is given, without the target columns', () => {
    renderGroup({ columnsWidth: '25% 35% 25% 15%', hideTargetColumns: true })

    const header = screen.getByTestId('row-event-group').firstElementChild as HTMLElement
    expect(header).toHaveStyle({ gridTemplateColumns: '25% 35% 25% 15%' })
    expect(header.children).toHaveLength(4)
    expect(screen.queryByTestId('group-targets')).not.toBeInTheDocument()
    expect(screen.queryByText('Application')).not.toBeInTheDocument()
    expect(screen.getByText('3 times')).toBeInTheDocument()
    expect(screen.getByText('Alice')).toBeInTheDocument()
  })
})
