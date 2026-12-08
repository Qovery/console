import { BillingError, type WireTransfer } from '@qovery/shared/billing/data-access'

export type WireCardState = 'hidden' | 'ask' | 'requested' | 'declined' | 'accepted'

export const WIRE_MESSAGE_MAX = 1000

/**
 * What the "Pay by bank transfer" card shows. hidden: the organization does not pay by card or wire transfer,
 * or pays by card with nothing to show and cannot send a request (pricing-api's `available` is false, e.g.
 * BILLING_NOT_LINKED). Qovery's answer shows whatever `available` says; it only gates asking (wireCanAsk).
 */
export function wireCardState(view?: WireTransfer | null): WireCardState {
  if (!view) return 'hidden'
  if (view.payment_mode === 'wire_transfer') return 'accepted'
  if (view.payment_mode !== 'card') return 'hidden'
  if (view.request?.status === 'open') return 'requested'
  // Accepted while Chargebee still reads card: the customer has the email, so show the bank details.
  if (view.request?.status === 'accepted') return 'accepted'
  if (view.request?.status === 'declined') return 'declined'
  return view.available.available ? 'ask' : 'hidden'
}

/** Whether "Pay by bank transfer instead" / "Ask again" is offered. */
export function wireCanAsk(view?: WireTransfer | null): boolean {
  const state = wireCardState(view)
  return Boolean(view?.available.available) && (state === 'ask' || state === 'declined')
}

/** When an invoice is due, in the customer's words. */
export function wireTermsText(days: number): string {
  return days > 0
    ? `Each invoice is due ${days} days after its date.`
    : 'Each invoice is due by the date written on it.'
}

/** The message under a refused request. */
export function wireErrorText(e: unknown): string {
  if (e instanceof BillingError) {
    if (e.code === 'MESSAGE_TOO_LONG') return `${WIRE_MESSAGE_MAX} characters at most.`
    if (e.code === 'BILLING_NOT_LINKED') return 'Billing is not set up for this organization yet. Contact us.'
    return e.message.trim() || `The request failed (HTTP ${e.status}).`
  }
  return e instanceof Error ? e.message : String(e)
}
