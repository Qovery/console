import { differenceInCalendarDays } from 'date-fns'
import { BillingApi, type Gate } from 'qovery-pricing-typescript-axios'
import {
  type Organization,
  OrganizationEventApi,
  OrganizationEventOrigin,
  type OrganizationEventResponse,
  OrganizationEventSubTargetType,
  OrganizationEventTargetType,
  OrganizationEventType,
  PlanEnum,
} from 'qovery-typescript-axios'
import { eventsFactoryMock } from '@qovery/shared/factories'
import { type AuditLogsParams } from '@qovery/shared/router'
import { type TableHeadProps } from '@qovery/shared/ui'
import { renderWithProviders, screen, waitFor, within } from '@qovery/shared/util-tests'
import { AuditLogs, type AuditLogsProps } from './audit-logs'

// Renders the real table and keeps the columns the page gives it.
const mockTableProps = jest.fn()
jest.mock('@qovery/shared/ui', () => {
  const actual = jest.requireActual('@qovery/shared/ui')
  const { createElement } = jest.requireActual('react')
  return {
    ...actual,
    Table: (props: object) => {
      mockTableProps(props)
      return createElement(actual.Table, props)
    },
  }
})

const mockRouterLink = jest.fn()
jest.mock('@tanstack/react-router', () => {
  const actual = jest.requireActual('@tanstack/react-router')
  const { createElement, forwardRef } = jest.requireActual('react')
  return {
    ...actual,
    useParams: () => ({ organizationId: 'test-org-id' }),
    Link: forwardRef(
      ({ children, to, params, search, ...rest }: { children?: unknown; [key: string]: unknown }, ref: unknown) => {
        mockRouterLink({ to, params, search })
        return createElement('a', { ref, href: to, ...rest }, children)
      }
    ),
  }
})

let mockEnabledFeatureFlags: string[] = []
jest.mock('posthog-js/react', () => ({
  useFeatureFlagEnabled: (flag: string) => mockEnabledFeatureFlags.includes(flag),
}))

function lastDataHead(): TableHeadProps<OrganizationEventResponse>[] {
  return mockTableProps.mock.lastCall[0].dataHead
}

function organizationWithRetention(days: number): Organization {
  return {
    id: 'org-1',
    name: 'Test Org',
    plan: PlanEnum.FREE,
    organization_plan: { audit_logs_retention_in_days: days },
    created_at: '2022-07-28T15:04:33.511216Z',
  } as Organization
}

const props: AuditLogsProps = {
  scope: { type: 'organization' },
  placeholderEvents: eventsFactoryMock(5),
  queryParams: {
    pageSize: 10,
    origin: undefined,
    subTargetType: undefined,
    triggeredBy: undefined,
    targetId: undefined,
    targetType: undefined,
    eventType: undefined,
    toTimestamp: undefined,
    fromTimestamp: undefined,
    continueToken: undefined,
    stepBackToken: undefined,
    projectId: undefined,
    environmentId: undefined,
  },
  pageSize: '10',
  isError: false,
  onRetry: jest.fn(),
  hasFilters: false,
  handleClearFilter: jest.fn(),
  nextDisabled: false,
  previousDisabled: false,
  isLoading: false,
  onNext: jest.fn(),
  onPrevious: jest.fn(),
  onPageSizeChange: jest.fn(),
  events: eventsFactoryMock(10),
  setFilter: jest.fn(),
  filter: [{ key: 'origin', value: 'origin-1' }],
  showChat: jest.fn(),
  organizationMaxLimitReached: false,
  organizationId: 'test-org-id',
  targetTypeSelectedItems: [],
  setTargetTypeSelectedItems: jest.fn(),
}

describe.skip('PageGeneral', () => {
  it('should render successfully', () => {
    const { baseElement } = renderWithProviders(<AuditLogs {...props} />)
    expect(baseElement).toBeTruthy()
  })

  it('should render a divider under the heading and spacing before filters', () => {
    const { container } = renderWithProviders(<AuditLogs {...props} />)

    const divider = container.querySelector('hr.w-full.border-neutral')
    expect(divider).toBeInTheDocument()
    expect(divider?.parentElement?.nextElementSibling).toHaveClass('mt-8')
  })

  it('should render 5 placeholders if it is loading', () => {
    renderWithProviders(<AuditLogs {...props} isLoading={true} />)
    expect(screen.getAllByTestId('row-event')).toHaveLength(5)
  })

  it('should render empty result if not loading and no result', () => {
    renderWithProviders(<AuditLogs {...props} isLoading={false} events={[]} />)
    screen.getByTestId('empty-result')
  })

  it('should render 10 events if not loading and 10 events', () => {
    renderWithProviders(<AuditLogs {...props} isLoading={false} />)
    expect(screen.getAllByTestId('row-event')).toHaveLength(10)
  })

  it('should call onNext when clicking on next button', () => {
    renderWithProviders(<AuditLogs {...props} />)
    screen.getByTestId('button-next-page').click()
    expect(props.onNext).toHaveBeenCalled()
  })

  it('should call onPrevious when clicking on previous button', () => {
    renderWithProviders(<AuditLogs {...props} />)
    screen.getByTestId('button-previous-page').click()
    expect(props.onPrevious).toHaveBeenCalled()
  })

  it('should call onPageSizeChange when changing page size', async () => {
    const { userEvent } = renderWithProviders(<AuditLogs {...props} />)
    await userEvent.selectOptions(screen.getByTestId('select-page-size'), '100')
    expect(props.onPageSizeChange).toHaveBeenCalledWith('100')
  })

  it('should render a Tool filter on the table', async () => {
    const { userEvent } = renderWithProviders(<AuditLogs {...props} />)

    await userEvent.click(screen.getByText('Source'))

    // format uppercase and replace _ by space (auto format by menu component)
    expect(screen.getAllByTestId('menuItem').map((item) => item.textContent?.toUpperCase())).toEqual(
      expect.arrayContaining(
        ['ALL', ...Object.keys(OrganizationEventOrigin)].map((item) => item.toUpperCase().replace('_', ' '))
      )
    )
  })

  it('should render a Event filter on the table', async () => {
    const { userEvent } = renderWithProviders(<AuditLogs {...props} />)

    await userEvent.click(screen.getByText('Event'))

    // format uppercase and replace _ by space (auto format by menu component)
    expect(screen.getAllByTestId('menuItem').map((item) => item.textContent?.toUpperCase())).toEqual(
      expect.arrayContaining(
        ['ALL', ...Object.keys(OrganizationEventType)].map((item) => item.toUpperCase().replace(/_/g, ' '))
      )
    )
  })

  it('should render organizationMaxLimitReached state with talk to us button', () => {
    renderWithProviders(<AuditLogs {...props} organizationMaxLimitReached={true} />)

    screen.getByText(/limit reached/)
    const talkToUsButton = screen.getByRole('button', { name: 'Talk to us' })
    expect(talkToUsButton).toBeInTheDocument()
  })

  it('should render locked placeholder rows when organizationMaxLimitReached', () => {
    renderWithProviders(<AuditLogs {...props} organizationMaxLimitReached={true} />)

    // Should render the talk to us button and limit reached message
    screen.getByText(/limit reached/)
    screen.getByRole('button', { name: 'Talk to us' })
  })

  it('should render with custom retention days in empty message', () => {
    const customOrganization = {
      id: 'org-1',
      name: 'Test Org',
      plan: PlanEnum.FREE,
      organization_plan: {
        audit_logs_retention_in_days: 90,
      },
      created_at: '2022-07-28T15:04:33.511216Z',
    }
    renderWithProviders(<AuditLogs {...props} isLoading={false} events={[]} organization={customOrganization} />)

    screen.getByText('No events in the last 30 days')
  })

  it('should display correct retention message when organizationMaxLimitReached', () => {
    const customOrganization = {
      id: 'org-1',
      name: 'Test Org',
      plan: PlanEnum.FREE,
      organization_plan: {
        audit_logs_retention_in_days: 60,
      },
      created_at: '2022-07-28T15:04:33.511216Z',
    }
    renderWithProviders(
      <AuditLogs
        {...props}
        organizationMaxLimitReached={true}
        organization={customOrganization}
        events={eventsFactoryMock(10)}
      />
    )

    screen.getByText(/60 days limit reached/i)
  })

  it('should handle custom page size in pagination', () => {
    renderWithProviders(<AuditLogs {...props} pageSize="50" />)

    const select = screen.getByTestId('select-page-size') as HTMLSelectElement
    expect(select.value).toBe('50')
  })

  it('should render with event type filter applied', () => {
    const queryParamsWithFilters = {
      ...props.queryParams,
      eventType: OrganizationEventType.DEPLOYED,
    }
    const { container } = renderWithProviders(<AuditLogs {...props} queryParams={queryParamsWithFilters} />)

    // Verify the component renders with the filter
    expect(container).toBeTruthy()
  })
})

describe('AuditLogs layering', () => {
  it('should apply dropdown z-index to the table header for filter popovers', () => {
    renderWithProviders(<AuditLogs {...props} events={[]} isLoading={false} />)

    const tableHeader = screen.getByTestId('table-container')
    expect(tableHeader).toHaveClass('z-dropdown')
  })
})

describe('AuditLogs event rows', () => {
  const timestamp = '2026-12-28T13:54:00Z'
  const sameSecondEvents = (ids: Array<string | undefined>): OrganizationEventResponse[] => [
    {
      id: ids[0],
      timestamp,
      event_type: OrganizationEventType.UPDATE,
      target_type: OrganizationEventTargetType.APPLICATION,
      target_name: 'web',
      origin: OrganizationEventOrigin.CONSOLE,
      triggered_by: 'Alice',
      change: JSON.stringify({ name: 'web' }),
    },
    {
      id: ids[1],
      timestamp,
      event_type: OrganizationEventType.DEPLOY_QUEUED,
      target_type: OrganizationEventTargetType.APPLICATION,
      target_name: 'worker',
      origin: OrganizationEventOrigin.CONSOLE,
      triggered_by: 'Alice',
      change: JSON.stringify({ name: 'worker' }),
    },
  ]

  it.each([
    ['their ids', ['event-a', 'event-b']],
    ['no ids', [undefined, undefined]],
  ])('should open the details of two events with the same timestamp one at a time, with %s', async (_, ids) => {
    const { userEvent } = renderWithProviders(<AuditLogs {...props} events={sameSecondEvents(ids)} />)

    const rows = screen.getAllByTestId('row-event')
    expect(rows).toHaveLength(2)

    await userEvent.click(rows[0])
    expect(screen.getAllByTestId('expanded-panel')).toHaveLength(1)
    expect(rows[0].nextElementSibling).toHaveAttribute('data-testid', 'expanded-panel')

    await userEvent.click(rows[1])
    expect(screen.getAllByTestId('expanded-panel')).toHaveLength(1)
    expect(rows[1].nextElementSibling).toHaveAttribute('data-testid', 'expanded-panel')
  })
})

describe('AuditLogs event filter', () => {
  it('should list the Operator update event types in the Event filter', async () => {
    const { userEvent } = renderWithProviders(<AuditLogs {...props} events={[]} isLoading={false} />)

    await userEvent.click(screen.getByText('Event'))

    const menuItems = screen.getAllByTestId('menuItem').map((item) => item.textContent)
    expect(menuItems).toEqual(expect.arrayContaining(['Operator update', 'Maintenance operator']))
  })
})

describe('AuditLogs retention', () => {
  // Event rows read the router: these cases render none.
  const renderAuditLogs = (overrides: Partial<AuditLogsProps> = {}) =>
    renderWithProviders(<AuditLogs {...props} events={[]} {...overrides} />)

  beforeEach(() => {
    mockTableProps.mockClear()
  })

  describe('before the organization loads', () => {
    it('should show no retention number in the empty state', () => {
      renderAuditLogs()

      expect(screen.getByTestId('empty-result')).toHaveTextContent(/^No events found$/)
    })

    it('should show no retention number in the limit banner', () => {
      renderAuditLogs({ organizationMaxLimitReached: true })

      expect(screen.getByText('Retention limit reached.')).toBeInTheDocument()
      expect(screen.queryByText(/days limit reached/)).not.toBeInTheDocument()
    })

    it('should give the timestamp column no date picker', () => {
      renderAuditLogs()

      expect(lastDataHead()[0].datePickerData).toBeUndefined()
      expect(screen.getAllByTestId('table-head-title').map((title) => title.textContent)).toContain('Timestamp')
    })

    it('should say no target was found without a number of days', () => {
      renderAuditLogs()

      expect(lastDataHead()[3].hierarchicalFilter?.getEmptyResultText('project_id')).toBe('No Project found.')
    })
  })

  describe('with a 15-day retention', () => {
    const organization = organizationWithRetention(15)

    it('should say 15 days in the empty state', () => {
      renderAuditLogs({ organization })

      expect(screen.getByTestId('empty-result')).toHaveTextContent('No events in the last 15 days')
    })

    it('should say 15 days in the limit banner', () => {
      renderAuditLogs({ organization, organizationMaxLimitReached: true })

      expect(screen.getByText('15 days limit reached.')).toBeInTheDocument()
    })

    it('should start the date picker 15 days back, with no default window', () => {
      renderAuditLogs({ organization })

      expect(lastDataHead()[0].datePickerData).toEqual({
        retentionDays: 15,
        maxRangeInDays: 30,
        timestamps: { automaticallySelected: false, fromTimestamp: undefined, toTimestamp: undefined },
      })
    })

    it('should say no target was found in the last 15 days', () => {
      renderAuditLogs({ organization })

      expect(lastDataHead()[3].hierarchicalFilter?.getEmptyResultText('project_id')).toBe(
        'No Project found in the last 15 days.'
      )
    })
  })

  describe('with a 90-day retention', () => {
    const organization = organizationWithRetention(90)

    it('should keep the date range capped at 30 days and preselect the last 30 days', () => {
      renderAuditLogs({ organization })

      const datePickerData = lastDataHead()[0].datePickerData
      expect(datePickerData?.retentionDays).toBe(90)
      expect(datePickerData?.maxRangeInDays).toBe(30)
      expect(datePickerData?.timestamps.automaticallySelected).toBe(true)
      const { fromTimestamp, toTimestamp } = datePickerData?.timestamps ?? {}
      expect(fromTimestamp && toTimestamp && differenceInCalendarDays(toTimestamp, fromTimestamp)).toBe(29)
    })

    it('should say 30 days in the empty state, the longest range the events query covers', () => {
      renderAuditLogs({ organization })

      expect(screen.getByTestId('empty-result')).toHaveTextContent('No events in the last 30 days')
    })

    it('should say no target was found in the last 30 days', () => {
      renderAuditLogs({ organization })

      expect(lastDataHead()[3].hierarchicalFilter?.getEmptyResultText('project_id')).toBe(
        'No Project found in the last 30 days.'
      )
    })
  })

  it('should say no target was found in the selected period when one is set', () => {
    renderAuditLogs({
      queryParams: { ...props.queryParams, fromTimestamp: '1700000000', toTimestamp: '1700086400' },
    })

    expect(lastDataHead()[3].hierarchicalFilter?.getEmptyResultText('project_id')).toBe(
      'No Project found in the selected timestamp period.'
    )
  })
})

describe('AuditLogs retention limit banner', () => {
  const organization = organizationWithRetention(15)
  const showChat = jest.fn()
  // Event rows read the router: these cases render none.
  const renderBanner = (overrides: Partial<AuditLogsProps> = {}) =>
    renderWithProviders(
      <AuditLogs
        {...props}
        events={[]}
        organization={organization}
        organizationMaxLimitReached
        showChat={showChat}
        {...overrides}
      />
    )

  const retentionGate = (allowed: boolean): Gate => ({
    sku: 'audit.retention_days',
    name: 'Log and audit retention',
    allowed,
    reason: allowed ? '' : 'limit_reached',
    limit: 15,
    used: 0,
    requested: 16,
    paywall: allowed
      ? undefined
      : {
          sku: 'audit.retention_days',
          title: 'Log and audit retention',
          message: 'Your Free plan includes 15 days.',
          headline: 'Keep your audit logs for longer',
          benefits: [],
          audience: 'billing',
          options: [{ type: 'contact_sales', label: 'Talk to us' }],
        },
  })
  const answerGates = (gates: Gate[]) =>
    jest.spyOn(BillingApi.prototype, 'gates').mockResolvedValue({
      data: { gates },
      status: 200,
    } as Awaited<ReturnType<BillingApi['gates']>>)

  beforeEach(() => {
    mockEnabledFeatureFlags = ['billing-paywall', 'audit-retention-paywall']
    showChat.mockClear()
  })
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('should open the paywall, read at one day more than the plan, when the gate is locked', async () => {
    const gates = answerGates([retentionGate(false)])
    const { userEvent } = renderBanner()

    await userEvent.click(await screen.findByRole('button', { name: 'Extend retention' }))

    expect(gates).toHaveBeenCalledWith(expect.objectContaining({ skus: 'audit.retention_days:16' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Log and audit retention' })).toBeInTheDocument()
    expect(showChat).not.toHaveBeenCalled()
  })

  it('should open the chat without reading the gate when the audit-retention-paywall flag is off', async () => {
    mockEnabledFeatureFlags = ['billing-paywall']
    const gates = answerGates([retentionGate(false)])
    const { userEvent } = renderBanner()

    await userEvent.click(screen.getByRole('button', { name: 'Talk to us' }))

    expect(showChat).toHaveBeenCalled()
    expect(gates).not.toHaveBeenCalled()
  })

  it('should open the chat without reading the gate when the billing-paywall flag is off', async () => {
    mockEnabledFeatureFlags = ['audit-retention-paywall']
    const gates = answerGates([retentionGate(false)])
    const { userEvent } = renderBanner()

    await userEvent.click(screen.getByRole('button', { name: 'Talk to us' }))

    expect(showChat).toHaveBeenCalled()
    expect(gates).not.toHaveBeenCalled()
  })

  it('should open the chat when the gate allows more days', async () => {
    const gates = answerGates([retentionGate(true)])
    const { userEvent } = renderBanner()

    await waitFor(() => expect(gates).toHaveBeenCalled())
    await userEvent.click(screen.getByRole('button', { name: 'Talk to us' }))

    expect(showChat).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Extend retention' })).not.toBeInTheDocument()
  })

  it('should open the chat when the gate cannot be read', async () => {
    const gates = jest.spyOn(BillingApi.prototype, 'gates').mockRejectedValue(new Error('INVALID_GATE'))
    const { userEvent } = renderBanner()

    await waitFor(() => expect(gates).toHaveBeenCalled())
    await userEvent.click(screen.getByRole('button', { name: 'Talk to us' }))

    expect(showChat).toHaveBeenCalled()
  })

  it('should keep the button enabled and open the chat while the gate is read', async () => {
    jest.spyOn(BillingApi.prototype, 'gates').mockReturnValue(new Promise(() => undefined))
    const { userEvent } = renderBanner()

    const button = screen.getByRole('button', { name: 'Talk to us' })
    expect(button).toBeEnabled()
    await userEvent.click(button)

    expect(showChat).toHaveBeenCalled()
  })

  it('should read no gate before the organization loads', async () => {
    const gates = answerGates([retentionGate(false)])
    const { userEvent } = renderBanner({ organization: undefined })

    await userEvent.click(screen.getByRole('button', { name: 'Talk to us' }))

    expect(showChat).toHaveBeenCalled()
    expect(gates).not.toHaveBeenCalled()
  })

  it('should read no gate while the retention limit is not reached', async () => {
    const gates = answerGates([retentionGate(false)])
    renderBanner({ organizationMaxLimitReached: false })

    expect(await screen.findByTestId('empty-result')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Extend retention|Talk to us/ })).not.toBeInTheDocument()
    expect(gates).not.toHaveBeenCalled()
  })
})

describe('AuditLogs scope', () => {
  const PROJECT_ID = '3f8c5e2a-1b4d-4c6e-9a7f-0d2e4b6c8a1f'
  const ENVIRONMENT_ID = '7a1d9c3e-5f2b-4e8a-b6c4-2e9f1a3d5b7c'
  const SERVICE_ID = 'c4e6a8b0-2d4f-4a6c-8e0b-4f6a8c0e2b4d'

  // Event rows read the router: these cases render none.
  const renderScope = (scope: AuditLogsProps['scope']) =>
    renderWithProviders(<AuditLogs {...props} scope={scope} events={[]} isLoading={false} />)

  const headTitles = () => lastDataHead().map(({ title }) => title)
  const targetTypeFilter = () => lastDataHead().find(({ title }) => title === 'Target type')?.hierarchicalFilter

  beforeEach(() => {
    mockTableProps.mockClear()
  })

  it('should keep every column of the organization page', () => {
    renderScope({ type: 'organization' })

    expect(headTitles()).toEqual(['Timestamp', 'Event', 'Target', 'Target type', 'User', 'Source'])
    expect(mockTableProps.mock.lastCall[0].columnsWidth.split(' ')).toHaveLength(6)
  })

  it('should drop the Target and Target type columns on a service', () => {
    renderScope({ type: 'service', projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID, serviceId: SERVICE_ID })

    expect(headTitles()).toEqual(['Timestamp', 'Event', 'User', 'Source'])
    expect(mockTableProps.mock.lastCall[0].columnsWidth.split(' ')).toHaveLength(4)
  })

  it('should offer only the types of an environment in the target type filter', async () => {
    const { userEvent } = renderScope({ type: 'environment', projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID })

    await userEvent.click(screen.getByRole('button', { name: /Target type/ }))

    const menu = screen.getByText('Filter by Target type').parentElement as HTMLElement
    expect(
      within(menu)
        .getAllByTestId('menuItem')
        .map((item) => item.textContent)
    ).toEqual(['All', 'Agent task', 'Application', 'Container', 'Database', 'Environment', 'Job', 'Helm', 'Terraform'])
  })

  it('should offer the project and its builds in the target type filter of a project', () => {
    renderScope({ type: 'project', projectId: PROJECT_ID })

    const values = targetTypeFilter()?.initialData.map(({ value }) => value)
    expect(values).toEqual(expect.arrayContaining(['PROJECT', 'BUILD', 'ENVIRONMENT', 'APPLICATION']))
    expect(values).not.toContain('CLUSTER')
  })

  it('should load the services of the environment when a service type is picked', async () => {
    const getTargets = jest
      .spyOn(OrganizationEventApi.prototype, 'getOrganizationEventTargets')
      .mockResolvedValue({ data: { targets: [] } } as never)
    renderScope({ type: 'environment', projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID })

    const menu = await targetTypeFilter()?.onLoadMenusToDisplay([
      { filterKey: 'target_type', item: { value: 'APPLICATION', name: 'Application' } },
    ])

    expect(menu?.filterKey).toBe('target_id')
    expect(getTargets).toHaveBeenCalledWith(
      'test-org-id',
      undefined,
      undefined,
      undefined,
      'APPLICATION',
      undefined,
      undefined,
      PROJECT_ID,
      ENVIRONMENT_ID,
      undefined
    )
    getTargets.mockRestore()
  })
})

describe('AuditLogs empty and error states', () => {
  const organization = organizationWithRetention(15)
  // Event rows read the router: these cases render none.
  const renderAuditLogs = (overrides: Partial<AuditLogsProps> = {}) =>
    renderWithProviders(<AuditLogs {...props} events={[]} organization={organization} {...overrides} />)

  it('should say no event was found in the retention window when no filter is set', () => {
    renderAuditLogs()

    expect(screen.getByTestId('empty-result')).toHaveTextContent(/^No events in the last 15 days$/)
  })

  it('should say no event matches when a filter is set', () => {
    renderAuditLogs({ hasFilters: true })

    expect(screen.getByTestId('empty-result')).toHaveTextContent(/^No events match these filters$/)
  })

  it('should keep the events already loaded when a refresh fails, with a way to try again', async () => {
    const onRetry = jest.fn()
    // An organization event: its row needs no project route.
    const cachedEvent = { ...eventsFactoryMock(1)[0], target_type: OrganizationEventTargetType.ORGANIZATION }
    const { userEvent } = renderAuditLogs({ isError: true, onRetry, events: [cachedEvent] })

    expect(screen.getAllByTestId('row-event')).toHaveLength(1)
    expect(screen.getByTestId('error-banner')).toHaveTextContent("Couldn't load the audit logs")
    expect(screen.queryByTestId('error-result')).not.toBeInTheDocument()
    expect(screen.queryByText(/No events/)).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('should show the failure, never an empty list, when the events cannot be loaded', async () => {
    const onRetry = jest.fn()
    const { userEvent } = renderAuditLogs({ isError: true, onRetry })

    expect(screen.getByTestId('error-result')).toHaveTextContent(/^Couldn't load the audit logs$/)
    expect(screen.queryByTestId('empty-result')).not.toBeInTheDocument()
    expect(screen.queryByText(/No events/)).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})

describe('AuditLogs page head', () => {
  const ORGANIZATION_ID = '2b4d6f8a-0c2e-4a6c-8e0a-2c4e6a8c0e2a'
  const PROJECT_ID = '3f8c5e2a-1b4d-4c6e-9a7f-0d2e4b6c8a1f'
  const ENVIRONMENT_ID = '7a1d9c3e-5f2b-4e8a-b6c4-2e9f1a3d5b7c'
  const SERVICE_ID = 'c4e6a8b0-2d4f-4a6c-8e0b-4f6a8c0e2b4d'
  const organization = organizationWithRetention(15)

  const queryParams: AuditLogsParams = {
    pageSize: 10,
    eventType: OrganizationEventType.DEPLOYED,
    targetType: OrganizationEventTargetType.APPLICATION,
    subTargetType: OrganizationEventSubTargetType.ADVANCED_SETTINGS,
    triggeredBy: 'jane@example.com',
    origin: OrganizationEventOrigin.CONSOLE,
    fromTimestamp: '1700000000',
    toTimestamp: '1700086400',
    projectId: PROJECT_ID,
    environmentId: ENVIRONMENT_ID,
    targetId: SERVICE_ID,
    continueToken: '1700000000000',
  }

  // Event rows read the router: these cases render none.
  const renderHead = (scope: AuditLogsProps['scope'], overrides: Partial<AuditLogsProps> = {}) =>
    renderWithProviders(
      <AuditLogs
        {...props}
        scope={scope}
        events={[]}
        organization={organization}
        organizationId={ORGANIZATION_ID}
        queryParams={queryParams}
        {...overrides}
      />
    )

  const linkTo = (name: string) => {
    const link = screen.getByRole('link', { name })
    const href = link.getAttribute('href')
    return mockRouterLink.mock.calls.map(([call]) => call).find(({ to }) => to === href)
  }

  beforeEach(() => {
    mockRouterLink.mockClear()
  })

  it('should give the organization page no link to itself', () => {
    renderHead({ type: 'organization' })

    expect(screen.getByRole('heading', { name: 'Audit logs' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /View all/ })).not.toBeInTheDocument()
  })

  it.each<[string, AuditLogsProps['scope']]>([
    ['a project', { type: 'project', projectId: PROJECT_ID }],
    ['an environment', { type: 'environment', projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID }],
    ['a service', { type: 'service', projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID, serviceId: SERVICE_ID }],
  ])('should link %s to the organization page with its filters, never its scope', (_, scope) => {
    renderHead(scope)

    expect(linkTo('View all of Test Org')).toEqual({
      to: '/organization/$organizationId/audit-logs',
      params: { organizationId: ORGANIZATION_ID },
      search: {
        eventType: OrganizationEventType.DEPLOYED,
        targetType: OrganizationEventTargetType.APPLICATION,
        subTargetType: OrganizationEventSubTargetType.ADVANCED_SETTINGS,
        triggeredBy: 'jane@example.com',
        origin: OrganizationEventOrigin.CONSOLE,
        fromTimestamp: '1700000000',
        toTimestamp: '1700086400',
      },
    })
  })

  it('should wait for the organization before naming it', () => {
    renderHead({ type: 'project', projectId: PROJECT_ID }, { organization: undefined })

    expect(screen.queryByRole('link', { name: /View all/ })).not.toBeInTheDocument()
  })

  it("should point a service to its environment's tab for environment-wide actions", () => {
    renderHead({ type: 'service', projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID, serviceId: SERVICE_ID })

    expect(
      screen.getByText(/Actions on the whole environment \(deploy, stop, restart, delete\) are on the/)
    ).toBeInTheDocument()
    expect(linkTo("environment's Audit Logs tab")).toEqual({
      to: '/organization/$organizationId/project/$projectId/environment/$environmentId/audit-logs',
      params: { organizationId: ORGANIZATION_ID, projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID },
      search: undefined,
    })
  })

  it.each<[string, AuditLogsProps['scope']]>([
    ['the organization', { type: 'organization' }],
    ['a project', { type: 'project', projectId: PROJECT_ID }],
    ['an environment', { type: 'environment', projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID }],
  ])('should not send %s to an environment tab', (_, scope) => {
    renderHead(scope)

    expect(screen.queryByText(/Actions on the whole environment/)).not.toBeInTheDocument()
  })
})
