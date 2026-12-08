import axios, { type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios'
import type {
  BillingUsage,
  Cancellation,
  Credits,
  PlanOptions,
  PlanProposal,
  Quote,
  Reactivation,
  UsageHistoryData,
} from 'qovery-pricing-typescript-axios'
import { createPricingClient } from '@qovery/shared/billing/data-access'
import { pickConsoleCalls, usePricingClient } from '@qovery/shared/billing/feature'
import { renderWithProviders, screen, waitFor, within } from '@qovery/shared/util-tests'
import { SettingsBillingUsage, getBillingSettingsLinks, hasBillingRole } from './settings-billing-usage'

const mockShowChat = jest.fn()
const mockNavigate = jest.fn()

jest.mock('@qovery/shared/billing/feature', () => ({
  ...jest.requireActual('@qovery/shared/billing/feature'),
  usePricingClient: jest.fn(),
}))
jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useDocumentTitle: jest.fn(),
  useSupportChat: () => ({ showChat: mockShowChat }),
}))
jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-northwind' }),
  useNavigate: () => mockNavigate,
}))

const originalAdapter = axios.defaults.adapter

afterEach(() => {
  axios.defaults.adapter = originalAdapter
})

const jsonResponse = (status: number, data: unknown) => ({ status, data, statusText: '', headers: {} })

type Route = (config: InternalAxiosRequestConfig) => ReturnType<typeof jsonResponse>
type AdapterMock = jest.Mock<ReturnType<AxiosAdapter>, [InternalAxiosRequestConfig]>

const mockPricingApi = (
  billingUsage: () => Promise<ReturnType<typeof jsonResponse>>,
  routes: Record<string, Route> = {}
) => {
  const adapter: AdapterMock = jest.fn(async (config: InternalAxiosRequestConfig) => {
    const path = new URL(axios.getUri(config)).pathname
    const route = Object.entries(routes).find(([suffix]) => path.endsWith(suffix))?.[1]
    const response = path.endsWith('/billingUsage')
      ? await billingUsage()
      : route?.(config) ?? jsonResponse(404, { code: 'NOT_FOUND', detail: 'not found' })
    return { ...response, config }
  })
  axios.defaults.adapter = adapter
  jest.mocked(usePricingClient).mockReturnValue(
    pickConsoleCalls(
      createPricingClient({
        pricingApiUrl: 'https://billing-api.qovery.com',
        getToken: () => 'user-token',
      })
    )
  )
  return adapter
}

const baseUsage: BillingUsage = {
  organization_id: 'org-northwind',
  generated_at: '2026-11-01',
  access: 'billing',
  plan: { code: 'growth', name: 'Growth', version: 1, legacy: false },
  billing: {
    period: 'year',
    cadence: 'annual',
    currency: 'USD',
    term_start: '2026-03-30',
    term_end: '2027-03-30',
    status: 'active',
    locked: false,
  },
  entitlements: [],
  organization_usage: {},
  deployments: { from: '2026-10-01', to: '2026-10-31', deployments: 0, build_minutes: 0, deploy_minutes: 0, days: [] },
  prepaid_credits: [],
  status: { status: 'ok' },
  notes: [],
}

const memberUsage: BillingUsage = { ...baseUsage, access: 'member' }

const mockUsage = (usage = baseUsage, routes?: Record<string, Route>) =>
  mockPricingApi(async () => jsonResponse(200, usage), routes)

const calledPaths = (adapter: AdapterMock) =>
  adapter.mock.calls.map(([config]) => new URL(axios.getUri(config)).pathname)

const quote = (to: string, total: number): Quote => ({
  direction: 'upgrade',
  from: 'growth',
  to,
  period: 'year',
  currency: 'USD',
  effective_at: 'now',
  plan_amount: total,
  total,
  projected_overage: 0,
  kept_addons: [],
  auto_addons: [],
  conflicts: [],
  can_apply: true,
  message: '',
})

const planOptions = (change: PlanOptions['change'] = { available: true }): PlanOptions => ({
  segment: 'smb',
  self_serve: true,
  currency: 'USD',
  period: 'year',
  change,
  scheduled_change: null,
  term_end: '2026-12-01T00:00:00Z',
  billing_channel: 'chargebee',
  payment_method_on_file: true,
  results: [
    {
      plan: { code: 'growth', name: 'Growth', description: '', rank: 2, public: true, legacy: false },
      version: 1,
      current: true,
      highlights: [],
    },
    {
      plan: { code: 'scale', name: 'Scale', description: '', rank: 3, public: true, legacy: false },
      version: 1,
      current: false,
      highlights: [],
      quote: quote('scale', 249900),
    },
  ],
})

const cancellation = (unavailable: Cancellation['unavailable'] = null): Cancellation => ({
  organization_name: 'Northwind',
  mode: unavailable ? 'unavailable' : 'cancel',
  unavailable,
  billing_channel: 'chargebee',
  term_end: '2026-12-01T00:00:00Z',
  ends_on: '2026-12-01T00:00:00Z',
  notice_days: 0,
  notice_deadline: null,
  support_days: 30,
  support_until: '2026-12-31T00:00:00Z',
  after_end: [],
  reasons: [{ code: 'other', label: 'Something else' }],
  current: null,
})

const usageHistory: UsageHistoryData = {
  organization_id: 'org-northwind',
  access: 'billing',
  from: '2026-11-01',
  to: '2026-11-20',
  granularity: 'day',
  periods: ['2026-11-19', '2026-11-20'],
  data_since: '2026-09-01',
  organizations: [{ id: 'org-northwind', name: 'Northwind' }],
  series: [],
  notes: [],
}

const credits: Credits = {
  organization_id: 'org-northwind',
  currency: 'USD',
  buy: { available: true },
  payment_method_on_file: true,
  options: [
    {
      sku: 'deploy.minutes',
      name: 'Deployment minutes',
      unit: 'minutes',
      unit_price: 16,
      allowance: 8000,
      min: 100,
      max: 156200,
      step: 100,
      packs: [1000, 5000, 10000],
    },
  ],
  balances: [
    {
      sku: 'deploy.minutes',
      name: 'Deployment minutes',
      unit: 'minutes',
      bought: 5000,
      balance: 5000,
      drawing: 0,
      remaining: 5000,
      expires_on: null,
    },
  ],
  purchases: [
    {
      id: 1,
      date: '2026-11-20T08:00:00Z',
      sku: 'deploy.minutes',
      name: 'Deployment minutes',
      unit: 'minutes',
      quantity: 5000,
      unit_price: 16,
      amount: 80000,
      currency: 'USD',
      by: 'owner@northwind.example',
      source: 'console',
      invoice_id: 'INV-7',
    },
  ],
  auto_reload: [],
}

const creditQuote = (quantity: number) => ({
  applied: false,
  quote: {
    sku: 'deploy.minutes',
    name: 'Deployment minutes',
    unit: 'minutes',
    quantity,
    annual: false,
    currency: 'USD',
    unit_price: 16,
    amount: quantity * 16,
    payg_amount: quantity * 16,
    saving: 0,
    balance_after: 5000 + quantity,
    expires_on: null,
    tax_note: 'Before tax.',
  },
  buy: { available: true },
})

const reactivation: Reactivation = {
  ended: true,
  ended_on: '2026-11-17',
  mode: 'reactivate',
  unavailable: null,
  currency: 'USD',
  period: 'year',
  last_plan: { code: 'GROWTH_2026', name: 'Growth' },
  default_plan: 'GROWTH_2026',
  plans: [
    {
      code: 'GROWTH_2026',
      name: 'Growth',
      description: '',
      rank: 2,
      prices: [
        { currency: 'USD', period: 'month', amount: 89900 },
        { currency: 'USD', period: 'year', amount: 1078800 },
      ],
    },
  ],
  payment_method_on_file: true,
  current: null,
}

const reactivationQuote = {
  plan: 'GROWTH_2026',
  name: 'Growth',
  period: 'year',
  currency: 'USD',
  charge_today: 1078800,
  starts_on: '2026-11-20',
  next_renewal_on: '2027-11-20',
  next_invoice: 1078800,
  estimated: true,
  tax_note: 'Before tax.',
}

const sentTo = (adapter: AdapterMock, suffix: string) =>
  adapter.mock.calls
    .filter(([config]) => config.url?.endsWith(suffix) && config.method === 'post')
    .map(([config]) => ({
      body: JSON.parse(config.data),
      key: config.headers.get('Idempotency-Key'),
    }))

const journeyRoutes = (change?: PlanOptions['change'], unavailable?: Cancellation['unavailable']) => ({
  '/planOptions': () => jsonResponse(200, planOptions(change)),
  '/planChange': () => jsonResponse(200, { applied: false, quote: quote('scale', 249900) }),
  '/cancellation': () => jsonResponse(200, cancellation(unavailable)),
  '/usageHistory': () => jsonResponse(200, usageHistory),
})

const proposal: PlanProposal = {
  id: 7,
  plan: { code: 'scale', name: 'Scale', version: 1 },
  period: 'year',
  currency: 'USD',
  sender_name: 'Ada Lovelace',
  message: 'Scale covers your clusters without add-ons.',
  headline: 'about $2,400 less a year at your current usage',
  concession: { kind: 'discount', percent: 10, months: 6, label: '10% off the plan and add-ons for 6 months' },
  current: { plan_name: 'Growth', yearly: 1078800 },
  proposed: { plan_name: 'Scale', yearly: 838800 },
  differences: [],
  status: 'sent',
  expires_at: '2026-12-21T23:59:59Z',
  sent_at: '2026-11-21T10:00:00Z',
  snooze_days: [3, 7, 14],
  dismiss_reasons: [{ value: 'price', label: 'The price' }],
  change: { available: true },
}

const proposalRoutes = () => ({
  ...journeyRoutes(),
  '/proposals': () => jsonResponse(200, { proposal }),
  '/proposals/7/view': () => jsonResponse(204, null),
  '/proposals/7/dismiss': () => jsonResponse(200, { status: 'dismissed' }),
  '/proposals/7/snooze': () => jsonResponse(200, { status: 'snoozed', snoozed_until: '2026-11-28T10:00:00Z' }),
  '/proposals/7/accept': () =>
    jsonResponse(200, {
      applied: false,
      quote: quote('scale', 224910),
      concession: { label: '10% off the plan and add-ons for 6 months', percent: 10, amount: 24990 },
    }),
})

const bodyOf = (adapter: AdapterMock, suffix: string) => sentTo(adapter, suffix).map(({ body }) => body)

describe('SettingsBillingUsage', () => {
  it('should call pricing-api with the user token', async () => {
    const adapter = mockUsage()
    renderWithProviders(<SettingsBillingUsage />)

    expect(await screen.findByText('Growth')).toBeInTheDocument()
    const config = adapter.mock.calls.find(([config]) => config.url?.endsWith('/billingUsage'))?.[0]
    expect(axios.getUri(config)).toBe('https://billing-api.qovery.com/organization/org-northwind/billingUsage')
    expect(config?.headers.get('Authorization')).toBe('Bearer user-token')
  })

  it('should draw Usage with SettingsHeading, its buttons on the right and the alerts under it', async () => {
    mockUsage(baseUsage, {
      ...journeyRoutes(),
      '/invoices': () =>
        jsonResponse(200, {
          invoices: [
            {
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
              lines: [],
            },
          ],
          next_offset: '',
          billing_channel: 'chargebee',
          actions_available: true,
        }),
    })
    renderWithProviders(<SettingsBillingUsage />)

    // The same h1 as Invoices and Billing, in a SettingsHeading that holds the description and both buttons
    await screen.findByRole('button', { name: 'Change plan' })
    const title = screen.getByRole('heading', { level: 1, name: 'Usage' })
    const header = title.closest('.border-b') as HTMLElement
    expect(within(header).getByText(/Your plan and monthly consumption/)).toHaveClass('max-w-2xl')
    expect(await within(header).findByRole('button', { name: 'Change plan' })).toBeInTheDocument()
    expect(within(header).getByRole('button', { name: 'Compare plans' })).toBeInTheDocument()

    const alert = await screen.findByRole('button', { name: 'View invoices' })
    expect(header.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(header).not.toContainElement(alert)
  })

  it('should send plan, cancellation and history calls to pricing-api, never offers or email preferences', async () => {
    const adapter = mockUsage(baseUsage, journeyRoutes())
    renderWithProviders(<SettingsBillingUsage />)

    expect(await screen.findByRole('button', { name: 'Change plan' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /compare plans/i })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Cancel subscription' })).toBeInTheDocument()

    const paths = calledPaths(adapter)
    expect(paths).toEqual(
      expect.arrayContaining([
        '/organization/org-northwind/planOptions',
        '/organization/org-northwind/cancellation',
        '/organization/org-northwind/usageHistory',
      ])
    )
    expect(paths.some((path) => /offers|emailPreferences|upgradeRequests/.test(path))).toBe(false)
    for (const [config] of adapter.mock.calls) {
      expect(axios.getUri(config)).toMatch(/^https:\/\/billing-api\.qovery\.com\/organization\/org-northwind\//)
      expect(config.headers.get('Authorization')).toBe('Bearer user-token')
    }
  })

  it('should link to Settings, Notifications, Billing for the email preferences instead of showing the toggles', async () => {
    const adapter = mockUsage(memberUsage)
    const { userEvent } = renderWithProviders(<SettingsBillingUsage />)

    expect(await screen.findByText('Email notifications')).toBeInTheDocument()
    expect(screen.getByText('Choose which billing emails you receive.')).toBeInTheDocument()
    expect(screen.queryByText('Email preferences')).not.toBeInTheDocument()
    expect(calledPaths(adapter).some((path) => path.endsWith('/emailPreferences'))).toBe(false)

    await userEvent.click(screen.getByRole('button', { name: 'Configure' }))

    expect(mockNavigate).toHaveBeenCalledWith({
      to: '/organization/$organizationId/settings/notifications',
      params: { organizationId: 'org-northwind' },
    })
  })

  it('should quote a plan change with a dry run before anything is applied', async () => {
    const adapter = mockUsage(baseUsage, journeyRoutes())
    const { userEvent } = renderWithProviders(<SettingsBillingUsage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Change plan' }))
    await userEvent.click(await screen.findByRole('radio', { name: /scale/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Review' }))

    expect(bodyOf(adapter, '/planChange')).toEqual([expect.objectContaining({ plan: 'scale', dry_run: true })])
  })

  const wireOpen = {
    payment_mode: 'card',
    available: { available: false, code: 'REQUEST_OPEN' },
    request: {
      id: 7,
      status: 'open',
      message: 'Yearly, by wire',
      requested_by: 'owner@northwind.example',
      requested_at: '2026-12-06T09:00:00Z',
      decided_at: null,
      note: '',
    },
    bank_details: null,
  }

  it('should offer to pay by bank transfer when a plan change asks for a card, and send the request', async () => {
    const adapter = mockUsage(baseUsage, {
      ...journeyRoutes(),
      '/planOptions': () => jsonResponse(200, { ...planOptions(), payment_method_on_file: false }),
      '/wireTransferRequest': (config) =>
        config.method === 'post'
          ? jsonResponse(201, wireOpen)
          : jsonResponse(200, {
              payment_mode: 'card',
              available: { available: true },
              request: null,
              bank_details: null,
            }),
    })
    const { userEvent } = renderWithProviders(<SettingsBillingUsage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Change plan' }))
    await userEvent.click(await screen.findByRole('radio', { name: /scale/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Review' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Pay by bank transfer instead' }))
    await userEvent.type(screen.getByLabelText('Message (optional)'), 'Yearly, by wire')
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))

    expect(await screen.findByText('Request sent')).toBeInTheDocument()
    expect(bodyOf(adapter, '/wireTransferRequest')).toEqual([{ message: 'Yearly, by wire' }])
    expect(bodyOf(adapter, '/planChange')).toEqual([expect.objectContaining({ dry_run: true })])
  })

  it('should confirm a plan change without a card once the bank transfer is accepted', async () => {
    let wireAccepted = false
    const adapter = mockUsage(baseUsage, {
      ...journeyRoutes(),
      // pricing-api counts an organization paying by bank transfer as having a payment method.
      '/planOptions': () => jsonResponse(200, { ...planOptions(), payment_method_on_file: wireAccepted }),
      // Already accepted for this organization (Qovery accepted it since): asking returns the accepted view.
      '/wireTransferRequest': (config) => {
        if (config.method !== 'post')
          return jsonResponse(200, {
            payment_mode: 'card',
            available: { available: true },
            request: null,
            bank_details: null,
          })
        wireAccepted = true
        return jsonResponse(200, {
          ...wireOpen,
          payment_mode: 'wire_transfer',
          available: { available: false, code: 'ALREADY_WIRE_TRANSFER' },
          request: { ...wireOpen.request, status: 'accepted' },
        })
      },
    })
    const { userEvent } = renderWithProviders(<SettingsBillingUsage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Change plan' }))
    await userEvent.click(await screen.findByRole('radio', { name: /scale/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Review' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Pay by bank transfer instead' }))
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    expect(
      await screen.findByText('You pay by bank transfer: continue to review and confirm the change.')
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add a payment method' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Confirm' }))

    expect(bodyOf(adapter, '/planChange')).toEqual([
      expect.objectContaining({ dry_run: true }),
      expect.objectContaining({ plan: 'scale', dry_run: false }),
    ])
  })

  it('should say so when the accepted bank transfer is not active on the billing account yet', async () => {
    mockUsage(baseUsage, {
      ...journeyRoutes(),
      '/planOptions': () => jsonResponse(200, { ...planOptions(), payment_method_on_file: false }),
      '/wireTransferRequest': (config) =>
        config.method === 'post'
          ? jsonResponse(200, { ...wireOpen, request: { ...wireOpen.request, status: 'accepted' } })
          : jsonResponse(200, {
              payment_mode: 'card',
              available: { available: true },
              request: null,
              bank_details: null,
            }),
    })
    const { userEvent } = renderWithProviders(<SettingsBillingUsage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Change plan' }))
    await userEvent.click(await screen.findByRole('radio', { name: /scale/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Review' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Pay by bank transfer instead' }))
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Continue' }))

    expect(
      await screen.findByText(
        'Your bank transfer is not active on your billing account yet. Try again in a minute, or contact us.'
      )
    ).toBeInTheDocument()
  })

  it('should still offer to pay by bank transfer when its status cannot be read', async () => {
    mockUsage(baseUsage, {
      ...journeyRoutes(),
      '/planOptions': () => jsonResponse(200, { ...planOptions(), payment_method_on_file: false }),
      '/wireTransferRequest': () => jsonResponse(503, { code: 'BILLING_UNAVAILABLE', detail: 'chargebee timeout' }),
    })
    const { userEvent } = renderWithProviders(<SettingsBillingUsage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Change plan' }))
    await userEvent.click(await screen.findByRole('radio', { name: /scale/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Review' }))

    expect(await screen.findByRole('button', { name: 'Pay by bank transfer instead' })).toBeInTheDocument()
  })

  it('should close the bank transfer form when going back from the card step', async () => {
    mockUsage(baseUsage, {
      ...journeyRoutes(),
      '/planOptions': () => jsonResponse(200, { ...planOptions(), payment_method_on_file: false }),
      '/wireTransferRequest': () =>
        jsonResponse(200, { payment_mode: 'card', available: { available: true }, request: null, bank_details: null }),
    })
    const { userEvent } = renderWithProviders(<SettingsBillingUsage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Change plan' }))
    await userEvent.click(await screen.findByRole('radio', { name: /scale/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Review' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Pay by bank transfer instead' }))
    expect(
      screen.getByText('Pay the new plan by card, or ask Qovery to let you pay by bank transfer.')
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    await userEvent.click(screen.getByRole('button', { name: 'Review' }))

    expect(await screen.findByRole('button', { name: 'Pay by bank transfer instead' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Send request' })).not.toBeInTheDocument()
  })

  it('should not offer a second bank transfer request when one is already waiting', async () => {
    mockUsage(baseUsage, {
      ...journeyRoutes(),
      '/planOptions': () => jsonResponse(200, { ...planOptions(), payment_method_on_file: false }),
      '/wireTransferRequest': () => jsonResponse(200, wireOpen),
    })
    const { userEvent } = renderWithProviders(<SettingsBillingUsage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Change plan' }))
    await userEvent.click(await screen.findByRole('radio', { name: /scale/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Review' }))

    expect(await screen.findByText('Request sent')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pay by bank transfer instead' })).not.toBeInTheDocument()
  })

  it('should open the support chat when a change or a cancellation needs sales', async () => {
    mockShowChat.mockClear()
    mockUsage(
      baseUsage,
      journeyRoutes(
        { available: false, code: 'SELF_SERVE_UNAVAILABLE' },
        { available: false, code: 'SELF_SERVE_UNAVAILABLE' }
      )
    )
    const { userEvent } = renderWithProviders(<SettingsBillingUsage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Contact us to cancel' }))
    expect(mockShowChat).toHaveBeenCalledTimes(1)

    await userEvent.click(screen.getByRole('button', { name: 'Change plan' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Contact us' }))
    expect(mockShowChat).toHaveBeenCalledTimes(2)
  })

  it('should show the overdue alert once, under the page heading, and link it to the invoices page', async () => {
    mockNavigate.mockClear()
    mockUsage(baseUsage, {
      '/invoices': () =>
        jsonResponse(200, {
          invoices: [
            {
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
              lines: [],
            },
          ],
          next_offset: '',
          billing_channel: 'chargebee',
          actions_available: true,
        }),
    })
    const { userEvent } = renderWithProviders(<SettingsBillingUsage />)

    // findByRole fails when the alert shows twice
    await userEvent.click(await screen.findByRole('button', { name: 'View invoices' }))
    expect(mockNavigate).toHaveBeenCalledWith({
      to: '/organization/$organizationId/settings/invoices',
      params: { organizationId: 'org-northwind' },
    })
  })

  it('should not read plan options or the cancellation for members', async () => {
    const adapter = mockUsage(memberUsage, journeyRoutes())
    renderWithProviders(<SettingsBillingUsage />)

    expect(await screen.findByText('Growth')).toBeInTheDocument()
    const paths = calledPaths(adapter)
    expect(paths.some((path) => /planOptions|cancellation|credits|reactivation/.test(path))).toBe(false)
    expect(screen.queryByRole('button', { name: 'Change plan' })).not.toBeInTheDocument()
  })

  it('should show prepaid credits and buy them with a quote first, then the review key', async () => {
    const adapter = mockUsage(baseUsage, {
      '/credits': (config) => {
        if (config.method !== 'post') return jsonResponse(200, credits)
        const body = JSON.parse(config.data)
        return body.dry_run
          ? jsonResponse(200, creditQuote(body.quantity))
          : jsonResponse(201, { applied: true, quote: creditQuote(body.quantity).quote, credits })
      },
    })
    const { userEvent } = renderWithProviders(<SettingsBillingUsage />)

    expect(await screen.findByText('Prepaid credits')).toBeInTheDocument()
    expect(screen.getByText('owner@northwind.example')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Buy credits' }))
    await userEvent.click(await screen.findByRole('button', { name: /^Pay \$160 now$/ }, { timeout: 3000 }))

    const posts = sentTo(adapter, '/credits')
    expect(posts[0]).toEqual({ body: { sku: 'deploy.minutes', quantity: 1000, dry_run: true }, key: undefined })
    const buy = posts.find((p) => p.body.dry_run === false)
    expect(buy?.body).toEqual({ sku: 'deploy.minutes', quantity: 1000, dry_run: false })
    expect(buy?.key).toEqual(expect.any(String))
  })

  it('should price discounts with a dry run and send the request with the terms accepted', async () => {
    const view = {
      organization_id: 'org-northwind',
      availability: { available: true },
      currency: 'USD',
      period: 'year',
      price: 1078800,
      annual_price: 1078800,
      max_percent: 35,
      discounts: [
        {
          id: 'logo',
          label: 'Logo rights',
          percent: 3,
          gives: 'Your logo on qovery.com',
          requires: [],
          excludes: [],
          term_months: 0,
        },
        {
          id: 'case-study',
          label: 'Public case study',
          percent: 5,
          gives: 'A published story',
          requires: [],
          excludes: [],
          term_months: 0,
        },
      ],
      granted: [],
      requests: [],
    }
    const discountQuote = {
      ids: ['logo', 'case-study'],
      points: 8,
      percent: 8,
      max_percent: 35,
      capped: false,
      currency: 'USD',
      period: 'year',
      price_before: 1078800,
      price_after: 992496,
      saving: 86304,
      annual_before: 1078800,
      annual_after: 992496,
      discount_until: '2027-11-20',
      term_months: 0,
    }
    const adapter = mockUsage(baseUsage, {
      '/discounts': () => jsonResponse(200, view),
      '/discounts/quote': () => jsonResponse(200, discountQuote),
      '/discountRequests': () => jsonResponse(201, { ...view, discounts: [] }),
    })
    const { userEvent } = renderWithProviders(<SettingsBillingUsage />)

    const toggle = await screen.findByRole('button', { name: /Available discounts/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByText('Up to 8% off')).toBeInTheDocument()
    await userEvent.click(toggle)
    expect(screen.getByRole('button', { name: /Available discounts/ })).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(screen.getByText('Logo rights'))
    await userEvent.click(screen.getByText('Public case study'))
    expect(await screen.findByText('$9,925')).toBeInTheDocument()
    const request = screen.getByRole('button', { name: 'Request discount' })
    expect(request).toBeDisabled()
    await userEvent.click(screen.getByText(/I agree to deliver what each discount asks for/))
    await userEvent.click(request)

    expect(sentTo(adapter, '/discounts/quote').at(-1)?.body).toEqual({ ids: ['logo', 'case-study'], dry_run: true })
    expect(sentTo(adapter, '/discountRequests')[0].body).toEqual({
      ids: ['logo', 'case-study'],
      message: '',
      accept_terms: true,
    })
  })

  it('should show a plan proposal to billing roles and review it through the proposal, with its concession', async () => {
    const adapter = mockUsage(baseUsage, proposalRoutes())
    const { userEvent } = renderWithProviders(<SettingsBillingUsage />)

    expect(
      await screen.findByText('Ada Lovelace from Qovery suggests Scale: about $2,400 less a year at your current usage')
    ).toBeInTheDocument()
    // Each display is reported for Qovery staff, with where it showed
    await waitFor(() => expect(bodyOf(adapter, '/proposals/7/events')).toEqual([{ event: 'seen', source: 'card' }]))

    await userEvent.click(screen.getByRole('button', { name: 'Review' }))
    expect(await screen.findByText(/already taken off above/)).toBeInTheDocument()
    await waitFor(() =>
      expect(bodyOf(adapter, '/proposals/7/events')).toContainEqual({ event: 'review_opened', source: 'card' })
    )
    expect(bodyOf(adapter, '/proposals/7/accept')).toEqual([{ dry_run: true }])
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(sentTo(adapter, '/proposals/7/accept')).toEqual([
      { body: { dry_run: true }, key: undefined },
      { body: { dry_run: false }, key: expect.any(String) },
    ])
    expect(sentTo(adapter, '/proposals/7/accept')[1].key).not.toBe('')
    expect(calledPaths(adapter).some((path) => path.endsWith('/planChange'))).toBe(false)
  })

  it('should dismiss a plan proposal with a reason and hide it', async () => {
    const adapter = mockUsage(baseUsage, proposalRoutes())
    const { userEvent } = renderWithProviders(<SettingsBillingUsage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Dismiss' }))
    await userEvent.click(screen.getByText('The price'))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Dismiss' }))

    expect(bodyOf(adapter, '/proposals/7/dismiss')).toEqual([{ reason: 'price' }])
    await waitFor(() => expect(screen.queryByText(/from Qovery suggests Scale/)).not.toBeInTheDocument())
  })

  it('should snooze a plan proposal for the chosen time and hide it', async () => {
    const adapter = mockUsage(baseUsage, proposalRoutes())
    const { userEvent } = renderWithProviders(<SettingsBillingUsage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Remind me later' }))
    await userEvent.click(screen.getByRole('button', { name: '1 week' }))

    expect(bodyOf(adapter, '/proposals/7/snooze')).toEqual([{ days: 7 }])
    await waitFor(() => expect(screen.queryByText(/from Qovery suggests Scale/)).not.toBeInTheDocument())
  })

  it('should not read plan proposals for members', async () => {
    const adapter = mockUsage(memberUsage, proposalRoutes())
    renderWithProviders(<SettingsBillingUsage />)

    expect(await screen.findByText('Growth')).toBeInTheDocument()
    expect(calledPaths(adapter).some((path) => path.includes('/proposals'))).toBe(false)
  })

  it('should open the proposal review from the email link', async () => {
    const originalUrl = window.location.href
    window.history.pushState({}, '', '/organization/org-northwind/settings/usage?proposal=7')
    try {
      const adapter = mockUsage(baseUsage, proposalRoutes())
      renderWithProviders(<SettingsBillingUsage />)

      expect(await screen.findByText(/already taken off above/)).toBeInTheDocument()
      expect(bodyOf(adapter, '/proposals/7/accept')).toEqual([{ dry_run: true }])
      expect(calledPaths(adapter).filter((path) => path.endsWith('/proposals'))).toHaveLength(1)
      // An email link without a source is the email: the click, then the review opened
      const events = () => bodyOf(adapter, '/proposals/7/events') as { event: string }[]
      await waitFor(() =>
        expect(events().filter((e) => e.event !== 'seen')).toEqual([
          { event: 'email_clicked', source: 'email' },
          { event: 'review_opened', source: 'email' },
        ])
      )
    } finally {
      window.history.replaceState({}, '', originalUrl)
    }
  })

  it('should report a review opened from the top bar link', async () => {
    const originalUrl = window.location.href
    window.history.pushState({}, '', '/organization/org-northwind/settings/usage?proposal=7&source=bar')
    try {
      const adapter = mockUsage(baseUsage, proposalRoutes())
      renderWithProviders(<SettingsBillingUsage />)

      expect(await screen.findByText(/already taken off above/)).toBeInTheDocument()
      const events = () => bodyOf(adapter, '/proposals/7/events') as { event: string }[]
      await waitFor(() =>
        expect(events().filter((e) => e.event !== 'seen')).toEqual([{ event: 'review_opened', source: 'bar' }])
      )
    } finally {
      window.history.replaceState({}, '', originalUrl)
    }
  })

  it('should open the yearly offer review from the email link, on the plan that replaces the legacy one', async () => {
    const originalUrl = window.location.href
    window.history.pushState({}, '', '/organization/org-northwind/settings/usage?offer=yearly')
    try {
      const usage = {
        ...baseUsage,
        plan: { ...baseUsage.plan, legacy: true },
        billing: { ...baseUsage.billing, period: 'month' as const, cadence: 'monthly' as const },
        yearly_offer: {
          kind: 'upgrade',
          plan: 'growth',
          plan_name: 'Growth',
          to_plan: 'scale',
          to_plan_name: 'Scale',
          currency: 'USD',
          today_year: 1078800,
          yearly: 2499000,
          first_year: 1999200,
          percent: 20,
          discount: false,
          gains: [],
          changes: [],
        },
      }
      const adapter = mockUsage(usage, journeyRoutes())
      renderWithProviders(<SettingsBillingUsage />)

      expect(await screen.findByText('Check what changes and what you pay before you confirm.')).toBeInTheDocument()
      expect(bodyOf(adapter, '/planChange')).toEqual([expect.objectContaining({ plan: 'scale', period: 'year' })])
    } finally {
      window.history.replaceState({}, '', originalUrl)
    }
  })

  it('should show members their prepaid balances, never prices or the buy button', async () => {
    const usage = {
      ...memberUsage,
      prepaid_credits: [
        { sku: 'deploy.minutes', name: 'Deployment minutes', unit: 'minutes', balance: 5000, remaining: 4200 },
      ],
    }
    const adapter = mockUsage(usage, { '/credits': () => jsonResponse(200, credits) })
    renderWithProviders(<SettingsBillingUsage />)

    expect(await screen.findByText('Prepaid credits')).toBeInTheDocument()
    expect(screen.getByText(/4,200 minutes left/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Buy credits' })).not.toBeInTheDocument()
    expect(calledPaths(adapter).some((path) => path.endsWith('/credits'))).toBe(false)
  })

  it('should offer to reactivate an ended subscription and confirm with the review key', async () => {
    const ended = { ...baseUsage, billing: { ...baseUsage.billing, status: 'cancelled', locked: true } }
    const adapter = mockUsage(ended, {
      ...journeyRoutes({ available: false, code: 'SUBSCRIPTION_ENDED' }),
      '/reactivation': (config) => {
        if (config.method !== 'post') return jsonResponse(200, reactivation)
        return JSON.parse(config.data).dry_run
          ? jsonResponse(200, { applied: false, quote: reactivationQuote, mode: 'reactivate', unavailable: null })
          : jsonResponse(200, { applied: true, status: 'reactivated', quote: reactivationQuote })
      },
    })
    const { userEvent } = renderWithProviders(<SettingsBillingUsage />)

    expect(await screen.findByText('Your subscription ended on Nov 17, 2026')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Change plan' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reactivate' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Review' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Reactivate and pay $10,788' }))
    expect(await screen.findByText('You are on Growth again')).toBeInTheDocument()

    const posts = sentTo(adapter, '/reactivation')
    expect(posts[0]).toEqual({ body: { plan: 'GROWTH_2026', period: 'year', dry_run: true }, key: undefined })
    expect(posts[1].body).toEqual({ plan: 'GROWTH_2026', period: 'year', dry_run: false })
    expect(posts[1].key).toEqual(expect.any(String))
  })

  it.each(['billing', 'member'] as const)('shows the usage amounts only to billing roles (%s)', async (access) => {
    mockUsage({
      ...baseUsage,
      access,
      estimate: {
        plan: 'Growth',
        currency: 'USD',
        period: 'year',
        term_end: '2027-03-30',
        lines: [],
        total: 1078800,
      },
      usage_insights: {
        from: '2026-10-01',
        to: '2026-10-31',
        series: [],
        deployment_months: [
          {
            month: '2026-10',
            deployments: 3,
            build_minutes: 5,
            deploy_minutes: 10,
            minutes: 15,
            included: 8000,
            over_minutes: 0,
            cost: 0,
          },
        ],
        projection: [
          {
            sku: 'deploy.minutes',
            name: 'Deployment minutes',
            unit: 'minutes',
            used: 10,
            included: 8000,
            projected: 20,
            projected_over: 0,
            days_elapsed: 15,
            days_in_month: 31,
            daily_pace: 1,
          },
        ],
        value: {
          currency: 'USD',
          monthly_fee: 89900,
          included_value: 128000,
          used_value: 122512,
          lines: [
            {
              sku: 'deploy.minutes',
              name: 'Deployment minutes',
              unit: 'minutes',
              used: 7657,
              included: 8000,
              unit_price: 16,
              included_value: 128000,
              used_value: 122512,
            },
          ],
          per_unit: [{ label: 'per deployment', sku: 'deploy.count', count: 3, amount: 84 }],
        },
      },
    })
    renderWithProviders(<SettingsBillingUsage />)

    expect(await screen.findByText('Growth')).toBeInTheDocument()
    expect(screen.queryByText('At this pace')).not.toBeInTheDocument()
    expect(screen.queryByText('Deployment minutes per month')).not.toBeInTheDocument()
    const showsAmounts = access === 'billing'
    expect(Boolean(screen.queryByText('Estimated bill'))).toBe(showsAmounts)
    expect(Boolean(screen.queryByText('$10,788'))).toBe(showsAmounts)
    expect(screen.queryByText('What your plan covers')).not.toBeInTheDocument()
    expect(screen.queryByText(/per deployment/)).not.toBeInTheDocument()
  })

  it('should explain an organization not linked to a billing account', async () => {
    mockPricingApi(() =>
      Promise.resolve(jsonResponse(404, { code: 'ORGANIZATION_NOT_LINKED', detail: 'no plan', status: 404 }))
    )
    const { userEvent } = renderWithProviders(<SettingsBillingUsage />)

    expect(await screen.findByText('No plan details for this organization yet')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Contact support' }))
    expect(mockShowChat).toHaveBeenCalled()
  })

  it('should explain a user who is not a member', async () => {
    mockPricingApi(() =>
      Promise.resolve(jsonResponse(403, { code: 'NOT_AN_ORGANIZATION_MEMBER', detail: 'no access', status: 403 }))
    )
    renderWithProviders(<SettingsBillingUsage />)

    expect(await screen.findByText("You do not have access to this organization's usage")).toBeInTheDocument()
  })

  it('should explain an expired session', async () => {
    mockPricingApi(() => Promise.resolve(jsonResponse(401, { code: 'UNAUTHORIZED', detail: 'no token', status: 401 })))
    renderWithProviders(<SettingsBillingUsage />)

    expect(await screen.findByText('Your session has expired')).toBeInTheDocument()
  })

  it('should let the user retry after a network error', async () => {
    let calls = 0
    mockPricingApi(() => {
      calls += 1
      return calls <= 3 ? Promise.reject(new Error('Network Error')) : Promise.resolve(jsonResponse(200, baseUsage))
    })
    const { userEvent } = renderWithProviders(<SettingsBillingUsage />)

    expect(await screen.findByText('Plan and usage could not be loaded', {}, { timeout: 10_000 })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Growth')).toBeInTheDocument()
  }, 15_000)
})

describe('pickConsoleCalls', () => {
  it('should mount plan changes, promo codes, cancellation, reactivation, prepaid credits, usage history, build usage, invoice details, discounts, paywalls, plan proposals, email preferences and bank transfer requests, and leave offers out', () => {
    const calls = pickConsoleCalls(
      createPricingClient({
        pricingApiUrl: 'https://billing-api.qovery.com',
        getToken: () => 'user-token',
      })
    )

    for (const name of [
      'planOptions',
      'quotePlanChange',
      'changePlan',
      'billingCurrency',
      'changeBillingCurrency',
      'withdrawBillingCurrencyRequest',
      'keepPlan',
      'previewPromoCode',
      'redeemPromoCode',
      'cancellation',
      'cancel',
      'keepSubscription',
      'usageHistory',
      'credits',
      'quoteCredits',
      'buyCredits',
      'reactivation',
      'quoteReactivation',
      'reactivate',
      'buildUsage',
      'invoices',
      'invoice',
      'discounts',
      'quoteDiscounts',
      'requestDiscounts',
      'withdrawDiscountRequest',
      'gates',
      'gateEvent',
      'trials',
      'startTrial',
      'setTrialContinue',
      'quoteAddon',
      'buyAddon',
      'requestUpgrade',
      'proposals',
      'viewProposal',
      'proposalEvent',
      'snoozeProposal',
      'dismissProposal',
      'quoteProposal',
      'acceptProposal',
      'emailPreferences',
      'setEmailPreference',
      'wireTransfer',
      'requestWireTransfer',
    ] as const) {
      expect(calls[name]).toEqual(expect.any(Function))
    }
    for (const name of ['offers', 'offerEvent', 'acceptOffer'] as const) {
      expect(calls[name]).toBeUndefined()
    }
  })
})

describe('getBillingSettingsLinks', () => {
  it('should list usage, invoices and billing for billing roles', () => {
    expect(getBillingSettingsLinks('/organization/1/settings', true)).toEqual([
      { title: 'Usage', to: '/organization/1/settings/usage' },
      { title: 'Invoices', to: '/organization/1/settings/invoices' },
      { title: 'Billing', to: '/organization/1/settings/billing' },
    ])
  })

  it('should only list usage for other roles', () => {
    expect(getBillingSettingsLinks('/organization/1/settings', false)).toEqual([
      { title: 'Usage', to: '/organization/1/settings/usage' },
    ])
  })
})

describe('hasBillingRole', () => {
  it.each(['owner', 'admin', 'billing'])('should accept the %s role of the organization', (role) => {
    expect(hasBillingRole([`organization:org-1:${role}`], 'org-1')).toBe(true)
  })

  it('should accept Qovery admins', () => {
    expect(hasBillingRole(['admin'], 'org-1')).toBe(true)
  })

  it.each([
    [['organization:org-1:viewer']],
    [['organization:org-1:devops']],
    [['organization:org-2:owner']],
    [['organization:org-10:owner']],
    [['organization:org-1:owner-custom']],
    [['xorganization:org-1:admin']],
    [[]],
  ])('should refuse %j', (roles) => {
    expect(hasBillingRole(roles, 'org-1')).toBe(false)
  })
})
