import type { BillingUsage, CustomerInvoice, InvoiceDetails } from 'qovery-pricing-typescript-axios'
import { BillingError, type PricingClient } from '@qovery/shared/billing/data-access'
import { usePricingClient } from '@qovery/shared/billing/feature'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { SettingsBillingSettings, SettingsInvoices } from './settings-billing-pages'

const mockNavigate = jest.fn()
let mockRoles: string[] = []
let mockRoleLoading = false

jest.mock('@qovery/shared/iam/feature', () => ({
  useUserRole: () => ({ roles: mockRoles, loading: mockRoleLoading, isQoveryAdminUser: mockRoles.includes('admin') }),
}))

jest.mock('@qovery/shared/billing/feature', () => ({
  ...jest.requireActual('@qovery/shared/billing/feature'),
  usePricingClient: jest.fn(),
}))
jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useDocumentTitle: jest.fn(),
}))
jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-northwind' }),
  useNavigate: () => mockNavigate,
}))

const overdueInvoice: CustomerInvoice = {
  id: 'INV-2026-0042',
  status: 'payment_due',
  date: '2026-11-01T00:00:00Z',
  due_date: '2026-11-01T00:00:00Z',
  paid_at: null,
  currency: 'USD',
  total: 89900,
  amount_due: 89900,
  amount_paid: 0,
  collectable: true,
  lines: [{ description: 'Growth', amount: 89900 }],
}

const invoiceDetails: InvoiceDetails = {
  ...overdueInvoice,
  period_from: '2026-11-01T00:00:00Z',
  period_to: '2026-12-01T00:00:00Z',
  subtotal: 89900,
  discounts: 0,
  discount_lines: [],
  tax: 0,
  billing_channel: 'chargebee',
  actions_available: true,
  notes: [],
  lines: [
    {
      kind: 'usage',
      label: 'Deployment minutes above your plan',
      description: 'Deployment minutes',
      sku: 'deploy.minutes',
      quantity: 1000,
      unit: 'minutes',
      unit_price: 16,
      amount: 16000,
      discount: 0,
      net: 16000,
      from: '2026-10-01T00:00:00Z',
      to: '2026-10-03T00:00:00Z',
      usage: {
        sku: 'deploy.minutes',
        name: 'Deployment minutes',
        unit: 'minutes',
        from: '2026-10-01',
        to: '2026-10-02',
        available: 'complete',
        since: '2026-08-01',
        source: 'billed',
        aggregate: 'sum',
        total: 9000,
        billed: 1000,
        not_billed: 8000,
        days: [
          { day: '2026-10-01', quantity: 4000 },
          { day: '2026-10-02', quantity: 5000 },
        ],
        organizations: [{ organization_id: 'org-northwind', name: 'Northwind Labs', quantity: 9000 }],
        notes: [],
      },
    },
  ],
}

const mockPricingClient = (
  access: BillingUsage['access'] = 'billing',
  invoices: CustomerInvoice[] = [overdueInvoice]
) => {
  const client = {
    mode: 'live',
    publicPlans: jest.fn(),
    billingUsage: jest.fn().mockResolvedValue({ access }),
    spendLimits: jest.fn(),
    invoices: jest.fn().mockResolvedValue({
      invoices,
      next_offset: '',
      billing_channel: 'chargebee',
      actions_available: true,
    }),
    invoice: jest.fn().mockResolvedValue(invoiceDetails),
    collectInvoice: jest.fn().mockResolvedValue({ ...invoices[0], status: 'paid', collectable: false }),
    paymentMethods: jest.fn().mockResolvedValue({
      payment_methods: [
        { type: 'card', brand: 'visa', last4: '4242', expiry_month: 12, expiry_year: 2030, primary: true },
      ],
      billing_channel: 'chargebee',
      actions_available: true,
    }),
  } satisfies PricingClient
  jest.mocked(usePricingClient).mockReturnValue(client)
  return client
}

describe('SettingsInvoices', () => {
  beforeEach(() => mockNavigate.mockClear())

  it('should show members one line without calling the invoice or payment APIs', async () => {
    const client = mockPricingClient('member')
    renderWithProviders(<SettingsInvoices />)

    expect(
      await screen.findByText(
        'Only Owners, Admins and Billing Managers can see invoices and payment details. Ask one of them.'
      )
    ).toBeInTheDocument()
    expect(client.invoices).not.toHaveBeenCalled()
    expect(client.paymentMethods).not.toHaveBeenCalled()
  })

  it('should open the billing page to update the payment method', async () => {
    mockPricingClient()
    const { userEvent } = renderWithProviders(<SettingsInvoices />)

    await screen.findByText('INV-2026-0042')
    await userEvent.click(screen.getByRole('button', { name: 'Update payment method' }))

    expect(mockNavigate).toHaveBeenCalledWith({
      to: '/organization/$organizationId/settings/billing',
      params: { organizationId: 'org-northwind' },
    })
  })

  it('should open the details of an invoice with the usage behind its usage line', async () => {
    const client = mockPricingClient()
    const { userEvent } = renderWithProviders(<SettingsInvoices />)

    await screen.findByText('INV-2026-0042')
    await userEvent.click(screen.getByRole('button', { name: 'Details of invoice INV-2026-0042' }))

    expect(await screen.findByText('Deployment minutes above your plan')).toBeInTheDocument()
    expect(screen.getByText('Not billed (plan or prepaid)')).toBeInTheDocument()
    expect(client.invoice).toHaveBeenCalledWith('org-northwind', 'INV-2026-0042')
  })

  it('should confirm before paying an invoice', async () => {
    const client = mockPricingClient()
    const { userEvent } = renderWithProviders(<SettingsInvoices />)

    await screen.findByText('INV-2026-0042')
    await userEvent.click(screen.getByRole('button', { name: 'Pay now' }))
    expect(await screen.findByText('Pay $899.00 now?')).toBeInTheDocument()
    expect(client.collectInvoice).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Pay $899.00' }))
    expect(client.collectInvoice).toHaveBeenCalledWith('org-northwind', 'INV-2026-0042', expect.any(String))
  })
})

describe('SettingsBillingSettings', () => {
  beforeEach(() => {
    mockNavigate.mockClear()
    mockRoles = ['organization:org-northwind:owner']
    mockRoleLoading = false
  })

  it('should link the overdue alert to the invoices page', async () => {
    mockPricingClient()
    const { userEvent } = renderWithProviders(<SettingsBillingSettings />)

    await userEvent.click(await screen.findByRole('button', { name: 'View invoices' }))

    expect(mockNavigate).toHaveBeenCalledWith({
      to: '/organization/$organizationId/settings/invoices',
      params: { organizationId: 'org-northwind' },
    })
  })

  it('should not offer a Qovery admin, who reads billing only, the promo code field', async () => {
    mockRoles = ['admin']
    const client = mockPricingClient()
    jest.mocked(usePricingClient).mockReturnValue({
      ...client,
      previewPromoCode: jest.fn(),
      redeemPromoCode: jest.fn(),
    })
    renderWithProviders(<SettingsBillingSettings />)

    expect(await screen.findByText(/Visa ending in 4242/)).toBeInTheDocument()
    expect(screen.queryByText('Redeem a code')).not.toBeInTheDocument()
  })

  it('should not offer the promo code field before the role is known', async () => {
    mockRoleLoading = true
    const client = mockPricingClient()
    jest.mocked(usePricingClient).mockReturnValue({
      ...client,
      previewPromoCode: jest.fn(),
      redeemPromoCode: jest.fn(),
    })
    renderWithProviders(<SettingsBillingSettings />)

    expect(await screen.findByText(/Visa ending in 4242/)).toBeInTheDocument()
    expect(screen.queryByText('Redeem a code')).not.toBeInTheDocument()
  })

  function renderUnlinkedBillingSettings() {
    const client = mockPricingClient()
    client.billingUsage.mockRejectedValue(new BillingError(404, 'ORGANIZATION_NOT_LINKED', 'No billing account'))
    jest
      .mocked(usePricingClient)
      .mockReturnValue({ ...client, previewPromoCode: jest.fn(), redeemPromoCode: jest.fn() })
    renderWithProviders(<SettingsBillingSettings />)
  }

  it('should offer the first promo code to the owner of an unlinked organization', async () => {
    renderUnlinkedBillingSettings()

    expect(await screen.findByLabelText('Promo code')).toBeInTheDocument()
  })

  it('should hide the promo code on a direct visit by a member who owns another organization', async () => {
    mockRoles = ['organization:org-northwind:member', 'organization:org-elsewhere:owner']
    renderUnlinkedBillingSettings()

    expect(await screen.findByText(/Only Owners, Admins and Billing Managers/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Promo code')).not.toBeInTheDocument()
  })

  it('should show members one line', async () => {
    mockPricingClient('member')
    renderWithProviders(<SettingsBillingSettings />)

    expect(
      await screen.findByText(
        'Only Owners, Admins and Billing Managers can see invoices and payment details. Ask one of them.'
      )
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'View invoices' })).not.toBeInTheDocument()
  })
})
