import axios, { type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios'
import { BillingError, createPricingClient } from './shared-billing-data-access'

describe('createPricingClient promo codes', () => {
  const originalAdapter = axios.defaults.adapter
  const adapter = jest.fn<ReturnType<AxiosAdapter>, [InternalAxiosRequestConfig]>()

  beforeEach(() => {
    adapter.mockReset()
    axios.defaults.adapter = adapter
  })

  afterEach(() => {
    axios.defaults.adapter = originalAdapter
  })

  it('posts the code to preview and redeem with the user token', async () => {
    adapter.mockImplementation(async (config) => ({
      config,
      status: 200,
      statusText: 'OK',
      headers: {},
      data: { eligible: true, promotion: {} },
    }))
    const client = createPricingClient({ pricingApiUrl: 'https://billing-api.example/', getToken: () => 'token-1' })

    await client.previewPromoCode!('org-1', 'ALANHACK2026')
    await client.redeemPromoCode!('org-1', 'ALANHACK2026')

    expect(adapter).toHaveBeenCalledTimes(2)
    expect(adapter.mock.calls.map(([config]) => axios.getUri(config))).toEqual([
      'https://billing-api.example/organization/org-1/promoCode/preview',
      'https://billing-api.example/organization/org-1/promoCode/redeem',
    ])
    for (const [config] of adapter.mock.calls) {
      expect(config.method).toBe('post')
      expect(JSON.parse(config.data)).toEqual({ code: 'ALANHACK2026' })
      expect(config.headers.get('Authorization')).toBe('Bearer token-1')
      expect(config.headers.get('Content-Type')).toBe('application/json')
    }
  })

  it('turns a refused code into a BillingError with its code, message and wait', async () => {
    adapter.mockImplementation(async (config) => ({
      config,
      status: 429,
      statusText: 'Too Many Requests',
      headers: { 'retry-after': '900' },
      data: { code: 'PROMO_CODE_RATE_LIMITED', detail: 'Wait 15 minutes and try again.' },
    }))
    const client = createPricingClient({ pricingApiUrl: 'https://billing-api.example' })

    await expect(client.previewPromoCode!('org-1', 'GUESS')).rejects.toEqual(
      expect.objectContaining({ code: 'PROMO_CODE_RATE_LIMITED', status: 429, retryAfter: 900 })
    )
    await expect(client.previewPromoCode!('org-1', 'GUESS')).rejects.toBeInstanceOf(BillingError)
  })
})
