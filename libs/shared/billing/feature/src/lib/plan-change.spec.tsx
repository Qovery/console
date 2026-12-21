import type { BillingUsage, PlanOptions, Quote, WireTransfer } from 'qovery-pricing-typescript-axios'
import { BillingError, type PricingClient } from '@qovery/shared/billing/data-access'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { PlanChangeFlow } from './plan-change'

const quote: Quote = {
  direction: 'upgrade',
  from: 'growth',
  to: 'scale',
  period: 'year',
  currency: 'USD',
  effective_at: 'now',
  plan_amount: 249900,
  total: 249900,
  projected_overage: 0,
  kept_addons: [],
  auto_addons: [],
  conflicts: [],
  can_apply: true,
  message: '',
}

const usage = {
  organization_id: 'org-1',
  access: 'billing',
  plan: { code: 'growth', name: 'Growth', version: 1, legacy: false },
  billing: { period: 'year', currency: 'USD', term_end: '2027-03-30', locked: false },
} as BillingUsage

const options = (payment_method_on_file: boolean): PlanOptions =>
  ({
    segment: 'smb',
    self_serve: true,
    currency: 'USD',
    period: 'year',
    change: { available: true },
    scheduled_change: null,
    term_end: '2027-03-30T00:00:00Z',
    billing_channel: 'chargebee',
    payment_method_on_file,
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
        quote,
      },
    ],
  }) as PlanOptions

const view = (over: Partial<WireTransfer> = {}): WireTransfer => ({
  payment_mode: 'card',
  available: { available: true },
  request: null,
  bank_details: null,
  ...over,
})

const accepted = view({
  payment_mode: 'wire_transfer',
  available: { available: false, code: 'ALREADY_WIRE_TRANSFER' },
})

const client = (over: Partial<PricingClient> = {}): PricingClient => ({
  mode: 'live',
  publicPlans: jest.fn().mockResolvedValue({ plans: [] }),
  billingUsage: jest.fn(),
  spendLimits: jest.fn(),
  planOptions: jest.fn().mockResolvedValue(options(false)),
  quotePlanChange: jest.fn().mockResolvedValue({ applied: false, quote }),
  changePlan: jest.fn().mockResolvedValue({ applied: true, quote }),
  wireTransfer: jest.fn().mockResolvedValue(view()),
  requestWireTransfer: jest.fn().mockResolvedValue(view({ available: { available: false } })),
  ...over,
})

/** Opens the flow on the card step: Scale costs more and no card is on file. */
async function openCardStep(c: PricingClient) {
  const rendered = renderWithProviders(
    <PlanChangeFlow organizationId="org-1" client={c} usage={usage} onClose={jest.fn()} onDone={jest.fn()} />
  )
  await rendered.userEvent.click(await screen.findByRole('radio', { name: /scale/i }))
  await rendered.userEvent.click(screen.getByRole('button', { name: 'Review' }))
  expect(await screen.findByRole('heading', { name: /Add a payment method|Pay by bank transfer/ })).toBeInTheDocument()
  return rendered
}

describe('PlanChangeFlow bank transfer', () => {
  it('should send a bank transfer request from the card step and show it as waiting', async () => {
    const c = client({
      requestWireTransfer: jest.fn().mockResolvedValue(
        view({
          available: { available: false, code: 'REQUEST_OPEN' },
          request: {
            id: 7,
            status: 'open',
            message: '',
            requested_by: 'owner@northwind.example',
            requested_at: '2026-12-06T09:00:00Z',
            decided_at: null,
            note: '',
          },
        })
      ),
    })
    const { userEvent } = await openCardStep(c)

    await userEvent.click(await screen.findByRole('button', { name: 'Pay by bank transfer instead' }))
    expect(
      screen.getByText('Pay the new plan by card, or ask Qovery to let you pay by bank transfer.')
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))

    expect(await screen.findByText('Request sent')).toBeInTheDocument()
    expect(
      screen.getByText('Your bank transfer request is waiting for Qovery. To change the plan now, add a card.')
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pay by bank transfer instead' })).not.toBeInTheDocument()
  })

  it('should continue to the review once the transfer is accepted, without asking for a card', async () => {
    const planOptions = jest.fn().mockResolvedValueOnce(options(false)).mockResolvedValue(options(true))
    const c = client({ planOptions, wireTransfer: jest.fn().mockResolvedValue(accepted) })
    const { userEvent } = await openCardStep(c)

    expect(await screen.findByRole('heading', { name: 'Pay by bank transfer' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add a payment method' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Confirm' }))

    expect(c.changePlan).toHaveBeenCalledWith('org-1', 'scale', 'year', expect.any(String), undefined)
  })

  it('should say so when the accepted transfer is not active on the billing account yet', async () => {
    const c = client({ wireTransfer: jest.fn().mockResolvedValue(accepted) })
    const { userEvent } = await openCardStep(c)

    await userEvent.click(await screen.findByRole('button', { name: 'Continue' }))

    expect(
      await screen.findByText(
        'Your bank transfer is not active on your billing account yet. Try again in a minute, or contact us.'
      )
    ).toBeInTheDocument()
  })

  it('should still offer a request when the status cannot be read', async () => {
    await openCardStep(client({ wireTransfer: jest.fn().mockRejectedValue(new Error('Network Error')) }))

    expect(await screen.findByRole('button', { name: 'Pay by bank transfer instead' })).toBeInTheDocument()
  })

  it('should close the request form when going back', async () => {
    const { userEvent } = await openCardStep(client())

    await userEvent.click(await screen.findByRole('button', { name: 'Pay by bank transfer instead' }))
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    await userEvent.click(screen.getByRole('button', { name: 'Review' }))

    expect(await screen.findByRole('button', { name: 'Pay by bank transfer instead' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Send request' })).not.toBeInTheDocument()
  })
})

const timingUsage = {
  plan: { code: 'STARTER_2026', name: 'Starter' },
  billing: { period: 'month', currency: 'USD', term_end: '2026-12-31T00:00:00Z' },
} as unknown as BillingUsage

const timingQuote = {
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
const timingBill = (dueToday: number, effectiveOn: string) => ({
  due_today: dueToday,
  charge_today: dueToday,
  currency: 'USD',
  effective_on: effectiveOn,
})

const timingBills = { term_end: timingBill(0, '2026-12-31'), now: timingBill(40000, '2026-12-01') }

const timingClient = {
  mode: 'preview',
  publicPlans: async () => ({ plans: [] }),
  planOptions: async () => ({
    currency: 'USD',
    period: 'month',
    term_end: '2026-12-31T00:00:00Z',
    payment_method_on_file: true,
    results: [
      { plan: { code: 'STARTER_2026', name: 'Starter' }, current: true, highlights: [] },
      { plan: { code: 'GROWTH_2026', name: 'Growth' }, current: false, highlights: [], quote: timingQuote },
    ],
  }),
  quotePlanChange: async () => ({
    quote: timingQuote,
    bill: timingBill(0, '2026-12-31'),
    bills: timingBills,
  }),
} as unknown as PricingClient

describe('PlanChangeFlow timing', () => {
  it('confirms the timing picked in a preview, not the quote default', async () => {
    const { userEvent } = renderWithProviders(
      <PlanChangeFlow
        organizationId="org-1"
        client={timingClient}
        usage={timingUsage}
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
  const liveClient = (changePlan: jest.Mock, bills = timingBills) =>
    ({
      ...timingClient,
      mode: 'live',
      quotePlanChange: async () => ({ quote: timingQuote, bill: bills.term_end, bills }),
      changePlan,
    }) as unknown as PricingClient

  async function openTimingReview(c: PricingClient) {
    const rendered = renderWithProviders(
      <PlanChangeFlow
        organizationId="org-1"
        client={c}
        usage={timingUsage}
        preselect="GROWTH_2026"
        onClose={jest.fn()}
        onDone={jest.fn()}
      />
    )
    await rendered.userEvent.click(await screen.findByRole('button', { name: 'Review' }))
    return rendered
  }

  it('should use a new idempotency key when the timing changes after a failed confirm', async () => {
    const changePlan = jest
      .fn()
      .mockRejectedValueOnce(new BillingError(503, 'UNAVAILABLE', 'Unavailable'))
      .mockResolvedValue({ applied: true, quote: timingQuote })
    const { userEvent } = await openTimingReview(liveClient(changePlan))

    await userEvent.click(await screen.findByText('Apply now'))
    await userEvent.click(screen.getByRole('button', { name: /Confirm and pay/ }))
    await waitFor(() => expect(changePlan).toHaveBeenCalledTimes(1))
    await userEvent.click(screen.getByText(/At renewal on/))
    await userEvent.click(await screen.findByRole('button', { name: 'Schedule the change' }))

    await waitFor(() => expect(changePlan).toHaveBeenCalledTimes(2))
    expect(changePlan.mock.calls[1][3]).not.toBe(changePlan.mock.calls[0][3])
    expect(changePlan.mock.calls[0][4]).toEqual({ effectiveAt: 'now' })
    expect(changePlan.mock.calls[1][4]).toEqual({ effectiveAt: 'term_end' })
  })

  it('should keep the idempotency key when the same timing is confirmed again', async () => {
    const changePlan = jest
      .fn()
      .mockRejectedValueOnce(new BillingError(503, 'UNAVAILABLE', 'Unavailable'))
      .mockResolvedValue({ applied: true, quote: timingQuote })
    const { userEvent } = await openTimingReview(liveClient(changePlan))

    await userEvent.click(await screen.findByRole('button', { name: 'Schedule the change' }))
    await waitFor(() => expect(changePlan).toHaveBeenCalledTimes(1))
    await userEvent.click(await screen.findByRole('button', { name: 'Schedule the change' }))

    await waitFor(() => expect(changePlan).toHaveBeenCalledTimes(2))
    expect(changePlan.mock.calls[1][3]).toBe(changePlan.mock.calls[0][3])
  })

  it('should describe "Apply now" in the currency of its own bill', async () => {
    const eurBills = {
      term_end: timingBill(0, '2026-12-31'),
      now: { ...timingBill(40000, '2026-12-01'), currency: 'EUR' },
    }
    await openTimingReview(liveClient(jest.fn(), eurBills))

    expect(await screen.findByText(/€.*charged today/)).toBeInTheDocument()
  })
  const renewalOnly = () => {
    const renewalQuote = { ...timingQuote, timings: ['term_end'] }
    const planOptions = async () => ({
      currency: 'USD',
      period: 'month',
      term_end: '2026-12-31T00:00:00Z',
      payment_method_on_file: true,
      results: [
        { plan: { code: 'STARTER_2026', name: 'Starter' }, current: true, highlights: [] },
        { plan: { code: 'GROWTH_2026', name: 'Growth' }, current: false, highlights: [], quote: renewalQuote },
      ],
    })
    const quotePlanChange = async () => ({ quote: renewalQuote, bill: timingBill(0, '2026-12-31') })
    return { renewalQuote, planOptions, quotePlanChange }
  }

  it('should say a renewal-only change applies at the renewal and confirm it without a timing choice', async () => {
    const { renewalQuote, planOptions, quotePlanChange } = renewalOnly()
    const changePlan = jest.fn().mockResolvedValue({ applied: true, quote: renewalQuote })
    const c = { ...liveClient(changePlan), planOptions, quotePlanChange } as unknown as PricingClient
    const { userEvent } = await openTimingReview(c)

    expect(await screen.findByText(/Plan changes apply at your renewal/)).toBeInTheDocument()
    expect(screen.queryByText('Apply now')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Schedule the change' }))

    await waitFor(() =>
      expect(changePlan).toHaveBeenCalledWith('org-1', 'GROWTH_2026', 'month', expect.any(String), undefined)
    )
  })

  it('should flag the plans of the picker by when they apply', async () => {
    renderWithProviders(
      <PlanChangeFlow
        organizationId="org-1"
        client={timingClient}
        usage={timingUsage}
        onClose={jest.fn()}
        onDone={jest.fn()}
      />
    )

    expect(await screen.findByText('Now or at your renewal')).toBeInTheDocument()
  })

  it('should flag a plan that only applies at the renewal', async () => {
    const { planOptions } = renewalOnly()
    const c = { ...timingClient, planOptions } as unknown as PricingClient
    renderWithProviders(
      <PlanChangeFlow organizationId="org-1" client={c} usage={timingUsage} onClose={jest.fn()} onDone={jest.fn()} />
    )

    expect(await screen.findByText('From your renewal')).toBeInTheDocument()
  })

  it('should hold "Apply now" back while the usage limits are not met', async () => {
    const blocked = { ...timingQuote, conflicts: [{ resource: 'clusters' }] }
    const c = {
      ...timingClient,
      quotePlanChange: async () => ({ quote: blocked, bill: timingBill(0, '2026-12-31'), bills: timingBills }),
    } as unknown as PricingClient
    await openTimingReview(c)

    expect(await screen.findByText('Sort out the limits below first.')).toBeInTheDocument()
  })

  it('should say nothing is due today when applying now costs nothing', async () => {
    const free = { term_end: timingBill(0, '2026-12-31'), now: timingBill(0, '2026-12-01') }
    await openTimingReview(liveClient(jest.fn(), free))

    expect(await screen.findByText('Nothing to pay today. New limits apply at once.')).toBeInTheDocument()
  })

  it('should say a previewed renewal change applies at the end of the term', async () => {
    const { userEvent } = await openTimingReview(timingClient)

    await userEvent.click(screen.getByRole('button', { name: 'Schedule the change' }))

    expect(await screen.findByText(/at the end of the term\. Nothing was changed\./)).toBeInTheDocument()
  })

  it('should open a direct review that offers the timing and confirms with it', async () => {
    const changePlan = jest.fn().mockResolvedValue({ applied: true, quote: timingQuote })
    const { userEvent } = renderWithProviders(
      <PlanChangeFlow
        organizationId="org-1"
        client={liveClient(changePlan)}
        usage={timingUsage}
        preselect="GROWTH_2026"
        direct
        onClose={jest.fn()}
        onDone={jest.fn()}
      />
    )

    await userEvent.click(await screen.findByText('Apply now'))
    await userEvent.click(screen.getByRole('button', { name: /Confirm and pay/ }))

    await waitFor(() =>
      expect(changePlan).toHaveBeenCalledWith('org-1', 'GROWTH_2026', 'month', expect.stringMatching(/.+/), {
        effectiveAt: 'now',
      })
    )
  })
})
