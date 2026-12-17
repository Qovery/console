import type { BillingUsage, PricingClient } from '@qovery/shared/billing/data-access'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { PlanChangeFlow } from './plan-change'

const usage = {
  plan: { code: 'STARTER_2026', name: 'Starter' },
  billing: { period: 'month', currency: 'USD', term_end: '2026-12-31T00:00:00Z' },
} as unknown as BillingUsage

const quote = {
  direction: 'upgrade',
  effective_at: 'term_end',
  timings: ['term_end', 'now'],
  can_apply: true,
  conflicts: [],
  currency: 'USD',
  period: 'month',
  plan_amount: 89900,
  total: 89900,
  projected_overage: 0,
  kept_addons: [],
  auto_addons: [],
  message: '',
}
const bill = (dueToday: number, effectiveOn: string) => ({
  due_today: dueToday,
  charge_today: dueToday,
  currency: 'USD',
  effective_on: effectiveOn,
})

const client = {
  mode: 'preview',
  publicPlans: async () => ({ plans: [] }),
  planOptions: async () => ({
    currency: 'USD',
    period: 'month',
    term_end: '2026-12-31T00:00:00Z',
    payment_method_on_file: true,
    results: [
      { plan: { code: 'STARTER_2026', name: 'Starter' }, current: true, highlights: [] },
      { plan: { code: 'GROWTH_2026', name: 'Growth' }, current: false, highlights: [], quote },
    ],
  }),
  quotePlanChange: async () => ({
    quote,
    bill: bill(0, '2026-12-31'),
    bills: { term_end: bill(0, '2026-12-31'), now: bill(40000, '2026-12-01') },
  }),
} as unknown as PricingClient

describe('PlanChangeFlow', () => {
  it('confirms the timing picked in a preview, not the quote default', async () => {
    const { userEvent } = renderWithProviders(
      <PlanChangeFlow
        organizationId="org-1"
        client={client}
        usage={usage}
        preselect="GROWTH_2026"
        onClose={jest.fn()}
        onDone={jest.fn()}
      />
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Review' }))
    await userEvent.click(await screen.findByText('Apply now'))
    await userEvent.click(screen.getByRole('button', { name: /Confirm and pay/ }))

    expect(await screen.findByText('Preview: this is what the customer would get')).toBeInTheDocument()
    expect(screen.getByText(/from today\. Nothing was changed\./)).toBeInTheDocument()
  })
})
