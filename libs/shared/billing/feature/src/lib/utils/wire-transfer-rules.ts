import type { WireTransfer } from 'qovery-pricing-typescript-axios'
import { match } from 'ts-pattern'
import { BillingError } from '@qovery/shared/billing/data-access'
import { pluralize } from '@qovery/shared/util-js'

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

/** What a read of the bank transfer status gives: whether there is one to read, and where it is. */
export interface WireStatus {
  /** The client can read the status (the call is mounted). */
  readable: boolean
  isSuccess: boolean
  isError: boolean
  data?: WireTransfer | null
}

/**
 * How the organization pays, as the billing pages need it. paysByWire: undefined while not known (loading,
 * or the read failed). warnAboutCard: whether a card alert applies. It waits while loading, and warns when
 * the read failed: missing a real expired card is worse than a warning an organization paying by transfer
 * can ignore.
 */
export function wirePayment({ readable, isSuccess, isError, data }: WireStatus): {
  paysByWire: boolean | undefined
  warnAboutCard: boolean
} {
  if (!readable) return { paysByWire: false, warnAboutCard: true }
  if (isSuccess) {
    const paysByWire = data?.payment_mode === 'wire_transfer'
    return { paysByWire, warnAboutCard: !paysByWire }
  }
  return { paysByWire: undefined, warnAboutCard: isError }
}

/**
 * The bank transfer part of the plan change's card step. form: the request form is open (the only local
 * state); open and accepted come from pricing-api. canAsk: offer "Pay by bank transfer instead"; when the
 * status cannot be read (no call, or it failed), it is offered and pricing-api answers the request.
 */
export function planCardWire({ form, canSend, status }: { form: boolean; canSend: boolean; status: WireStatus }): {
  wire: 'none' | 'form' | 'open' | 'accepted'
  canAsk: boolean
} {
  const wire = form
    ? 'form'
    : match(wireCardState(status.data))
        .with('accepted', () => 'accepted' as const)
        .with('requested', () => 'open' as const)
        .otherwise(() => 'none' as const)
  const canAsk = canSend && (!status.readable || status.isError || wireCanAsk(status.data))
  return { wire, canAsk }
}

/** When an invoice is due, in the customer's words. */
export function wireTermsText(days: number): string {
  return days > 0
    ? `Each invoice is due ${days} ${pluralize(days, 'day')} after its date.`
    : 'Each invoice is due by the date written on it.'
}

/** The message for the refusals only a bank transfer request gets; undefined for the rest (use errorText). */
export function wireErrorText(e: unknown): string | undefined {
  if (!(e instanceof BillingError)) return undefined
  return match(e.code)
    .with('MESSAGE_TOO_LONG', () => `${WIRE_MESSAGE_MAX} characters at most.`)
    .with('BILLING_NOT_LINKED', () => 'Billing is not set up for this organization yet. Contact us.')
    .otherwise(() => undefined)
}
