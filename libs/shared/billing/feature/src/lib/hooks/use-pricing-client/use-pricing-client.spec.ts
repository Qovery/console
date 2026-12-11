import axios, { type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios'
import { renderHook } from '@qovery/shared/util-tests'
import { usePricingClient } from './use-pricing-client'

const mockGetAccessTokenSilently = jest.fn()
let mockSubject: string | undefined

jest.mock('@auth0/auth0-react', () => ({
  useAuth0: () => ({ getAccessTokenSilently: mockGetAccessTokenSilently, user: { sub: mockSubject } }),
}))

describe('usePricingClient', () => {
  const originalAdapter = axios.defaults.adapter
  const adapter = jest.fn<ReturnType<AxiosAdapter>, [InternalAxiosRequestConfig]>()
  const e2eTokenKey = 'qovery-e2e-auth-token'
  const usage = {
    access: 'billing',
    plan: { name: 'Growth' },
    billing: { currency: 'USD', period: 'month', term_end: '2027-03-30', locked: false },
    entitlements: [],
    status: { status: 'ok' },
    notes: [],
  }

  beforeEach(() => {
    mockSubject = undefined
    mockGetAccessTokenSilently.mockResolvedValue('user-token')
    adapter.mockImplementation(async (config) => ({ config, data: usage, status: 200, statusText: 'OK', headers: {} }))
    axios.defaults.adapter = adapter
  })

  afterEach(() => {
    window.localStorage.removeItem(e2eTokenKey)
    axios.defaults.adapter = originalAdapter
  })

  it('should read the billing usage from pricing-api with the signed-in user token', async () => {
    const { result } = renderHook(() => usePricingClient())

    await expect(result.current.billingUsage('org-1')).resolves.toEqual(usage)
    const [config] = adapter.mock.calls[0]
    expect(axios.getUri(config)).toMatch(/\/organization\/org-1\/billingUsage$/)
    expect(config.headers.get('Authorization')).toBe('Bearer user-token')
  })

  it('should keep the promo code calls for the billing settings', async () => {
    const { result } = renderHook(() => usePricingClient())

    adapter.mockImplementationOnce(async (config) => ({
      config,
      status: 404,
      statusText: 'Not Found',
      headers: {},
      data: { code: 'PROMO_CODE_NOT_FOUND' },
    }))
    await expect(result.current.previewPromoCode?.('org-1', 'ALANHACK2026')).rejects.toMatchObject({
      code: 'PROMO_CODE_NOT_FOUND',
    })

    const [config] = adapter.mock.calls[0]
    expect(result.current.redeemPromoCode).toEqual(expect.any(Function))
    expect(axios.getUri(config)).toMatch(/\/organization\/org-1\/promoCode\/preview$/)
    expect(config.headers.get('Authorization')).toBe('Bearer user-token')
  })

  it('should use the E2E token and encode the organization path segment', async () => {
    window.localStorage.setItem(e2eTokenKey, 'e2e-token')
    const { result } = renderHook(() => usePricingClient())

    await result.current.billingUsage('org/name')

    const [config] = adapter.mock.calls[0]
    expect(axios.getUri(config)).toMatch(/org%2Fname\/billingUsage$/)
    expect(config.headers.get('Authorization')).toBe('Bearer e2e-token')
    expect(mockGetAccessTokenSilently).not.toHaveBeenCalled()
  })

  it('should reject a malformed success response', async () => {
    adapter.mockImplementationOnce(async (config) => ({
      config,
      data: { plan: 'Growth' },
      status: 200,
      statusText: 'OK',
      headers: {},
    }))
    const { result } = renderHook(() => usePricingClient())

    await expect(result.current.billingUsage('org-1')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })

  it('should retain the empty service filter for unattributed build usage', async () => {
    const { result } = renderHook(() => usePricingClient())

    await result.current.buildUsage?.('org-1', {
      from: '2026-11-01',
      to: '2026-11-30',
      granularity: 'day',
      service: '',
    })

    const [config] = adapter.mock.calls[0]
    const url = new URL(axios.getUri(config))
    expect(url.pathname).toBe('/organization/org-1/buildUsage')
    expect(url.searchParams.get('service')).toBe('')
  })

  it('should read and send the bank transfer request with the signed-in user token', async () => {
    const view = { payment_mode: 'card', available: { available: true }, request: null, bank_details: null }
    adapter.mockImplementation(async (config) => ({ config, data: view, status: 200, statusText: 'OK', headers: {} }))
    const { result } = renderHook(() => usePricingClient())

    await expect(result.current.wireTransfer?.('org-1')).resolves.toEqual(view)
    await result.current.requestWireTransfer?.('org-1', 'We switch to yearly billing')

    const [read] = adapter.mock.calls[0]
    expect(read.method).toBe('get')
    expect(axios.getUri(read)).toMatch(/\/organization\/org-1\/wireTransferRequest$/)
    expect(read.headers.get('Authorization')).toBe('Bearer user-token')
    const [ask] = adapter.mock.calls[1]
    expect(ask.method).toBe('post')
    expect(axios.getUri(ask)).toMatch(/\/organization\/org-1\/wireTransferRequest$/)
    expect(JSON.parse(ask.data)).toEqual({ message: 'We switch to yearly billing' })
    expect(ask.headers.get('Authorization')).toBe('Bearer user-token')
  })

  it('should reject a malformed bank transfer response instead of passing it to the page', async () => {
    adapter.mockImplementation(async (config) => ({
      config,
      data: { payment_mode: 'wire_transfer', request: null, bank_details: { currency: 'EUR' } },
      status: 200,
      statusText: 'OK',
      headers: {},
    }))
    const { result } = renderHook(() => usePricingClient())

    await expect(result.current.wireTransfer?.('org-1')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
    await expect(result.current.requestWireTransfer?.('org-1')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })

  it('should reject a bank transfer response without a payment mode', async () => {
    const view = { available: { available: true }, request: null, bank_details: null }
    adapter.mockImplementation(async (config) => ({ config, data: view, status: 200, statusText: 'OK', headers: {} }))
    const { result } = renderHook(() => usePricingClient())

    await expect(result.current.wireTransfer?.('org-1')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })

  it('should pass a payment mode it does not know through (the card hides it)', async () => {
    const view = { payment_mode: 'direct_debit', available: { available: false }, request: null, bank_details: null }
    adapter.mockImplementation(async (config) => ({ config, data: view, status: 200, statusText: 'OK', headers: {} }))
    const { result } = renderHook(() => usePricingClient())

    await expect(result.current.wireTransfer?.('org-1')).resolves.toMatchObject({ payment_mode: 'direct_debit' })
  })

  it('should turn a refused bank transfer request into a billing error', async () => {
    adapter.mockImplementation(async (config) => ({
      config,
      data: { code: 'AWS_MARKETPLACE', detail: 'this organization pays through AWS Marketplace' },
      status: 409,
      statusText: 'Conflict',
      headers: {},
    }))
    const { result } = renderHook(() => usePricingClient())

    await expect(result.current.requestWireTransfer?.('org-1')).rejects.toMatchObject({
      status: 409,
      code: 'AWS_MARKETPLACE',
    })
  })

  it('uses a different client after the authenticated subject changes', () => {
    mockSubject = 'auth0|first'
    const { result, rerender } = renderHook(() => usePricingClient())
    const firstClient = result.current

    mockSubject = 'auth0|second'
    rerender()

    expect(result.current).not.toBe(firstClient)
  })

  it('should keep the same client between renders', () => {
    const { result, rerender } = renderHook(() => usePricingClient())
    const first = result.current

    rerender()

    expect(result.current).toBe(first)
  })
})
