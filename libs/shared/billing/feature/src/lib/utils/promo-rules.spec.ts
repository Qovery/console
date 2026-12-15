import { grantText, promoCodeReady, promoErrorText, promotionLine } from './promo-rules'

describe('promo-rules', () => {
  it('says what a code gives and until when', () => {
    expect(promotionLine({ summary: '3 months of Starter free', ends_at: '2027-03-01T10:00:00Z' }, 'en-US')).toBe(
      '3 months of Starter free, until Mar 1, 2027'
    )
  })

  it('shows the server message for a refused code, and its own words for a few codes', () => {
    expect(promoErrorText('PROMO_CODE_EXPIRED', 'This code expired on March 1, 2027.')).toBe(
      'This code expired on March 1, 2027.'
    )
    expect(promoErrorText('PROMO_CODE_NOT_ELIGIBLE', ' ')).toBe('This code cannot be used.')
    expect(promoErrorText('PROMO_CODE_RATE_LIMITED', '', 900)).toMatch(/15 minutes/)
    expect(promoErrorText('PROMO_CODE_RATE_LIMITED', '', 89)).toMatch(/in 2 minutes/)
    expect(promoErrorText('PROMO_CODE_RATE_LIMITED', '', 20)).toMatch(/in 1 minute\.$/)
    expect(promoErrorText('BILLING_ROLE_REQUIRED', 'only Owner')).toMatch(/Owner, Admin or Billing Manager/)
    expect(promoErrorText('PAYMENT_ACTIONS_UNAVAILABLE', '')).toMatch(/Contact us/)
  })

  it('waits for 4 letters or digits before checking a code', () => {
    expect(promoCodeReady('ab-c')).toBe(false)
    expect(promoCodeReady(' ab-cd ')).toBe(true)
  })

  it('names a grant with its value', () => {
    expect(grantText({ sku: 'sso', name: 'SSO', value: true })).toBe('SSO')
    expect(grantText({ sku: 'members', name: 'Members', value: 10 })).toBe('Members: 10')
  })
})
