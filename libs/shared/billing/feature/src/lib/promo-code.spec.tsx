import { BillingError, type PricingClient, type Promotion } from '@qovery/shared/billing/data-access'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { PromotionCard } from './promo-code'

const promotion: Promotion = {
  code: 'ALANHACK2026',
  summary: '3 months of Starter free',
  plan: 'STARTER_2026',
  plan_name: 'Starter',
  percent_off: 100,
  months: 3,
  grants: [],
  starts_at: '2026-12-02T10:00:00Z',
  ends_at: '2027-03-02T10:00:00Z',
  then: {
    kind: 'free',
    plan: 'FREE_2026',
    plan_name: 'Free',
    detail: 'Then your organization moves to the Free plan; nothing running is removed.',
  },
}

function client(running: Promotion | null, preview?: () => Promise<{ eligible: boolean; promotion: Promotion }>) {
  return {
    mode: 'preview',
    billingUsage: jest.fn(async () => ({ access: 'billing', promotion: running ?? undefined })),
    previewPromoCode: jest.fn(preview ?? (async () => ({ eligible: true, promotion }))),
    redeemPromoCode: jest.fn(async () => ({ redeemed: true, promotion })),
  }
}

const card = (c: ReturnType<typeof client>) =>
  renderWithProviders(<PromotionCard organizationId="org-1" client={c as unknown as PricingClient} />)

describe('PromotionCard', () => {
  it('checks a code first, then redeems it and shows the active promotion', async () => {
    const c = client(null)
    const { userEvent } = card(c)
    const field = await screen.findByLabelText('Promo code')
    expect(screen.getByRole('button', { name: 'Check code' })).toBeDisabled()

    await userEvent.type(field, 'alan-hack-2026')
    await userEvent.click(screen.getByRole('button', { name: 'Check code' }))

    expect(c.previewPromoCode).toHaveBeenCalledWith('org-1', 'alan-hack-2026')
    expect(await screen.findByText('3 months of Starter free')).toBeInTheDocument()
    expect(screen.getByText(/If you redeem it now, it runs until Mar 2, 2027/)).toBeInTheDocument()
    expect(
      screen.getByText('Then your organization moves to the Free plan; nothing running is removed.')
    ).toBeInTheDocument()
    expect(c.redeemPromoCode).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Redeem' }))

    expect(c.redeemPromoCode).toHaveBeenCalledWith('org-1', 'alan-hack-2026')
    expect(await screen.findByText('Active promotion')).toBeInTheDocument()
    expect(screen.getByText(/Code ALANHACK2026, from Dec 2, 2026 until Mar 2, 2027/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Promo code')).not.toBeInTheDocument()
  })

  it('says in plain words why a code is refused, and redeems nothing', async () => {
    const c = client(null, async () => {
      throw new BillingError(
        403,
        'PROMO_CODE_NOT_ELIGIBLE',
        'This code is for organizations created on or after December 1, 2026.'
      )
    })
    const { userEvent } = card(c)
    await userEvent.type(await screen.findByLabelText('Promo code'), 'ALANHACK2026')
    await userEvent.click(screen.getByRole('button', { name: 'Check code' }))

    expect(
      await screen.findByText('This code is for organizations created on or after December 1, 2026.')
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Redeem' })).not.toBeInTheDocument()
    expect(c.redeemPromoCode).not.toHaveBeenCalled()
  })

  it('shows the running offer instead of the field', async () => {
    card(client(promotion))
    expect(await screen.findByText('Active promotion')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('Free')).toBeInTheDocument())
    expect(screen.queryByLabelText('Promo code')).not.toBeInTheDocument()
  })

  it('shows nothing when the client cannot redeem codes', async () => {
    const c = client(null) as Partial<ReturnType<typeof client>>
    delete c.previewPromoCode
    const { container } = renderWithProviders(
      <PromotionCard organizationId="org-1" client={c as unknown as PricingClient} />
    )
    await waitFor(() => expect(c.billingUsage).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })
})
