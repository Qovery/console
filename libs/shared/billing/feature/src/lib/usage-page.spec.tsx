import type { BillingUsage, Entitlement, PlanProposal } from 'qovery-pricing-typescript-axios'
import type { PricingClient } from '@qovery/shared/billing/data-access'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { UsagePage } from './usage-page'

const limit = {
  kind: 'limit',
  mode: 'hard',
  value: 10,
  used: 2,
  over: false,
  customer_note: '',
  lifecycle: 'ga',
  overage_unit_price: 0,
} satisfies Omit<Entitlement, 'sku' | 'name' | 'unit'>

const usage: BillingUsage = {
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
  entitlements: [
    { ...limit, sku: 'clusters.managed', name: 'Managed clusters', unit: 'clusters' },
    { ...limit, sku: 'members.seats', name: 'Members', unit: 'members' },
    { ...limit, sku: 'deploy.minutes', name: 'Deployment minutes', unit: 'minutes', kind: 'meter' },
    { ...limit, sku: 'sso', name: 'Single sign-on', unit: '', kind: 'feature', value: false },
  ],
  organization_usage: {},
  deployments: { from: '2026-10-01', to: '2026-10-31', deployments: 0, build_minutes: 0, deploy_minutes: 0, days: [] },
  prepaid_credits: [],
  status: { status: 'ok' },
  notes: [],
}

const readOnlyClient = (overrides: Partial<BillingUsage> = {}): PricingClient => ({
  mode: 'live',
  publicPlans: jest.fn(),
  billingUsage: jest.fn().mockResolvedValue({ ...usage, ...overrides }),
  spendLimits: jest.fn().mockRejectedValue(new Error('no spend limits')),
})

describe('UsagePage', () => {
  it('should render finite allowances without feature tags', async () => {
    renderWithProviders(<UsagePage organizationId="org-northwind" client={readOnlyClient()} offers="none" />)

    expect(await screen.findByText('Growth')).toBeInTheDocument()
    expect(screen.getAllByText('Managed clusters').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Members').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Deployment minutes').length).toBeGreaterThan(0)
    expect(screen.queryByText('Single sign-on')).not.toBeInTheDocument()
  })

  it('hides unlimited allowances', async () => {
    const unlimitedUsage = {
      ...usage,
      entitlements: usage.entitlements.map((e) => ({ ...e, value: 'unlimited' as const })),
    }
    const client = {
      ...readOnlyClient(unlimitedUsage),
      usageHistory: jest.fn().mockReturnValue(new Promise(() => undefined)),
    }
    renderWithProviders(<UsagePage organizationId="org-northwind" client={client} offers="none" />)
    expect(await screen.findByText('Growth')).toBeInTheDocument()
    expect(screen.queryByText('Plan allowances')).not.toBeInTheDocument()
  })

  it('loads one usage view at a time', async () => {
    const client = {
      ...readOnlyClient(),
      usageHistory: jest.fn().mockReturnValue(new Promise(() => undefined)),
      buildUsage: jest.fn().mockReturnValue(new Promise(() => undefined)),
    }
    const { userEvent } = renderWithProviders(
      <UsagePage organizationId="org-northwind" client={client} offers="none" />
    )
    expect(await screen.findByRole('region', { name: 'Usage history' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Build and deploy usage' })).toBeInTheDocument()
    await userEvent.click(screen.getByText('Services', { exact: true }))
    expect(screen.getByRole('region', { name: 'Service usage' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Usage history' })).not.toBeInTheDocument()
    expect(client.buildUsage).toHaveBeenCalled()
  })

  it('should hide plan changes when the client cannot change plans', async () => {
    renderWithProviders(<UsagePage organizationId="org-northwind" client={readOnlyClient()} offers="none" />)

    expect(await screen.findByText('Growth')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /compare plans/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /change plan|ask an admin/i })).not.toBeInTheDocument()
  })

  it('should offer plan changes when the client can change plans', async () => {
    const client = {
      ...readOnlyClient(),
      planOptions: jest.fn().mockReturnValue(new Promise(() => undefined)),
      quotePlanChange: jest.fn(),
      changePlan: jest.fn(),
    }
    renderWithProviders(<UsagePage organizationId="org-northwind" client={client} offers="none" />)

    expect(await screen.findByRole('button', { name: 'Change plan' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /compare plans/i })).toBeInTheDocument()
  })

  it('should show the payment failed banner', async () => {
    const client = readOnlyClient({
      status: { status: 'payment_failed', grace_until: '2026-11-15', message: 'Update your card' },
    })
    renderWithProviders(<UsagePage organizationId="org-northwind" client={client} offers="none" />)

    expect(await screen.findByText('Your last payment failed')).toBeInTheDocument()
  })

  it('should link to the email settings page instead of showing the preferences', async () => {
    const onManageEmails = jest.fn()
    const client = { ...readOnlyClient(), emailPreferences: jest.fn(), setEmailPreference: jest.fn() }
    const { userEvent } = renderWithProviders(
      <UsagePage organizationId="org-northwind" client={client} offers="none" onManageEmails={onManageEmails} />
    )

    expect(await screen.findByText('Email notifications')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Configure' }))

    expect(onManageEmails).toHaveBeenCalledTimes(1)
    expect(client.emailPreferences).not.toHaveBeenCalled()
  })

  it('should hide the email settings link when the client has no email preferences', async () => {
    renderWithProviders(
      <UsagePage organizationId="org-northwind" client={readOnlyClient()} offers="none" onManageEmails={jest.fn()} />
    )

    expect(await screen.findByText('Growth')).toBeInTheDocument()
    expect(screen.queryByText('Email notifications')).not.toBeInTheDocument()
  })
})

it('keeps usage insights available when the optional usage endpoints are absent', async () => {
  const client = readOnlyClient({
    usage_insights: {
      from: '2026-10-01',
      to: '2026-10-31',
      series: [],
      projection: [],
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
    },
  })
  renderWithProviders(<UsagePage organizationId="org-northwind" client={client} offers="none" />)
  expect(await screen.findByText('Deployment minutes per month')).toBeInTheDocument()
  expect(screen.getByText('Organization', { exact: true })).toBeInTheDocument()
})

describe('yearly billing', () => {
  const monthly = {
    plan: { code: 'BUSINESS_2025', name: 'Business 2025', version: 1, legacy: true },
    billing: { ...usage.billing, period: 'month' as const, cadence: 'monthly' as const },
  }
  const offer = {
    kind: 'upgrade',
    plan: 'BUSINESS_2025',
    plan_name: 'Business 2025',
    to_plan: 'SCALE_2026',
    to_plan_name: 'Scale',
    currency: 'USD',
    today_year: 2518800,
    yearly: 3598800,
    first_year: 2879040,
    percent: 20,
    discount: true,
    discount_until: '2027-01-05',
    gains: [],
    changes: [],
  }
  const changeClient = (overrides: Record<string, unknown>) => ({
    ...readOnlyClient(overrides as Partial<BillingUsage>),
    publicPlans: jest.fn().mockResolvedValue({ plans: [] }),
    planOptions: jest
      .fn()
      .mockResolvedValue({ results: [], change: { available: true }, period: 'month', currency: 'USD' }),
    quotePlanChange: jest.fn().mockResolvedValue({
      quote: {
        direction: 'upgrade',
        period: 'year',
        effective_at: 'now',
        currency: 'USD',
        total: 2879040,
        can_apply: true,
        auto_addons: [],
        kept_addons: [],
        conflicts: [],
        projected_overage: 0,
      },
    }),
  })

  it('should offer a legacy plan the move to its successor and open its review in one step', async () => {
    const client = changeClient({ ...monthly, yearly_offer: offer })
    const { userEvent } = renderWithProviders(<UsagePage organizationId="org-arcadia" client={client} offers="none" />)
    expect(await screen.findByText('Move to Scale, billed yearly: 20% off your first year')).toBeInTheDocument()
    expect(screen.queryByText('Save with yearly billing')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Review the move to Scale' }))
    expect(await screen.findByText('Check what changes and what you pay before you confirm.')).toBeInTheDocument()
    expect(client.quotePlanChange).toHaveBeenCalledWith('org-arcadia', 'SCALE_2026', 'year', undefined)
  })

  it('should open the review from the email link', async () => {
    const client = changeClient({ ...monthly, yearly_offer: offer })
    renderWithProviders(
      <UsagePage organizationId="org-arcadia" client={client} offers="none" open={{ modal: 'upgrade', yearly: true }} />
    )
    expect(await screen.findByText('Check what changes and what you pay before you confirm.')).toBeInTheDocument()
    expect(client.quotePlanChange).toHaveBeenCalledWith('org-arcadia', 'SCALE_2026', 'year', undefined)
  })

  it('should not open the review from the email link when the plan cannot change (billed yearly)', async () => {
    const client = changeClient({
      ...monthly,
      billing: { ...monthly.billing, period: 'year', cadence: 'annual' },
      yearly_offer: offer,
    })
    renderWithProviders(
      <UsagePage organizationId="org-arcadia" client={client} offers="none" open={{ modal: 'upgrade', yearly: true }} />
    )
    expect(await screen.findByText('Business 2025')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(client.quotePlanChange).not.toHaveBeenCalled()
  })

  it.each(['scheduled', 'requested'])(
    'should not open the review from the email link when a %s cancellation arrives after the usage',
    async (status) => {
      let resolveCancellation: (c: unknown) => void = () => undefined
      const client = {
        ...changeClient({ ...monthly, yearly_offer: offer }),
        cancellation: jest.fn().mockReturnValue(
          new Promise((resolve) => {
            resolveCancellation = resolve
          })
        ),
      }
      renderWithProviders(
        <UsagePage
          organizationId="org-arcadia"
          client={client}
          offers="none"
          open={{ modal: 'upgrade', yearly: true }}
        />
      )
      expect(await screen.findByText('Business 2025')).toBeInTheDocument()
      await waitFor(() => expect(client.cancellation).toHaveBeenCalled())
      resolveCancellation({ mode: 'available', current: { status } })
      await waitFor(() => expect(screen.queryByText(/billed yearly/)).not.toBeInTheDocument())
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(client.quotePlanChange).not.toHaveBeenCalled()
    }
  )

  it('should open the review from the email link when no cancellation is planned and it arrives after the usage', async () => {
    let resolveCancellation: (c: unknown) => void = () => undefined
    const client = {
      ...changeClient({ ...monthly, yearly_offer: offer }),
      cancellation: jest.fn().mockReturnValue(
        new Promise((resolve) => {
          resolveCancellation = resolve
        })
      ),
    }
    renderWithProviders(
      <UsagePage organizationId="org-arcadia" client={client} offers="none" open={{ modal: 'upgrade', yearly: true }} />
    )
    expect(await screen.findByText('Business 2025')).toBeInTheDocument()
    await waitFor(() => expect(client.cancellation).toHaveBeenCalled())
    resolveCancellation({ mode: 'available', current: null })
    expect(await screen.findByText('Check what changes and what you pay before you confirm.')).toBeInTheDocument()
    expect(client.quotePlanChange).toHaveBeenCalledWith('org-arcadia', 'SCALE_2026', 'year', undefined)
  })

  it('should open the review from the email link when the cancellation read fails', async () => {
    const client = {
      ...changeClient({ ...monthly, yearly_offer: offer }),
      cancellation: jest.fn().mockRejectedValue(new Error('no cancellation')),
    }
    renderWithProviders(
      <UsagePage organizationId="org-arcadia" client={client} offers="none" open={{ modal: 'upgrade', yearly: true }} />
    )
    expect(await screen.findByText('Check what changes and what you pay before you confirm.')).toBeInTheDocument()
  })

  it('should show no yearly card when pricing-api offers none (a legacy plan without a successor)', async () => {
    renderWithProviders(<UsagePage organizationId="org-arcadia" client={changeClient(monthly)} offers="none" />)
    expect(await screen.findByText('Business 2025')).toBeInTheDocument()
    expect(screen.queryByText(/billed yearly|Save with yearly billing/)).not.toBeInTheDocument()
  })
})

it('reports the email click and then the review opened, the second only once the first settled', async () => {
  let settleClick: () => void = () => undefined
  const proposalEvent = jest.fn((_org: string, _id: number, event: string) =>
    event === 'email_clicked' ? new Promise<void>((resolve) => (settleClick = resolve)) : Promise.resolve()
  )
  const client = {
    ...readOnlyClient(),
    publicPlans: jest.fn().mockReturnValue(new Promise(() => undefined)),
    proposals: jest.fn(async () => ({
      proposal: {
        id: 7,
        plan: { code: 'SCALE_2026', name: 'Scale', version: 1 },
        period: 'year',
        currency: 'USD',
        sender_name: 'The Qovery team',
        send_as: 'team',
        message: 'Hi team',
        headline: 'about $2,000 less a year at your current usage',
        concession: null,
        current: { plan_name: 'Growth', yearly: null },
        proposed: { plan_name: 'Scale', yearly: null },
        differences: [],
        status: 'sent',
        expires_at: '2026-12-21T23:59:59Z',
        sent_at: '2026-11-21T10:00:00Z',
        snooze_days: [3, 7, 14],
        dismiss_reasons: [],
      } as unknown as PlanProposal,
    })),
    quoteProposal: jest.fn().mockReturnValue(new Promise(() => undefined)),
    acceptProposal: jest.fn(),
    proposalEvent,
  }
  renderWithProviders(
    <UsagePage organizationId="org-northwind" client={client} offers="none" open={{ modal: 'upgrade', proposal: 7 }} />
  )

  await waitFor(() => expect(proposalEvent).toHaveBeenCalledWith('org-northwind', 7, 'email_clicked', 'email'))
  const reported = () => proposalEvent.mock.calls.map(([, , event]) => event).filter((event) => event !== 'seen')
  expect(reported()).toEqual(['email_clicked'])
  settleClick()
  await waitFor(() => expect(reported()).toEqual(['email_clicked', 'review_opened']))
})
