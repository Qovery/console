import type { BillingUsage, PlanChangeResult, PublicPlans } from 'qovery-pricing-typescript-axios'
import { useState } from 'react'
import {
  type BillingCurrencyView,
  BillingError,
  type BillingInfoWithCurrency,
  type PlanOptionsWithCurrency,
  type PricingClient,
  createPricingClient,
} from '@qovery/shared/billing/data-access'
import { act, renderWithProviders, screen, waitFor, within } from '@qovery/shared/util-tests'
import { BillingSettingsPage } from './billing-settings-page'
import { pickConsoleCalls } from './hooks/use-pricing-client/use-pricing-client'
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

// The Billing currency select (react-select): open it, pick an option.
async function pickCurrency(userEvent: { click: (e: Element) => Promise<void> }, currency: string) {
  const field = screen.getByTestId('billing-currency')
  await userEvent.click(within(field).getByRole('combobox'))
  await userEvent.click(
    await within(field).findByText(currency, { selector: '[class*="option"] *, [class*="option"]' })
  )
}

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
    const { userEvent } = renderWithProviders(
      <BillingSettingsPage organizationId="org-1" client={client} access="billing" alerts={false} />
    )
    expect(await screen.findByText('Billing currency')).toBeInTheDocument()
    // Not billed in EUR yet and no suggestion: the field shows USD, the form is not changed.
    expect(screen.getByText('Your invoices are in USD.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    await pickCurrency(userEvent, 'EUR')
    expect(
      screen.getByText(
        "Changes at your next renewal on Mar 30, 2027; past invoices keep their currency. We'll confirm the change."
      )
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
  })

  it('should keep the saved currency after a save, not suggest EUR again', async () => {
    const save = jest.fn().mockResolvedValue(info({ company: 'Newco SAS' }))
    const client = settingsClient({ saveBillingInfo: save })
    const { userEvent } = renderWithProviders(
      <BillingSettingsPage organizationId="org-1" client={client} access="billing" alerts={false} />
    )
    expect(await screen.findByText(/Suggested for your country/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Discard' }))
    const company = screen.getByDisplayValue('Newco')
    await userEvent.clear(company)
    await userEvent.type(company, 'Newco SAS')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(save).toHaveBeenCalledWith('org-1', expect.not.objectContaining({ currency: 'EUR' })))
    expect(await screen.findByText('Your invoices are in USD.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('should clear a currency error when the country changes the selection', async () => {
    const save = jest
      .fn()
      .mockRejectedValue(new BillingError(409, 'CURRENCY_NOT_AVAILABLE', 'not available in EUR yet'))
    const client = settingsClient({ saveBillingInfo: save })
    const { userEvent } = renderWithProviders(
      <BillingSettingsPage organizationId="org-1" client={client} access="billing" alerts={false} />
    )
    expect(await screen.findByText(/Suggested for your country/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByText('Your plan is not available in EUR yet. Contact us if you need it.')
    ).toBeInTheDocument()
    const country = screen.getByDisplayValue('FR')
    await userEvent.clear(country)
    await userEvent.type(country, 'US')
    expect(
      screen.queryByText('Your plan is not available in EUR yet. Contact us if you need it.')
    ).not.toBeInTheDocument()
    expect(screen.getByText('Your invoices are in USD.')).toBeInTheDocument()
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

  it('should keep the latest currency when an earlier answer arrives last', async () => {
    const pending: Record<string, (o: PlanOptionsWithCurrency) => void> = {}
    const planOptions = jest.fn(
      (_org: string, currency?: string) =>
        new Promise<PlanOptionsWithCurrency>((resolve) => {
          pending[currency ?? 'USD'] = resolve
        })
    )
    const client: PricingClient = {
      mode: 'live',
      publicPlans: jest.fn().mockResolvedValue(publicPlans),
      billingUsage: jest.fn(),
      spendLimits: jest.fn(),
      planOptions,
      quotePlanChange: jest.fn(),
    }
    const { userEvent } = renderWithProviders(
      <PlanChangeFlow organizationId="org-1" client={client} usage={usage} onClose={jest.fn()} onDone={jest.fn()} />
    )
    await act(async () => pending['USD'](optionsIn('USD', 'now')))
    await screen.findByText('$374')
    await userEvent.selectOptions(screen.getByLabelText('Currency'), 'option:EUR')
    await userEvent.selectOptions(screen.getByLabelText('Currency'), 'option:USD')
    await waitFor(() => expect(planOptions).toHaveBeenCalledTimes(3))
    // The USD answer (latest choice) first, then the stale EUR one.
    await act(async () => pending['USD'](optionsIn('USD', 'now')))
    await act(async () => pending['EUR'](optionsIn('EUR', 'now')))
    expect(screen.getByText('$374')).toBeInTheDocument()
    expect(screen.queryByText('€349')).not.toBeInTheDocument()
  })

  it('should keep the latest plan options when a card check answers out of order', async () => {
    const noCard = { ...optionsIn('USD', 'now'), payment_method_on_file: false } as PlanOptionsWithCurrency
    const pending: Array<(o: PlanOptionsWithCurrency) => void> = []
    const planOptions = jest.fn(
      () =>
        new Promise<PlanOptionsWithCurrency>((resolve) => {
          pending.push(resolve)
        })
    )
    const clientWith = (): PricingClient => ({
      mode: 'live',
      publicPlans: jest.fn().mockResolvedValue(publicPlans),
      billingUsage: jest.fn(),
      spendLimits: jest.fn(),
      planOptions,
      quotePlanChange: jest.fn().mockResolvedValue(quote),
    })
    let swapClient = () => undefined as void
    function Harness() {
      const [client, setClient] = useState(clientWith)
      swapClient = () => setClient(clientWith())
      return (
        <PlanChangeFlow organizationId="org-1" client={client} usage={usage} onClose={jest.fn()} onDone={jest.fn()} />
      )
    }
    const { userEvent } = renderWithProviders(<Harness />)
    await act(async () => pending[0](noCard))
    await userEvent.click(await screen.findByLabelText(/Starter/))
    await userEvent.click(screen.getByRole('button', { name: 'Review' }))
    await userEvent.click(await screen.findByRole('button', { name: 'I added it, continue' }))
    await waitFor(() => expect(planOptions).toHaveBeenCalledTimes(2))
    // A new client (a refreshed token) reads the options again while the card check is in flight.
    act(() => swapClient())
    await waitFor(() => expect(planOptions).toHaveBeenCalledTimes(3))
    await act(async () => pending[2](noCard))
    await act(async () => pending[1]({ ...noCard, payment_method_on_file: true } as PlanOptionsWithCurrency))
    expect(screen.getByRole('button', { name: 'I added it, continue' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument()
  })

  it('should not review the old currency while the new prices load', async () => {
    const pending: Record<string, (o: PlanOptionsWithCurrency) => void> = {}
    const planOptions = jest.fn(
      (_org: string, currency?: string) =>
        new Promise<PlanOptionsWithCurrency>((resolve) => {
          pending[currency ?? 'USD'] = resolve
        })
    )
    const client: PricingClient = {
      mode: 'live',
      publicPlans: jest.fn().mockResolvedValue(publicPlans),
      billingUsage: jest.fn(),
      spendLimits: jest.fn(),
      planOptions,
      quotePlanChange: jest.fn(),
    }
    const { userEvent } = renderWithProviders(
      <PlanChangeFlow organizationId="org-1" client={client} usage={usage} onClose={jest.fn()} onDone={jest.fn()} />
    )
    await act(async () => pending['USD'](optionsIn('USD', 'now')))
    await userEvent.click(await screen.findByLabelText(/Starter/))
    await userEvent.selectOptions(screen.getByLabelText('Currency'), 'option:EUR')
    expect(screen.getByText('Loading plans…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Review' })).toBeDisabled()
    await act(async () => pending['EUR'](optionsIn('EUR', 'now')))
    expect(await screen.findByText('€349')).toBeInTheDocument()
    expect(screen.queryByText('Loading plans…')).not.toBeInTheDocument()
  })

  it('should clear an earlier error once the plans load', async () => {
    const planOptions = jest.fn((_org: string, currency?: string) =>
      currency === 'EUR' ? Promise.reject(new Error('Pricing is down')) : Promise.resolve(optionsIn('USD', 'now'))
    )
    const client: PricingClient = {
      mode: 'live',
      publicPlans: jest.fn().mockResolvedValue(publicPlans),
      billingUsage: jest.fn(),
      spendLimits: jest.fn(),
      planOptions,
      quotePlanChange: jest.fn(),
    }
    const { userEvent } = renderWithProviders(
      <PlanChangeFlow organizationId="org-1" client={client} usage={usage} onClose={jest.fn()} onDone={jest.fn()} />
    )
    await screen.findByText('$374')
    await userEvent.selectOptions(screen.getByLabelText('Currency'), 'option:EUR')
    expect(await screen.findByText(/Pricing is down/)).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Currency'), 'option:USD')
    await waitFor(() => expect(screen.queryByText(/Pricing is down/)).not.toBeInTheDocument())
  })

  it('should not ask for a currency from a staff preview', async () => {
    const planOptions = jest.fn((_org: string, currency?: string) =>
      Promise.resolve(optionsIn(currency ?? 'USD', 'request'))
    )
    const client: PricingClient = {
      mode: 'preview',
      publicPlans: jest.fn().mockResolvedValue(publicPlans),
      billingUsage: jest.fn(),
      spendLimits: jest.fn(),
      planOptions,
      quotePlanChange: jest.fn(),
      changeBillingCurrency: jest.fn(),
    }
    const { userEvent } = renderWithProviders(
      <PlanChangeFlow organizationId="org-1" client={client} usage={usage} onClose={jest.fn()} onDone={jest.fn()} />
    )
    await screen.findByText('$374')
    await userEvent.selectOptions(screen.getByLabelText('Currency'), 'option:EUR')
    expect(await screen.findByRole('button', { name: 'Ask to be billed in EUR' })).toBeDisabled()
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

  it('should show no currency switch when no other currency is available', async () => {
    const only = {
      ...optionsIn('USD', 'now'),
      currencies: [
        { currency: 'USD', mode: 'current' },
        { currency: 'EUR', mode: 'unavailable', code: 'CURRENCY_NOT_AVAILABLE' },
      ],
    } as unknown as PlanOptionsWithCurrency
    const client: PricingClient = {
      mode: 'live',
      publicPlans: jest.fn().mockResolvedValue(publicPlans),
      billingUsage: jest.fn(),
      spendLimits: jest.fn(),
      planOptions: jest.fn().mockResolvedValue(only),
      quotePlanChange: jest.fn(),
    }
    renderWithProviders(
      <PlanChangeFlow organizationId="org-1" client={client} usage={usage} onClose={jest.fn()} onDone={jest.fn()} />
    )
    await screen.findByText('$374')
    expect(screen.queryByLabelText('Currency')).not.toBeInTheDocument()
  })

  it('should send the picked currency and the picked timing together when confirming', async () => {
    const planOptions = jest.fn((_org: string, currency?: string) =>
      Promise.resolve(optionsIn(currency ?? 'USD', 'now'))
    )
    const timed = {
      ...quote,
      quote: { ...quote.quote, effective_at: 'term_end', timings: ['term_end', 'now'] },
      bills: { term_end: quote.bill, now: quote.bill },
    } as unknown as PlanChangeResult
    const changePlan = jest.fn().mockResolvedValue({ ...timed, applied: true })
    const client: PricingClient = {
      mode: 'live',
      publicPlans: jest.fn().mockResolvedValue(publicPlans),
      billingUsage: jest.fn(),
      spendLimits: jest.fn(),
      planOptions,
      quotePlanChange: jest.fn().mockResolvedValue(timed),
      changePlan,
    }
    const { userEvent } = renderWithProviders(
      <PlanChangeFlow organizationId="org-1" client={client} usage={usage} onClose={jest.fn()} onDone={jest.fn()} />
    )
    await screen.findByText('$374')
    await userEvent.selectOptions(screen.getByLabelText('Currency'), 'option:EUR')
    expect(await screen.findByText('€349')).toBeInTheDocument()
    await userEvent.click(screen.getByLabelText(/Starter/))
    await userEvent.click(screen.getByRole('button', { name: 'Review' }))
    await userEvent.click(await screen.findByText('Apply now'))
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() =>
      expect(changePlan).toHaveBeenCalledWith('org-1', 'STARTER_2026', 'month', expect.any(String), {
        currency: 'EUR',
        effectiveAt: 'now',
      })
    )
  })
})

describe('The Console client', () => {
  it('should mount the billing currency calls', () => {
    const calls = pickConsoleCalls(
      createPricingClient({ pricingApiUrl: 'https://billing-api.qovery.com', getToken: () => 't' })
    )
    expect(calls.billingCurrency).toBeDefined()
    expect(calls.changeBillingCurrency).toBeDefined()
    expect(calls.withdrawBillingCurrencyRequest).toBeDefined()
  })
})
