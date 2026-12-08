import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BillingError, type PricingClient, type Promotion, billing } from '@qovery/shared/billing/data-access'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { PromotionCard } from './promo-code'
import { localDate } from './utils/format'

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

// billingUsage carries the promotion once a code is redeemed, like pricing-api.
function client(running: Promotion | null, preview?: () => Promise<{ eligible: boolean; promotion: Promotion }>) {
  let current = running
  return {
    mode: 'preview',
    billingUsage: jest.fn(async () => ({ access: 'billing', promotion: current ?? undefined })),
    previewPromoCode: jest.fn(preview ?? (async () => ({ eligible: true, promotion }))),
    redeemPromoCode: jest.fn(async (): Promise<{ redeemed: boolean; promotion: Promotion }> => {
      current = promotion
      return { redeemed: true, promotion }
    }),
  }
}

const card = (c: ReturnType<typeof client>, readOnly?: boolean) =>
  renderWithProviders(
    <PromotionCard organizationId="org-1" client={c as unknown as PricingClient} readOnly={readOnly} />
  )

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
    // Dates render in the reader's locale (in UTC), so the expected text comes from the same formatter.
    expect(screen.getByText(`If you redeem it now, it runs until ${localDate(promotion.ends_at)}.`)).toBeInTheDocument()
    expect(
      screen.getByText('Then your organization moves to the Free plan; nothing running is removed.')
    ).toBeInTheDocument()
    expect(c.redeemPromoCode).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Redeem' }))

    expect(c.redeemPromoCode).toHaveBeenCalledWith('org-1', 'alan-hack-2026')
    expect(await screen.findByText('Active promotion')).toBeInTheDocument()
    expect(
      screen.getByText(
        `Code ALANHACK2026, from ${localDate(promotion.starts_at)} until ${localDate(promotion.ends_at)}.`
      )
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Promo code')).not.toBeInTheDocument()
  })

  it('does not name a next plan when the offered plan can go on at full price', async () => {
    const continues: Promotion = {
      ...promotion,
      then: {
        kind: 'continue',
        plan: 'FREE_2026',
        plan_name: 'Free',
        detail: 'Then Starter goes on at full price if a card is on file; otherwise your organization moves to Free.',
      },
    }
    const { userEvent } = card(client(null, async () => ({ eligible: true, promotion: continues })))
    await userEvent.type(await screen.findByLabelText('Promo code'), 'ALANHACK2026')
    await userEvent.click(screen.getByRole('button', { name: 'Check code' }))

    expect(await screen.findByText(continues.then.detail)).toBeInTheDocument()
    expect(screen.queryByText('After')).not.toBeInTheDocument()
    expect(screen.queryByText('Free')).not.toBeInTheDocument()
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

  it('keeps the code field disabled while a code is checked, and the Redeem button while it is redeemed', async () => {
    let answerPreview: (v: { eligible: boolean; promotion: Promotion }) => void = () => undefined
    const c = client(
      null,
      () =>
        new Promise((resolve) => {
          answerPreview = resolve
        })
    )
    let answerRedeem: (v: { redeemed: boolean; promotion: Promotion }) => void = () => undefined
    c.redeemPromoCode.mockImplementation(
      () =>
        new Promise((resolve) => {
          answerRedeem = resolve
        })
    )
    const { userEvent } = card(c)
    const field = await screen.findByLabelText('Promo code')
    await userEvent.type(field, 'ALANHACK2026')
    await userEvent.click(screen.getByRole('button', { name: 'Check code' }))

    expect(field).toBeDisabled()
    answerPreview({ eligible: true, promotion })
    await waitFor(() => expect(field).toBeEnabled())

    await userEvent.click(screen.getByRole('button', { name: 'Redeem' }))
    expect(screen.getByRole('button', { name: 'Redeem' })).toBeDisabled()
    expect(c.redeemPromoCode).toHaveBeenCalledTimes(1)
    c.billingUsage.mockResolvedValue({ access: 'billing', promotion })
    answerRedeem({ redeemed: true, promotion })
    expect(await screen.findByText('Active promotion')).toBeInTheDocument()
  })

  it('shows a read-only Qovery admin the running offer, never the field', async () => {
    card(client(promotion), true)
    expect(await screen.findByText('Active promotion')).toBeInTheDocument()
    expect(screen.queryByLabelText('Promo code')).not.toBeInTheDocument()
  })

  it('shows a read-only Qovery admin nothing when no offer runs', async () => {
    const c = client(null)
    card(c, true)
    await waitFor(() => expect(c.billingUsage).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByLabelText('Loading')).not.toBeInTheDocument())
    expect(screen.queryByLabelText('Promo code')).not.toBeInTheDocument()
    expect(screen.queryByText('Redeem a code')).not.toBeInTheDocument()
  })

  it('reads the promotion again on a later visit instead of showing a stale one', async () => {
    const c = client(promotion)
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    // An earlier visit cached a promotion that has since ended.
    queryClient.setQueryData(
      billing.usage({ client: c as unknown as PricingClient, organizationId: 'org-1' }).queryKey,
      { access: 'billing' },
      { updatedAt: Date.now() - 60_000 }
    )
    renderWithProviders(
      <QueryClientProvider client={queryClient}>
        <PromotionCard organizationId="org-1" client={c as unknown as PricingClient} />
      </QueryClientProvider>
    )

    expect(await screen.findByText('Active promotion')).toBeInTheDocument()
    expect(c.billingUsage).toHaveBeenCalledTimes(1)
  })

  it('says the promotion could not be loaded, and loads it again on Retry', async () => {
    const c = client(promotion)
    c.billingUsage.mockRejectedValueOnce(new BillingError(503, 'BILLING_UNAVAILABLE', 'down'))
    const { userEvent } = card(c)

    expect(await screen.findByText('Your promotion could not be loaded')).toBeInTheDocument()
    expect(screen.queryByLabelText('Promo code')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('Active promotion')).toBeInTheDocument()
  })

  it('shows nothing, and reads nothing, when the client cannot redeem codes', () => {
    const c = client(null) as Partial<ReturnType<typeof client>>
    delete c.previewPromoCode
    const { container } = renderWithProviders(
      <PromotionCard organizationId="org-1" client={c as unknown as PricingClient} />
    )
    expect(container).toBeEmptyDOMElement()
    expect(c.billingUsage).not.toHaveBeenCalled()
  })
})
