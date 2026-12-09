import type { WireTransfer } from 'qovery-pricing-typescript-axios'
import { BillingError } from '@qovery/shared/billing/data-access'
import {
  type WireStatus,
  planCardWire,
  wireCanAsk,
  wireCardState,
  wireErrorText,
  wirePayment,
  wireTermsText,
} from './wire-transfer-rules'

const view = (over: Partial<WireTransfer>): WireTransfer => ({
  payment_mode: 'card',
  available: { available: true },
  request: null,
  bank_details: null,
  ...over,
})

const request = (status: NonNullable<WireTransfer['request']>['status']): WireTransfer['request'] => ({
  id: 1,
  status,
  message: '',
  requested_by: 'owner@example.com',
  requested_at: '2026-12-06T09:00:00Z',
  decided_at: null,
  note: '',
})

describe('wireCardState', () => {
  it('should follow the request of an organization paying by card', () => {
    expect(wireCardState(view({}))).toBe('ask')
    expect(wireCardState(view({ request: request('open') }))).toBe('requested')
    expect(wireCardState(view({ request: request('declined') }))).toBe('declined')
    expect(wireCardState(view({ request: request('ended') }))).toBe('ask')
    expect(
      wireCardState(view({ available: { available: false, code: 'REQUEST_OPEN' }, request: request('open') }))
    ).toBe('requested')
  })

  it('should hide the card when there is nothing to show and pricing-api says a request cannot be sent', () => {
    expect(wireCardState(view({ available: { available: false, code: 'BILLING_NOT_LINKED' } }))).toBe('hidden')
  })

  it("should show Qovery's answer whatever available says", () => {
    expect(
      wireCardState(view({ available: { available: false, code: 'COOLDOWN' }, request: request('declined') }))
    ).toBe('declined')
  })

  it('should show an accepted request before Chargebee switches the account to bank transfer', () => {
    expect(
      wireCardState(view({ available: { available: false, code: 'REQUEST_OPEN' }, request: request('accepted') }))
    ).toBe('accepted')
  })

  it('should show the bank details once the organization pays by transfer', () => {
    expect(wireCardState(view({ payment_mode: 'wire_transfer', request: request('accepted') }))).toBe('accepted')
  })

  it('should hide the card when the organization pays another way', () => {
    for (const mode of ['invoice', 'aws_marketplace', 'internal', 'unknown'] as const) {
      expect(wireCardState(view({ payment_mode: mode }))).toBe('hidden')
    }
    expect(wireCardState(undefined)).toBe('hidden')
    expect(wireCardState(null)).toBe('hidden')
  })
})

describe('wireCanAsk', () => {
  it('should offer to ask when nothing was asked yet, or again after a decline', () => {
    expect(wireCanAsk(view({}))).toBe(true)
    expect(wireCanAsk(view({ request: request('declined') }))).toBe(true)
    expect(wireCanAsk(view({ request: request('ended') }))).toBe(true)
  })

  it('should not offer to ask when pricing-api would refuse, or there is nothing to ask for', () => {
    expect(wireCanAsk(view({ available: { available: false, code: 'COOLDOWN' }, request: request('declined') }))).toBe(
      false
    )
    expect(wireCanAsk(view({ available: { available: false, code: 'BILLING_NOT_LINKED' } }))).toBe(false)
    expect(wireCanAsk(view({ request: request('open') }))).toBe(false)
    expect(wireCanAsk(view({ request: request('accepted') }))).toBe(false)
    expect(wireCanAsk(view({ payment_mode: 'wire_transfer' }))).toBe(false)
    expect(wireCanAsk(view({ payment_mode: 'aws_marketplace' }))).toBe(false)
    expect(wireCanAsk(null)).toBe(false)
  })
})

describe('wirePayment', () => {
  const status = (over: Partial<WireStatus>): WireStatus => ({
    readable: true,
    isSuccess: false,
    isError: false,
    ...over,
  })

  it('should know how the organization pays once the status is read', () => {
    expect(wirePayment(status({ isSuccess: true, data: view({ payment_mode: 'wire_transfer' }) }))).toEqual({
      paysByWire: true,
      warnAboutCard: false,
    })
    expect(wirePayment(status({ isSuccess: true, data: view({}) }))).toEqual({ paysByWire: false, warnAboutCard: true })
    expect(wirePayment(status({ isSuccess: true, data: view({ payment_mode: 'unknown' }) }))).toEqual({
      paysByWire: false,
      warnAboutCard: true,
    })
  })

  it('should not know while loading, and warn about a card only once the read failed', () => {
    expect(wirePayment(status({}))).toEqual({ paysByWire: undefined, warnAboutCard: false })
    expect(wirePayment(status({ isError: true }))).toEqual({ paysByWire: undefined, warnAboutCard: true })
  })

  it('should treat a client that cannot read the status as paying by card', () => {
    expect(wirePayment(status({ readable: false }))).toEqual({ paysByWire: false, warnAboutCard: true })
  })
})

describe('planCardWire', () => {
  const read = (data: WireTransfer | null): WireStatus => ({ readable: true, isSuccess: true, isError: false, data })

  it('should follow pricing-api unless the request form is open', () => {
    expect(planCardWire({ form: false, canSend: true, status: read(view({})) })).toEqual({ wire: 'none', canAsk: true })
    expect(planCardWire({ form: true, canSend: true, status: read(view({})) }).wire).toBe('form')
    expect(planCardWire({ form: false, canSend: true, status: read(view({ request: request('open') })) })).toEqual({
      wire: 'open',
      canAsk: false,
    })
    expect(
      planCardWire({ form: false, canSend: true, status: read(view({ payment_mode: 'wire_transfer' })) }).wire
    ).toBe('accepted')
  })

  it('should still offer a request when the status cannot be read, and never without a call to send it', () => {
    const failed: WireStatus = { readable: true, isSuccess: false, isError: true }
    expect(planCardWire({ form: false, canSend: true, status: failed })).toEqual({ wire: 'none', canAsk: true })
    expect(
      planCardWire({ form: false, canSend: true, status: { readable: false, isSuccess: false, isError: false } }).canAsk
    ).toBe(true)
    expect(planCardWire({ form: false, canSend: false, status: failed }).canAsk).toBe(false)
  })
})

describe('wireTermsText', () => {
  it('should say when an invoice is due', () => {
    expect(wireTermsText(30)).toBe('Each invoice is due 30 days after its date.')
    expect(wireTermsText(1)).toBe('Each invoice is due 1 day after its date.')
    expect(wireTermsText(0)).toBe('Each invoice is due by the date written on it.')
  })
})

describe('wireErrorText', () => {
  it('should explain the refusals only a bank transfer request gets', () => {
    expect(wireErrorText(new BillingError(400, 'MESSAGE_TOO_LONG', 'message is 1000 characters at most'))).toBe(
      '1000 characters at most.'
    )
    expect(wireErrorText(new BillingError(409, 'BILLING_NOT_LINKED', 'x'))).toBe(
      'Billing is not set up for this organization yet. Contact us.'
    )
  })

  it('should leave every other error to errorText', () => {
    expect(wireErrorText(new BillingError(503, 'BILLING_UNAVAILABLE', 'chargebee timeout'))).toBeUndefined()
    expect(wireErrorText(new BillingError(409, 'AWS_MARKETPLACE', 'pays through AWS Marketplace'))).toBeUndefined()
    expect(wireErrorText(new Error('Network Error'))).toBeUndefined()
    expect(wireErrorText('boom')).toBeUndefined()
  })
})
