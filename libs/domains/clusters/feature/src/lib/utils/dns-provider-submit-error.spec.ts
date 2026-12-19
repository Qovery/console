import { dnsProviderSubmitError } from './dns-provider-submit-error'

const withStatus = (status: number) => ({ response: { status } })

describe('dnsProviderSubmitError', () => {
  it('gives a plan-neutral message and no toast for a 402', () => {
    const result = dnsProviderSubmitError(withStatus(402))
    expect(result).toEqual({
      kind: 'payment-required',
      submitError: "Your organization's plan doesn't include a custom DNS provider.",
    })
    expect(result).not.toHaveProperty('toastTitle')
  })

  it('names the missing permission for a 403', () => {
    expect(dnsProviderSubmitError(withStatus(403))).toEqual({
      kind: 'forbidden',
      submitError: "You don't have permission to change this cluster's DNS provider.",
      toastTitle: 'DNS provider update blocked',
    })
  })

  it.each([withStatus(500), new Error('network'), undefined])('falls back to the generic toast for %p', (error) => {
    expect(dnsProviderSubmitError(error)).toEqual({ kind: 'other', toastTitle: 'Unable to update DNS provider' })
  })
})
