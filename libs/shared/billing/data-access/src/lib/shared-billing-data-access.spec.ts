import axios, { type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios'
import type { Promotion } from 'qovery-pricing-typescript-axios'
import { BillingError, createPricingClient } from './shared-billing-data-access'

describe('createPricingClient promo codes', () => {
  const originalAdapter = axios.defaults.adapter
  const adapter = jest.fn<ReturnType<AxiosAdapter>, [InternalAxiosRequestConfig]>()

  const promotion: Promotion = {
    code: 'ALANHACK2026',
    summary: '3 months of Starter free',
    plan: 'STARTER',
    plan_name: 'Starter',
    percent_off: 100,
    months: 3,
    grants: [],
    starts_at: '2026-12-01',
    ends_at: '2027-03-01',
    then: { kind: 'free', plan: 'FREE', plan_name: 'Free', detail: 'Your organization moves to Free.' },
  }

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
      data: config.url?.endsWith('/preview') ? { eligible: true, promotion } : { redeemed: true, promotion },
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

  it('rejects malformed promotions from usage, preview and redemption', async () => {
    const malformed = { ...promotion, then: null }
    const usage = {
      access: 'billing',
      plan: { name: 'Starter' },
      billing: { currency: 'USD', period: 'month', term_end: '2027-03-01', locked: false },
      status: { status: 'ok' },
      entitlements: [],
      notes: [],
      promotion: malformed,
    }
    adapter.mockImplementation(async (config) => ({
      config,
      status: 200,
      statusText: 'OK',
      headers: {},
      data: config.url?.endsWith('/billingUsage') ? usage : { eligible: true, redeemed: true, promotion: malformed },
    }))
    const client = createPricingClient({ pricingApiUrl: 'https://billing-api.example' })
    const invalid = { code: 'INVALID_RESPONSE', status: 502 }
    await expect(client.billingUsage('org-1')).rejects.toMatchObject(invalid)
    await expect(client.previewPromoCode?.('org-1', promotion.code)).rejects.toMatchObject(invalid)
    await expect(client.redeemPromoCode?.('org-1', promotion.code)).rejects.toMatchObject(invalid)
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

describe('createPricingClient bank transfer', () => {
  const originalAdapter = axios.defaults.adapter
  const adapter = jest.fn<ReturnType<AxiosAdapter>, [InternalAxiosRequestConfig]>()
  const view = { payment_mode: 'card', available: { available: true }, request: null, bank_details: null }
  const answer = (data: unknown, status = 200) =>
    adapter.mockImplementation(async (config) => ({ config, status, statusText: '', headers: {}, data }))

  beforeEach(() => {
    adapter.mockReset()
    axios.defaults.adapter = adapter
  })

  afterEach(() => {
    axios.defaults.adapter = originalAdapter
  })

  it('reads and sends the request through the generated calls with the user token', async () => {
    answer(view)
    const client = createPricingClient({ pricingApiUrl: 'https://billing-api.example/', getToken: () => 'token-1' })

    await expect(client.wireTransfer!('org-1')).resolves.toEqual(view)
    await client.requestWireTransfer!('org-1', 'Yearly, by wire')
    await client.requestWireTransfer!('org-1')

    expect(adapter.mock.calls.map(([config]) => [config.method, axios.getUri(config)])).toEqual([
      ['get', 'https://billing-api.example/organization/org-1/wireTransferRequest'],
      ['post', 'https://billing-api.example/organization/org-1/wireTransferRequest'],
      ['post', 'https://billing-api.example/organization/org-1/wireTransferRequest'],
    ])
    expect(JSON.parse(adapter.mock.calls[1][0].data)).toEqual({ message: 'Yearly, by wire' })
    expect(JSON.parse(adapter.mock.calls[2][0].data)).toEqual({})
    for (const [config] of adapter.mock.calls) expect(config.headers.get('Authorization')).toBe('Bearer token-1')
  })

  it('rejects a malformed bank transfer response', async () => {
    answer({ ...view, bank_details: { currency: 'EUR' } })
    const client = createPricingClient({ pricingApiUrl: 'https://billing-api.example' })

    await expect(client.wireTransfer!('org-1')).rejects.toMatchObject({ status: 502, code: 'INVALID_RESPONSE' })
    await expect(client.requestWireTransfer!('org-1')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })

  describe('bank details note', () => {
    const bankDetails = { currency: 'EUR', net_term_days: 30, rows: [{ label: 'IBAN', value: 'FR76 0000' }] }
    const answerWith = (note: Record<string, unknown>) => {
      const data = { ...view, bank_details: { ...bankDetails, ...note } }
      answer(data)
      const client = createPricingClient({ pricingApiUrl: 'https://billing-api.example' })
      return { data, calls: [() => client.wireTransfer!('org-1'), () => client.requestWireTransfer!('org-1')] }
    }

    it.each([
      ['a string', { note: 'Quote the invoice number' }],
      ['omitted', {}],
      ['undefined', { note: undefined }],
    ])('accepts a note that is %s', async (_, note) => {
      const { data, calls } = answerWith(note)
      for (const call of calls) {
        await expect(call()).resolves.toEqual(data)
      }
    })

    it.each([
      ['null', { note: null }],
      ['a number', { note: 42 }],
    ])('rejects a note that is %s', async (_, note) => {
      for (const call of answerWith(note).calls) {
        await expect(call()).rejects.toMatchObject({ status: 502, code: 'INVALID_RESPONSE' })
      }
    })
  })

  it('turns a refused request into a billing error', async () => {
    answer({ code: 'ALREADY_INVOICED', detail: 'this organization is invoiced by Qovery already' }, 409)
    const client = createPricingClient({ pricingApiUrl: 'https://billing-api.example' })

    await expect(client.requestWireTransfer!('org-1')).rejects.toBeInstanceOf(BillingError)
    await expect(client.requestWireTransfer!('org-1')).rejects.toMatchObject({ status: 409, code: 'ALREADY_INVOICED' })
  })
})

describe('createPricingClient plan changes', () => {
  const originalAdapter = axios.defaults.adapter
  const adapter = jest.fn<ReturnType<AxiosAdapter>, [InternalAxiosRequestConfig]>()
  const body = (call: number) => JSON.parse(adapter.mock.calls[call][0].data)

  beforeEach(() => {
    adapter.mockReset()
    adapter.mockImplementation(async (config) => ({ config, status: 200, statusText: '', headers: {}, data: {} }))
    axios.defaults.adapter = adapter
  })

  afterEach(() => {
    axios.defaults.adapter = originalAdapter
  })

  it.each([
    ['no options', undefined, {}],
    ['a timing', { effectiveAt: 'now' as const }, { effective_at: 'now' }],
    ['a currency', { currency: 'EUR' }, { currency: 'EUR' }],
    [
      'a timing and a currency',
      { effectiveAt: 'term_end' as const, currency: 'EUR' },
      { effective_at: 'term_end', currency: 'EUR' },
    ],
  ])('sends the plan change body for %s', async (_, options, extra) => {
    const client = createPricingClient({ pricingApiUrl: 'https://billing-api.example' })

    await client.quotePlanChange!('org-1', 'GROWTH_2026', 'month', options)
    await client.changePlan!('org-1', 'GROWTH_2026', 'month', 'key-1', options)

    expect(body(0)).toEqual({ plan: 'GROWTH_2026', period: 'month', dry_run: true, ...extra })
    expect(body(1)).toEqual({ plan: 'GROWTH_2026', period: 'month', dry_run: false, ...extra })
    expect(adapter.mock.calls[1][0].headers.get('Idempotency-Key')).toBe('key-1')
  })
})
