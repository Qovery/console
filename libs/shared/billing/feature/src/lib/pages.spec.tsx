import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type {
  AwsMarketplace,
  BillingInfoView,
  BillingUsage,
  CustomerInvoice,
  InvoicePage,
  PaymentMethods,
} from 'qovery-pricing-typescript-axios'
import { BillingError, type PricingClient, billing } from '@qovery/shared/billing/data-access'
import { act, renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { BillingSettingsPage } from './billing-settings-page'
import { InvoicesPage } from './invoices-page'

const invoice = (over: Partial<CustomerInvoice>): CustomerInvoice => ({
  id: 'INV-1',
  status: 'paid',
  date: '2026-10-01T00:00:00Z',
  due_date: null,
  paid_at: '2026-10-02T00:00:00Z',
  currency: 'USD',
  total: 89900,
  amount_due: 0,
  amount_paid: 89900,
  collectable: false,
  lines: [{ description: 'Growth plan', amount: 89900 }],
  ...over,
})

const invoicePage: InvoicePage = {
  invoices: [
    invoice({ id: 'INV-2', status: 'payment_due', amount_due: 12000, amount_paid: 0, total: 12000, collectable: true }),
    invoice({ id: 'INV-1' }),
  ],
  next_offset: '',
  billing_channel: 'chargebee',
  actions_available: true,
}

const paymentMethods: PaymentMethods = {
  payment_methods: [
    { type: 'card', brand: 'visa', last4: '4242', expiry_month: 12, expiry_year: 2030, primary: true, status: 'valid' },
  ],
  billing_channel: 'chargebee',
  actions_available: true,
}

const billingInfo: BillingInfoView = {
  company: 'Northwind',
  first_name: 'Ada',
  last_name: 'Lovelace',
  email: 'billing@northwind.example',
  line1: '1 Main Street',
  line2: '',
  city: 'Paris',
  zip: '75001',
  state: '',
  country: 'FR',
  vat_number: '',
  contacts: [],
  actions_available: true,
}

const aws: AwsMarketplace = { billing_channel: 'chargebee', request: null, offer: null }

const client = (over: Partial<PricingClient> = {}): PricingClient => ({
  mode: 'live',
  publicPlans: jest.fn(),
  billingUsage: jest.fn().mockReturnValue(new Promise(() => undefined)),
  spendLimits: jest.fn().mockReturnValue(new Promise(() => undefined)),
  invoices: jest.fn().mockResolvedValue(invoicePage),
  paymentMethods: jest.fn().mockResolvedValue(paymentMethods),
  billingInfo: jest.fn().mockResolvedValue(billingInfo),
  awsMarketplace: jest.fn().mockResolvedValue(aws),
  ...over,
})

describe('InvoicesPage', () => {
  it('should list the invoices for a billing admin', async () => {
    renderWithProviders(<InvoicesPage organizationId="org-1" client={client()} access="billing" alerts={false} />)

    expect(await screen.findByText('INV-2')).toBeInTheDocument()
    expect(screen.getByText('INV-1')).toBeInTheDocument()
  })

  it('should show what Qovery credited on an invoice, and when', async () => {
    // credit_notes and credited come with pricing-api SDK 0.1.8: spread in so an older pin still compiles.
    const credited = {
      ...invoice({ id: 'INV-7' }),
      credited: 3270,
      credit_notes: [{ id: 'CN-1', amount: 3270, date: '2026-12-08T10:00:00Z', status: 'refund_due' }],
    }
    const invoices = jest.fn().mockResolvedValue({ ...invoicePage, invoices: [credited, invoice({ id: 'INV-1' })] })
    renderWithProviders(
      <InvoicesPage organizationId="org-1" client={client({ invoices })} access="billing" alerts={false} />
    )

    expect(await screen.findByText('−$32.70 credited')).toBeInTheDocument()
    expect(screen.getByText('$32.70 issued as account credit · Dec 8, 2026')).toBeInTheDocument()
    // Only the credited invoice has a credit line: the other one (INV-1) shows none.
    expect(screen.getAllByText(/issued as account credit/)).toHaveLength(1)
  })

  it('should show the credit notes in the invoice details, and nothing when none', async () => {
    const credited = {
      ...invoice({ id: 'INV-7' }),
      credited: 3270,
      credit_notes: [{ id: 'CN-1', amount: 3270, date: '2026-12-08T10:00:00Z', status: 'refund_due' }],
    }
    const detailsOf = (inv: CustomerInvoice & { credited?: number; credit_notes?: unknown[] }) => ({
      ...inv,
      period_from: null,
      period_to: null,
      subtotal: inv.total,
      discounts: 0,
      discount_lines: [],
      tax: 0,
      lines: [],
      billing_channel: 'chargebee',
      actions_available: true,
      notes: [],
    })
    const invoices = jest.fn().mockResolvedValue({ ...invoicePage, invoices: [credited, invoice({ id: 'INV-1' })] })
    const details = jest.fn((_org: string, id: string) =>
      Promise.resolve(detailsOf(id === 'INV-7' ? credited : invoice({ id: 'INV-1' })))
    )
    const { userEvent } = renderWithProviders(
      <InvoicesPage
        organizationId="org-1"
        client={client({ invoices, invoice: details } as unknown as Partial<PricingClient>)}
        access="billing"
        alerts={false}
      />
    )

    await userEvent.click(await screen.findByRole('button', { name: 'Details of invoice INV-7' }))
    expect(await screen.findByText('1 credit note · $32.70')).toBeInTheDocument()
    expect(screen.getAllByText('$32.70 issued as account credit · Dec 8, 2026')).toHaveLength(2)

    await userEvent.keyboard('{Escape}')
    await userEvent.click(await screen.findByRole('button', { name: 'Details of invoice INV-1' }))
    expect(await screen.findByRole('heading', { name: /Invoice INV-1/ })).toBeInTheDocument()
    // Its details are loaded (no lines in this fixture), so a missing callout means none, not not yet.
    expect(await screen.findByText(/This invoice has no line detail/)).toBeInTheDocument()
    expect(screen.queryByText(/^(?:\d+ credit notes?|Credit notes) · /i)).not.toBeInTheDocument()
  })

  it('should pass the next offset and avoid duplicate invoices across pages', async () => {
    const invoices = jest
      .fn()
      .mockResolvedValueOnce({ ...invoicePage, next_offset: 'next' })
      .mockResolvedValueOnce({ ...invoicePage, invoices: [invoice({ id: 'INV-1' }), invoice({ id: 'INV-3' })] })
    const { userEvent } = renderWithProviders(
      <InvoicesPage organizationId="org-1" client={client({ invoices })} access="billing" alerts={false} />
    )

    await userEvent.click(await screen.findByRole('button', { name: 'Load more' }))

    expect(await screen.findByText('INV-3')).toBeInTheDocument()
    expect(screen.getAllByText('INV-1')).toHaveLength(1)
    expect(invoices).toHaveBeenLastCalledWith('org-1', { offset: 'next' })
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('keeps invoices on a transient access refresh failure and hides them after access is denied', async () => {
    const queryClient = new QueryClient()
    const usageResponse: BillingUsage = {
      organization_id: 'org-1',
      generated_at: '2026-11-01',
      access: 'billing',
      plan: { code: 'growth', name: 'Growth', version: 1, legacy: false },
      billing: {
        currency: 'USD',
        period: 'year',
        cadence: 'annual',
        term_start: '2026-03-30',
        term_end: '2027-03-30',
        status: 'active',
        locked: false,
      },
      entitlements: [],
      organization_usage: {},
      deployments: {
        from: '2026-10-01',
        to: '2026-10-31',
        deployments: 0,
        build_minutes: 0,
        deploy_minutes: 0,
        days: [],
      },
      prepaid_credits: [],
      status: { status: 'ok' },
      notes: [],
    }
    const pricingClient = client({ billingUsage: jest.fn().mockResolvedValue(usageResponse) })
    const usage = jest.mocked(pricingClient.billingUsage)
    const { queryKey } = billing.usage({ client: pricingClient, organizationId: 'org-1' })
    const { userEvent } = renderWithProviders(
      <QueryClientProvider client={queryClient}>
        <InvoicesPage organizationId="org-1" client={pricingClient} alerts={false} />
      </QueryClientProvider>
    )
    expect(await screen.findByText('INV-1')).toBeInTheDocument()

    usage.mockRejectedValueOnce(new Error('Temporary network failure'))
    await act(() => queryClient.invalidateQueries({ queryKey }))
    expect(await screen.findByText('Billing access could not be refreshed')).toBeInTheDocument()
    expect(screen.getByText('INV-1')).toBeInTheDocument()

    usage.mockRejectedValueOnce(new BillingError(403, 'NOT_AN_ORGANIZATION_MEMBER', 'No access'))
    await act(() => queryClient.invalidateQueries({ queryKey }))
    expect(await screen.findByText(/only owners, admins and billing managers/i)).toBeInTheDocument()
    expect(screen.queryByText('INV-1')).not.toBeInTheDocument()

    usage.mockRejectedValueOnce(new Error('Network failure after access changed'))
    await act(() => queryClient.invalidateQueries({ queryKey }))
    expect(await screen.findByText('Network failure after access changed')).toBeInTheDocument()
    expect(screen.queryByText('INV-1')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('INV-1')).toBeInTheDocument()
  })

  it('should not request invoices for a member', async () => {
    const memberClient = client()
    renderWithProviders(<InvoicesPage organizationId="org-1" client={memberClient} access="member" alerts={false} />)

    expect(await screen.findByText(/only owners, admins and billing managers/i)).toBeInTheDocument()
    expect(memberClient.invoices).not.toHaveBeenCalled()
  })

  it('should say an internal organization is never billed', async () => {
    const internal = client({
      invoices: jest.fn().mockRejectedValue(new BillingError(409, 'INTERNAL_ACCOUNT', 'internal')),
    })
    renderWithProviders(<InvoicesPage organizationId="org-1" client={internal} access="billing" alerts={false} />)

    expect(await screen.findByText(/nothing is billed/i)).toBeInTheDocument()
  })
})

describe('BillingAlerts on the invoices page', () => {
  it('should not warn about an expired card for an organization paying by bank transfer', async () => {
    const expired = { ...paymentMethods.payment_methods[0], expiry_year: 2020, status: 'expired' }
    const wireTransfer = jest.fn().mockResolvedValue({
      payment_mode: 'wire_transfer',
      available: { available: false, code: 'ALREADY_WIRE_TRANSFER' },
      request: null,
      bank_details: null,
    })
    renderWithProviders(
      <InvoicesPage
        organizationId="org-1"
        client={client({
          invoices: jest.fn().mockResolvedValue({ ...invoicePage, invoices: [invoice({ id: 'INV-1' })] }),
          paymentMethods: jest.fn().mockResolvedValue({ ...paymentMethods, payment_methods: [expired] }),
          wireTransfer,
        })}
        access="billing"
      />
    )

    expect(await screen.findByText('INV-1')).toBeInTheDocument()
    await waitFor(() => expect(wireTransfer).toHaveBeenCalledWith('org-1'))
    expect(screen.queryByText('Your card has expired')).not.toBeInTheDocument()
  })

  it('should warn about an expired card once the status says card, and when the status cannot be read', async () => {
    const expired = { ...paymentMethods.payment_methods[0], expiry_year: 2020, status: 'expired' }
    let answer: (v: unknown) => void = () => undefined
    const pending = new Promise((resolve) => (answer = resolve))
    const page = (wireTransfer: jest.Mock) =>
      renderWithProviders(
        <InvoicesPage
          organizationId="org-1"
          client={client({
            invoices: jest.fn().mockResolvedValue({ ...invoicePage, invoices: [invoice({ id: 'INV-1' })] }),
            paymentMethods: jest.fn().mockResolvedValue({ ...paymentMethods, payment_methods: [expired] }),
            wireTransfer,
          })}
          access="billing"
        />
      )

    const { unmount } = page(jest.fn().mockReturnValue(pending))
    expect(await screen.findByText('INV-1')).toBeInTheDocument()
    expect(screen.queryByText('Your card has expired')).not.toBeInTheDocument()
    await act(async () =>
      answer({ payment_mode: 'card', available: { available: true }, request: null, bank_details: null })
    )
    expect(await screen.findByText('Your card has expired')).toBeInTheDocument()
    unmount()

    page(jest.fn().mockRejectedValue(new Error('Network Error')))
    expect(await screen.findByText('Your card has expired')).toBeInTheDocument()
  })
})

describe('BillingSettingsPage', () => {
  it('should show the card and the billing information', async () => {
    renderWithProviders(
      <BillingSettingsPage organizationId="org-1" client={client()} access="billing" alerts={false} />
    )

    expect(await screen.findByText(/Visa ending in 4242/)).toBeInTheDocument()
    expect(await screen.findByDisplayValue('Northwind')).toBeInTheDocument()
  })

  it('should say no card is needed for an organization paying by bank transfer', async () => {
    const wire = client({
      paymentMethods: jest.fn().mockResolvedValue({ ...paymentMethods, payment_methods: [] }),
      wireTransfer: jest.fn().mockResolvedValue({
        payment_mode: 'wire_transfer',
        available: { available: false, code: 'ALREADY_WIRE_TRANSFER' },
        request: null,
        bank_details: null,
      }),
    })
    renderWithProviders(<BillingSettingsPage organizationId="org-1" client={wire} access="billing" alerts={false} />)

    expect(
      await screen.findByText('No card on file. None is needed while you pay by bank transfer.')
    ).toBeInTheDocument()
    expect(screen.getByText(/You pay by bank transfer, so this card is not charged/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add a card (optional)' })).toBeInTheDocument()
  })

  it('should not warn about an expired card for an organization paying by bank transfer', async () => {
    const expired = { ...paymentMethods.payment_methods[0], expiry_year: 2020, status: 'expired' }
    const wire = client({
      invoices: jest.fn().mockResolvedValue({ ...invoicePage, invoices: [invoice({ id: 'INV-1' })] }),
      paymentMethods: jest.fn().mockResolvedValue({ ...paymentMethods, payment_methods: [expired] }),
      wireTransfer: jest.fn().mockResolvedValue({
        payment_mode: 'wire_transfer',
        available: { available: false, code: 'ALREADY_WIRE_TRANSFER' },
        request: null,
        bank_details: null,
      }),
    })
    renderWithProviders(<BillingSettingsPage organizationId="org-1" client={wire} access="billing" />)

    expect(await screen.findByText(/You pay by bank transfer, so this card is not charged/)).toBeInTheDocument()
    expect(screen.queryByText('Your card has expired')).not.toBeInTheDocument()
  })

  it('should not say a card is needed while the bank transfer status is unknown', async () => {
    const wire = client({
      paymentMethods: jest.fn().mockResolvedValue({ ...paymentMethods, payment_methods: [] }),
      wireTransfer: jest.fn().mockRejectedValue(new Error('Network Error')),
    })
    renderWithProviders(<BillingSettingsPage organizationId="org-1" client={wire} access="billing" alerts={false} />)

    expect(await screen.findByText('Bank transfer status could not be loaded')).toBeInTheDocument()
    expect(screen.getByText('No payment method on file.')).toBeInTheDocument()
    expect(screen.queryByText(/Add a card so invoices are paid automatically/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add a payment method' })).toBeInTheDocument()
  })

  it('should read the usage once for the access and the promo code card', async () => {
    const billingUsage = jest.fn().mockResolvedValue({ access: 'billing' })
    const promo = client({
      billingUsage,
      previewPromoCode: jest.fn(),
      redeemPromoCode: jest.fn(),
    })
    renderWithProviders(<BillingSettingsPage organizationId="org-1" client={promo} alerts={false} />)

    expect(await screen.findByText('Redeem a code')).toBeInTheDocument()
    expect(billingUsage).toHaveBeenCalledTimes(1)
  })

  it('should let the owner of an organization with no billing account yet redeem a first code', async () => {
    const promotion = {
      code: 'AIHEALTHHACK2026',
      summary: '3 months of Starter free',
      plan: 'STARTER_2026',
      plan_name: 'Starter',
      percent_off: 100,
      months: 3,
      grants: [],
      starts_at: '2026-12-07T10:00:00Z',
      ends_at: '2027-03-07T10:00:00Z',
      then: { kind: 'free' as const, plan: 'FREE_2026', plan_name: 'Free', detail: 'Then the Free plan.' },
    }
    let linked = false
    const billingUsage = jest.fn(async (): Promise<BillingUsage> => {
      if (!linked) throw new BillingError(404, 'ORGANIZATION_NOT_LINKED', 'organization org-1 has no billing plan yet')
      return {
        organization_id: 'org-1',
        generated_at: '2026-12-07',
        access: 'billing',
        plan: { code: 'starter', name: 'Starter', version: 1, legacy: false },
        billing: {
          currency: 'USD',
          period: 'month',
          cadence: 'monthly',
          term_start: '2026-12-07',
          term_end: '2027-01-07',
          status: 'active',
          locked: false,
        },
        entitlements: [],
        organization_usage: {},
        deployments: {
          from: '2026-12-01',
          to: '2026-12-31',
          deployments: 0,
          build_minutes: 0,
          deploy_minutes: 0,
          days: [],
        },
        prepaid_credits: [],
        status: { status: 'ok' },
        notes: [],
        promotion,
      }
    })
    const redeemPromoCode = jest.fn(async () => {
      linked = true
      return { redeemed: true, promotion }
    })
    const promo = client({
      billingUsage,
      previewPromoCode: jest.fn().mockResolvedValue({ eligible: true, promotion }),
      redeemPromoCode,
    })
    const { userEvent } = renderWithProviders(
      <BillingSettingsPage organizationId="org-1" client={promo} alerts={false} />
    )

    expect(await screen.findByText(/Billing is not set up for this organization yet/)).toBeInTheDocument()
    expect(screen.queryByText('Billing access could not be loaded')).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Promo code'), 'AIHEALTHHACK2026')
    await userEvent.click(screen.getByRole('button', { name: 'Check code' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Redeem' }))

    expect(redeemPromoCode).toHaveBeenCalledWith('org-1', 'AIHEALTHHACK2026')
    expect(await screen.findByText('Active promotion')).toBeInTheDocument()
    expect(await screen.findByText(/Visa ending in 4242/)).toBeInTheDocument()
  })

  it('should show a later failure to read billing instead of the unlinked page', async () => {
    const promotion = {
      code: 'AIHEALTHHACK2026',
      summary: '3 months of Starter free',
      plan: 'STARTER_2026',
      plan_name: 'Starter',
      percent_off: 100,
      months: 3,
      grants: [],
      starts_at: '2026-12-07T10:00:00Z',
      ends_at: '2027-03-07T10:00:00Z',
      then: { kind: 'free' as const, plan: 'FREE_2026', plan_name: 'Free', detail: 'Then the Free plan.' },
    }
    let redeemed = false
    const billingUsage = jest.fn(async () => {
      if (redeemed) throw new BillingError(500, 'INTERNAL', 'pricing-api is down')
      throw new BillingError(404, 'ORGANIZATION_NOT_LINKED', 'no billing plan')
    })
    const promo = client({
      billingUsage,
      previewPromoCode: jest.fn().mockResolvedValue({ eligible: true, promotion }),
      redeemPromoCode: jest.fn(async () => {
        redeemed = true
        return { redeemed: true, promotion }
      }),
    })
    const { userEvent } = renderWithProviders(
      <BillingSettingsPage organizationId="org-1" client={promo} alerts={false} />
    )

    await userEvent.type(await screen.findByLabelText('Promo code'), 'AIHEALTHHACK2026')
    await userEvent.click(screen.getByRole('button', { name: 'Check code' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Redeem' }))

    expect(await screen.findByText('Billing access could not be loaded')).toBeInTheDocument()
    expect(screen.queryByText(/Billing is not set up for this organization yet/)).not.toBeInTheDocument()
  })

  it('should keep the promo code field from a read-only Qovery admin of an unlinked organization', async () => {
    const promo = client({
      billingUsage: jest.fn().mockRejectedValue(new BillingError(404, 'ORGANIZATION_NOT_LINKED', 'no billing plan')),
      previewPromoCode: jest.fn(),
      redeemPromoCode: jest.fn(),
    })
    renderWithProviders(<BillingSettingsPage organizationId="org-1" client={promo} alerts={false} readOnly />)

    expect(await screen.findByText('This organization is not linked to a billing account.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Promo code')).not.toBeInTheDocument()
  })

  it('should say an internal organization has nothing to manage', async () => {
    const internal = client({
      awsMarketplace: jest.fn().mockResolvedValue({ ...aws, billing_channel: 'internal' }),
    })
    renderWithProviders(
      <BillingSettingsPage organizationId="org-1" client={internal} access="billing" alerts={false} />
    )

    expect(await screen.findByText(/nothing is billed/i)).toBeInTheDocument()
  })
})
