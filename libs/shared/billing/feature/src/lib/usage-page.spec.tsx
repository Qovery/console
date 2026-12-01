import type { BillingUsage, Entitlement } from 'qovery-pricing-typescript-axios'
import { BillingError, type PricingClient } from '@qovery/shared/billing/data-access'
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

  it.each([
    [403, 'NOT_AN_ORGANIZATION_MEMBER', true],
    [500, 'INTERNAL', false],
  ] as const)('handles HTTP %s when loading builds for another contract organization', async (status, code, hidden) => {
    const message = 'Could not load build usage.'
    const client = {
      ...readOnlyClient(),
      usageHistory: jest.fn().mockResolvedValue({
        organization_id: 'org-northwind',
        access: 'billing',
        from: '2026-10-01',
        to: '2026-10-31',
        granularity: 'month',
        periods: ['2026-10'],
        organizations: [
          { id: 'org-northwind', name: 'Northwind' },
          { id: 'org-contoso', name: 'Contoso' },
        ],
        notes: [],
        series: [],
      }),
      buildUsage: jest.fn((organizationId: string) =>
        organizationId === 'org-contoso'
          ? Promise.reject(new BillingError(status, code, message))
          : new Promise(() => undefined)
      ),
    }
    const { userEvent } = renderWithProviders(
      <UsagePage organizationId="org-northwind" client={client} offers="none" />
    )
    const organizationPicker = await screen.findByRole('combobox', { name: 'Organization' })

    await userEvent.selectOptions(organizationPicker, screen.getByRole('option', { name: 'Contoso' }))

    expect(screen.getByRole('region', { name: 'Usage history' })).toBeInTheDocument()
    await waitFor(() => expect(Boolean(screen.queryByRole('region', { name: 'Build and deploy usage' }))).toBe(!hidden))
    await waitFor(() => expect(screen.queryByText(message)?.getAttribute('role')).toBe(hidden ? undefined : 'alert'))

    await userEvent.selectOptions(organizationPicker, screen.getByRole('option', { name: 'Northwind' }))
    expect(screen.getByRole('region', { name: 'Build and deploy usage' })).toBeInTheDocument()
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
