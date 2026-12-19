import { differenceInCalendarDays } from 'date-fns'
import {
  type Organization,
  OrganizationEventOrigin,
  type OrganizationEventResponse,
  OrganizationEventType,
  PlanEnum,
} from 'qovery-typescript-axios'
import { eventsFactoryMock } from '@qovery/shared/factories'
import { type TableHeadProps } from '@qovery/shared/ui'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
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

  it('should render organizationMaxLimitReached state with upgrade button', () => {
    renderWithProviders(<AuditLogs {...props} organizationMaxLimitReached={true} />)

    screen.getByText(/days limit reached/)
    const upgradeButton = screen.getByRole('button', { name: /Upgrade plan/i })
    expect(upgradeButton).toBeInTheDocument()
  })

  it('should call showChat when clicking upgrade plan button', async () => {
    const { userEvent } = renderWithProviders(<AuditLogs {...props} organizationMaxLimitReached={true} />)

    const upgradeButton = screen.getByRole('button', { name: /Upgrade plan/i })
    await userEvent.click(upgradeButton)

    expect(props.showChat).toHaveBeenCalled()
  })

  it('should render locked placeholder rows when organizationMaxLimitReached', () => {
    renderWithProviders(<AuditLogs {...props} organizationMaxLimitReached={true} />)

    // Should render the upgrade button and limit reached message
    screen.getByText(/days limit reached/)
    screen.getByRole('button', { name: /Upgrade plan/i })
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

    screen.getByText(/we retain logs for a maximum of 90 days/i)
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

      expect(screen.getByTestId('empty-result')).toHaveTextContent(/^No events found\. Try to change your filters\.$/)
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

      expect(screen.getByTestId('empty-result')).toHaveTextContent('we retain logs for a maximum of 15 days')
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
