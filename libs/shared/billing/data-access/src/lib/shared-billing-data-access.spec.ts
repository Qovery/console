import axios from 'axios'
import { BillingError, createPricingClient } from './shared-billing-data-access'

describe('createPricingClient promo codes', () => {
  const post = jest.fn()

  beforeEach(() => {
    post.mockReset()
    jest.spyOn(axios, 'create').mockReturnValue({ post } as unknown as ReturnType<typeof axios.create>)
  })

  afterEach(() => jest.restoreAllMocks())

  it('posts the code to preview and redeem with the user token', async () => {
    post.mockResolvedValue({ status: 200, statusText: 'OK', headers: {}, data: { eligible: true, promotion: {} } })
    const client = createPricingClient({ pricingApiUrl: 'https://billing-api.example/', getToken: () => 'token-1' })

    await client.previewPromoCode!('org-1', 'ALANHACK2026')
    await client.redeemPromoCode!('org-1', 'ALANHACK2026')

    expect(post).toHaveBeenNthCalledWith(
      1,
      '/organization/org-1/promoCode/preview',
      { code: 'ALANHACK2026' },
      { headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-1' } }
    )
    expect(post).toHaveBeenNthCalledWith(
      2,
      '/organization/org-1/promoCode/redeem',
      { code: 'ALANHACK2026' },
      { headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token-1' } }
    )
    expect(post).toHaveBeenCalledTimes(2)
  })

  it('turns a refused code into a BillingError with its code, message and wait', async () => {
    post.mockResolvedValue({
      status: 429,
      statusText: 'Too Many Requests',
      headers: { 'retry-after': '900' },
      data: { code: 'PROMO_CODE_RATE_LIMITED', detail: 'Wait 15 minutes and try again.' },
    })
    const client = createPricingClient({ pricingApiUrl: 'https://billing-api.example' })

    await expect(client.previewPromoCode!('org-1', 'GUESS')).rejects.toEqual(
      expect.objectContaining({ code: 'PROMO_CODE_RATE_LIMITED', status: 429, retryAfter: 900 })
    )
    await expect(client.previewPromoCode!('org-1', 'GUESS')).rejects.toBeInstanceOf(BillingError)
  })
})
