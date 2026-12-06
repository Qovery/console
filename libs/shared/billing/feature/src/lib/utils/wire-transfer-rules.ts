import { BillingError, type WireTransfer } from '@qovery/shared/billing/data-access'

/**
 * What the "Pay by bank transfer" card shows. hidden: the organization does not pay by card or wire transfer,
 * or pays by card but cannot send a request (pricing-api's `available` is false, e.g. BILLING_NOT_LINKED).
 */
export type WireCardState = 'hidden' | 'ask' | 'requested' | 'declined' | 'accepted'

export const WIRE_MESSAGE_MAX = 1000

export function wireCardState(view?: WireTransfer | null): WireCardState {
  if (!view) return 'hidden'
  if (view.payment_mode === 'wire_transfer') return 'accepted'
  if (view.payment_mode !== 'card') return 'hidden'
  if (view.request?.status === 'open') return 'requested'
  // Nothing to ask for when pricing-api says a request cannot be sent (billing not linked yet).
  if (!view.available.available) return 'hidden'
  if (view.request?.status === 'declined') return 'declined'
  return 'ask'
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
