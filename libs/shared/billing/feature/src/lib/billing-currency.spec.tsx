import type { BillingUsage, PlanChangeResult, PublicPlans } from 'qovery-pricing-typescript-axios'
import type {
  BillingCurrencyView,
  BillingInfoWithCurrency,
  PlanOptionsWithCurrency,
  PricingClient,
} from '@qovery/shared/billing/data-access'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { BillingSettingsPage } from './billing-settings-page'
import { PlanChangeFlow } from './plan-change'

const currencies = (eur: BillingCurrencyView['options'][number]): BillingCurrencyView => ({
  currency: 'USD',
  options: [{ currency: 'USD', mode: 'current' }, eur],
  request: null,
})

const info = (over: Partial<BillingInfoWithCurrency> = {}): BillingInfoWithCurrency => ({
  company: 'Newco',
  first_name: 'Ada',
  last_name: 'Lovelace',
  email: 'billing@newco.example',
  line1: '1 rue de la Paix',
  line2: '',
  city: 'Paris',
  zip: '75002',
  state: '',
  country: 'FR',
  vat_number: '',
  contacts: [],
  actions_available: true,
  currency: 'USD',
  billing_currency: currencies({ currency: 'EUR', mode: 'now' }),
  ...over,
})

const settingsClient = (over: Partial<PricingClient> = {}): PricingClient => ({
  mode: 'live',
  publicPlans: jest.fn(),
  billingUsage: jest.fn().mockReturnValue(new Promise(() => undefined)),
  spendLimits: jest.fn().mockReturnValue(new Promise(() => undefined)),
  paymentMethods: jest
    .fn()
    .mockResolvedValue({ payment_methods: [], billing_channel: 'chargebee', actions_available: true }),
  awsMarketplace: jest.fn().mockResolvedValue({ billing_channel: 'chargebee', request: null, offer: null }),
  billingInfo: jest.fn().mockResolvedValue(info()),
  ...over,
})

describe('Billing currency in Billing information', () => {
  it('should suggest EUR for an EU organization not billed yet and send it only on save', async () => {
    const save = jest
      .fn()
      .mockResolvedValue(
        info({ currency: 'EUR', currency_change: { currency: 'EUR', applied: true, requested: false } })
      )
    const client = settingsClient({ saveBillingInfo: save })
    const { userEvent } = renderWithProviders(
      <BillingSettingsPage organizationId="org-1" client={client} access="billing" alerts={false} />
    )
    expect(await screen.findByText('Billing currency')).toBeInTheDocument()
    expect(
      screen.getByText(/Suggested for your country\. Your invoices will be in EUR once you save\./)
    ).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith('org-1', expect.objectContaining({ currency: 'EUR', country: 'FR' }))
    )
  })

  it('should say a paying organization switches at its renewal', async () => {
    const client = settingsClient({
      billingInfo: jest
        .fn()
        .mockResolvedValue(
          info({ billing_currency: currencies({ currency: 'EUR', mode: 'request', renews_on: '2027-03-30' }) })
        ),
    })
    renderWithProviders(<BillingSettingsPage organizationId="org-1" client={client} access="billing" alerts={false} />)
    expect(await screen.findByText('Billing currency')).toBeInTheDocument()
    // Not billed in EUR yet and no suggestion: the field shows USD, the form is not changed.
    expect(screen.getByText('Your invoices are in USD.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('should show no currency field with an older pricing-api', async () => {
    const client = settingsClient({
      billingInfo: jest.fn().mockResolvedValue(info({ currency: undefined, billing_currency: undefined })),
    })
    renderWithProviders(<BillingSettingsPage organizationId="org-1" client={client} access="billing" alerts={false} />)
    expect(await screen.findByDisplayValue('Newco')).toBeInTheDocument()
    expect(screen.queryByText('Billing currency')).not.toBeInTheDocument()
  })
})

const usage = {
  organization_id: 'org-1',
  generated_at: '2026-12-02',
  access: 'billing',
  plan: { code: 'GROWTH_2026', name: 'Growth', version: 1, legacy: false },
  billing: {
    period: 'month',
    cadence: 'monthly',
    currency: 'USD',
    term_start: '2026-11-20',
    term_end: '2026-12-12',
    status: 'active',
    locked: false,
  },
  entitlements: [],
  organization_usage: {},
  prepaid_credits: [],
  status: { status: 'ok' },
  notes: [],
} as unknown as BillingUsage

const plan = (code: string, name: string, rank: number, current: boolean, currencies: string[]) => ({
  plan: { code, name, description: '', rank, public: true, legacy: false },
  version: 1,
  current,
  highlights: [],
  currencies,
})

const optionsIn = (currency: string, eurMode: 'now' | 'request'): PlanOptionsWithCurrency =>
  ({
    segment: 'self_serve',
    self_serve: true,
    currency,
    account_currency: 'USD',
    period: 'month',
    change: { available: true },
    scheduled_change: null,
    payment_method_on_file: true,
    results: [
      plan('STARTER_2026', 'Starter', 1, false, ['USD', 'EUR']),
      plan('GROWTH_2026', 'Growth', 2, true, ['USD', 'EUR']),
      plan('SCALE_2026', 'Scale', 3, false, ['USD']),
    ],
    currencies: [
      { currency: 'USD', mode: 'current' },
      { currency: 'EUR', mode: eurMode, renews_on: '2026-12-12' },
    ],
    currency_request: null,
    currency_option: currency === 'EUR' ? { currency: 'EUR', mode: eurMode, renews_on: '2026-12-12' } : undefined,
  }) as unknown as PlanOptionsWithCurrency

const publicPlans = {
  currencies: ['USD', 'EUR'],
  plans: [
    {
      code: 'STARTER_2026',
      prices: [
        { currency: 'USD', period: 'month', amount: 37400 },
        { currency: 'EUR', period: 'month', amount: 34900 },
      ],
      yearly_saving: [],
    },
    {
      code: 'GROWTH_2026',
      prices: [
        { currency: 'USD', period: 'month', amount: 112400 },
        { currency: 'EUR', period: 'month', amount: 103600 },
      ],
      yearly_saving: [],
    },
    {
      code: 'SCALE_2026',
      prices: [
        { currency: 'USD', period: 'month', amount: 374900 },
        { currency: 'EUR', period: 'month', amount: 345600 },
      ],
      yearly_saving: [],
    },
  ],
} as unknown as PublicPlans

const quote = {
  applied: false,
  quote: {
    direction: 'downgrade',
    from: 'GROWTH_2026',
    to: 'STARTER_2026',
    period: 'month',
    currency: 'EUR',
    effective_at: 'now',
    plan_amount: 34900,
    total: 34900,
    kept_addons: [],
    auto_addons: [],
    conflicts: [],
    can_apply: true,
    message: '',
    projected_overage: 0,
  },
  bill: {
    due_today: 0,
    charge_today: 0,
    credit_today: 0,
    credit_left: 0,
    next_invoice: 34900,
    next_invoice_on: '2026-12-12',
    effective_on: '2026-12-02',
  },
} as unknown as PlanChangeResult

describe('Currency in the plan picker', () => {
  it('should price the plans in EUR and quote in EUR for an organization not billed yet', async () => {
    const planOptions = jest.fn((_org: string, currency?: string) =>
      Promise.resolve(optionsIn(currency ?? 'USD', 'now'))
    )
    const quotePlanChange = jest.fn().mockResolvedValue(quote)
    const client: PricingClient = {
      mode: 'live',
      publicPlans: jest.fn().mockResolvedValue(publicPlans),
      billingUsage: jest.fn(),
      spendLimits: jest.fn(),
      planOptions,
      quotePlanChange,
      changePlan: jest.fn(),
    }
    const { userEvent } = renderWithProviders(
      <PlanChangeFlow organizationId="org-1" client={client} usage={usage} onClose={jest.fn()} onDone={jest.fn()} />
    )
    expect(await screen.findByText('$374')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Currency'), 'option:EUR')
    await waitFor(() => expect(planOptions).toHaveBeenLastCalledWith('org-1', 'EUR'))
    expect(await screen.findByText('€349')).toBeInTheDocument()
    expect(screen.getByTestId('currency-note')).toHaveTextContent('You will be billed in EUR from this change on.')
    expect(screen.getByText('Not available in EUR yet')).toBeInTheDocument()
    await userEvent.click(screen.getByLabelText(/Starter/))
    await userEvent.click(screen.getByRole('button', { name: 'Review' }))
    await waitFor(() =>
      expect(quotePlanChange).toHaveBeenCalledWith('org-1', 'STARTER_2026', 'month', { currency: 'EUR' })
    )
  })

  it('should ask Qovery for EUR when the organization is billed already', async () => {
    const planOptions = jest.fn((_org: string, currency?: string) =>
      Promise.resolve(optionsIn(currency ?? 'USD', 'request'))
    )
    const changeBillingCurrency = jest.fn().mockResolvedValue({ applied: false, requested: true, currency: 'USD' })
    const client: PricingClient = {
      mode: 'live',
      publicPlans: jest.fn().mockResolvedValue(publicPlans),
      billingUsage: jest.fn(),
      spendLimits: jest.fn(),
      planOptions,
      quotePlanChange: jest.fn(),
      changePlan: jest.fn(),
      changeBillingCurrency,
    }
    const { userEvent } = renderWithProviders(
      <PlanChangeFlow organizationId="org-1" client={client} usage={usage} onClose={jest.fn()} onDone={jest.fn()} />
    )
    await screen.findByText('$374')
    await userEvent.selectOptions(screen.getByLabelText('Currency'), 'option:EUR')
    expect(await screen.findByTestId('currency-note')).toHaveTextContent(
      'Billing in EUR starts at your next renewal on Dec 12, 2026'
    )
    await userEvent.click(screen.getByRole('button', { name: 'Ask to be billed in EUR' }))
    await waitFor(() => expect(changeBillingCurrency).toHaveBeenCalledWith('org-1', 'EUR'))
    expect(await screen.findByRole('button', { name: 'EUR requested' })).toBeDisabled()
  })

  it('should show no currency switch with an older pricing-api', async () => {
    const old = { ...optionsIn('USD', 'now'), currencies: undefined, account_currency: undefined }
    const client: PricingClient = {
      mode: 'live',
      publicPlans: jest.fn().mockResolvedValue(publicPlans),
      billingUsage: jest.fn(),
      spendLimits: jest.fn(),
      planOptions: jest.fn().mockResolvedValue(old),
      quotePlanChange: jest.fn(),
    }
    renderWithProviders(
      <PlanChangeFlow organizationId="org-1" client={client} usage={usage} onClose={jest.fn()} onDone={jest.fn()} />
    )
    await screen.findByText('$374')
    expect(screen.queryByLabelText('Currency')).not.toBeInTheDocument()
  })
})
