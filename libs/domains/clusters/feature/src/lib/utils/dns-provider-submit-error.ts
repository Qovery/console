import { isForbiddenError } from '@qovery/shared/util-js'

export type DnsProviderSubmitError =
  | { kind: 'payment-required'; submitError: string }
  | { kind: 'forbidden'; submitError: string; toastTitle: string }
  | { kind: 'other'; toastTitle: string }

const isPaymentRequiredError = (error: unknown): boolean =>
  (error as { response?: { status?: number } } | null | undefined)?.response?.status === 402

export function dnsProviderSubmitError(error: unknown): DnsProviderSubmitError {
  if (isPaymentRequiredError(error)) {
    return {
      kind: 'payment-required',
      submitError: "Your organization's plan doesn't include a custom DNS provider.",
    }
  }
  if (isForbiddenError(error)) {
    return {
      kind: 'forbidden',
      submitError: "You don't have permission to change this cluster's DNS provider.",
      toastTitle: 'DNS provider update blocked',
    }
  }
  return { kind: 'other', toastTitle: 'Unable to update DNS provider' }
}
