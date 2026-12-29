import { QueryClient } from '@tanstack/react-query'
import { type useBillingPaywall } from '@qovery/shared/billing/feature'
import { act, renderWithProviders } from '@qovery/shared/util-tests'
import { queries } from '@qovery/state/util-queries'
import { AuditLogs, type AuditLogsProps } from './audit-logs'

type PaywallOptions = NonNullable<Parameters<typeof useBillingPaywall>[2]>

const mockPaywallOptions = jest.fn<void, [PaywallOptions]>()
jest.mock('@qovery/shared/billing/feature', () => ({
  ...jest.requireActual('@qovery/shared/billing/feature'),
  useBillingPaywall: (_organizationId: string, _keys: unknown, options: PaywallOptions) => {
    mockPaywallOptions(options)
    return { locked: () => false, open: jest.fn(), element: null }
  },
}))

const props: AuditLogsProps = {
  scope: { type: 'organization' },
  queryParams: { pageSize: 10 },
  handleClearFilter: jest.fn(),
  isLoading: false,
  isError: false,
  onRetry: jest.fn(),
  hasFilters: false,
  onNext: jest.fn(),
  onPrevious: jest.fn(),
  events: [],
  setFilter: jest.fn(),
  filter: [],
  showChat: jest.fn(),
  organizationMaxLimitReached: true,
  organizationId: 'test-org-id',
  targetTypeSelectedItems: [],
  setTargetTypeSelectedItems: jest.fn(),
}

describe('AuditLogs retention paywall', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('should refetch the audit events and the organization once an upgrade is done', () => {
    const invalidateQueries = jest.spyOn(QueryClient.prototype, 'invalidateQueries')
    renderWithProviders(<AuditLogs {...props} />)

    act(() => {
      mockPaywallOptions.mock.lastCall?.[0].onDone?.('upgrade')
    })

    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['organization', 'test-org-id', 'events'] })
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: queries.organizations.details({ organizationId: 'test-org-id' }).queryKey,
    })
  })

  it('should open the chat from the paywall when the person asks to talk to us', () => {
    renderWithProviders(<AuditLogs {...props} />)

    expect(mockPaywallOptions.mock.lastCall?.[0]).toEqual(
      expect.objectContaining({ variant: 'page', onContactSales: props.showChat })
    )
  })
})
