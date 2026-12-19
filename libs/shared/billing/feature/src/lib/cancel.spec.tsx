import type { Cancellation } from 'qovery-pricing-typescript-axios'
import type { PricingClient } from '@qovery/shared/billing/data-access'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { CancelDialog, PlannedBanners } from './cancel'

it('requires a selected reason before cancellation, without requiring written feedback', async () => {
  const cancel = jest.fn().mockResolvedValue({ status: 'cancelled' })
  const client = { mode: 'live', cancel } as unknown as PricingClient
  const view: Cancellation = {
    organization_name: 'Northwind',
    mode: 'cancel',
    unavailable: null,
    billing_channel: 'chargebee',
    term_end: '2026-12-01',
    ends_on: '2026-12-01',
    notice_days: 0,
    notice_deadline: null,
    support_days: 0,
    support_until: '',
    after_end: [],
    reasons: [{ code: 'other', label: 'Something else' }],
    current: null,
  }
  const onDone = jest.fn()
  const onClose = jest.fn()
  const { userEvent } = renderWithProviders(
    <CancelDialog organizationId="org-a" client={client} view={view} onDone={onDone} onClose={onClose} />
  )
  expect(cancel).not.toHaveBeenCalled()
  expect(screen.queryByLabelText(/Type .* to confirm/)).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Cancel subscription', exact: true })).toBeDisabled()
  await userEvent.click(screen.getByRole('radio', { name: 'Something else' }))
  await userEvent.click(screen.getByRole('button', { name: 'Cancel subscription', exact: true }))
  expect(cancel).toHaveBeenCalledWith('org-a', { confirm: 'Northwind', reason: 'other', feedback: undefined })
  expect(onDone).toHaveBeenCalled()
  expect(onClose).toHaveBeenCalled()
})

describe('PlannedBanners scheduled plan change', () => {
  const scheduled = { name: 'Starter', effective_on: '2026-12-31' }
  const render = (change: object) => {
    const client = { mode: 'live', keepPlan: jest.fn().mockResolvedValue({}) } as unknown as PricingClient
    return renderWithProviders(
      <PlannedBanners organizationId="org-a" client={client} scheduled={change as never} onChanged={jest.fn()} />
    )
  }

  it('offers to keep the current plan for a change the customer scheduled', async () => {
    render(scheduled)

    expect(await screen.findByRole('button', { name: 'Keep my current plan' })).toBeInTheDocument()
    expect(screen.queryByText(/agreed with Qovery/)).not.toBeInTheDocument()
  })

  it('says a change agreed with Qovery goes through the account manager', async () => {
    render({ ...scheduled, by_qovery: true })

    expect(await screen.findByText(/agreed with Qovery/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Keep my current plan' })).not.toBeInTheDocument()
  })
})
