import type { BillingCurrencyView } from '@qovery/shared/billing/data-access'
import {
  currencyHint,
  currencySavedText,
  hasCurrencyChoice,
  pickerCurrencyNote,
  suggestedCurrency,
  unavailableText,
} from './currency-rules'

const view = (
  eur: BillingCurrencyView['options'][number],
  over: Partial<BillingCurrencyView> = {}
): BillingCurrencyView => ({
  currency: 'USD',
  options: [{ currency: 'USD', mode: 'current' }, eur],
  request: null,
  ...over,
})

describe('currency rules', () => {
  it('should suggest EUR for an EU country only while nothing is billed yet', () => {
    expect(suggestedCurrency(view({ currency: 'EUR', mode: 'now' }), 'FR')).toBe('EUR')
    expect(suggestedCurrency(view({ currency: 'EUR', mode: 'now' }), 'no')).toBe('EUR')
    expect(suggestedCurrency(view({ currency: 'EUR', mode: 'now' }), 'US')).toBeUndefined()
    expect(suggestedCurrency(view({ currency: 'EUR', mode: 'request' }), 'FR')).toBeUndefined()
    expect(suggestedCurrency(undefined, 'FR')).toBeUndefined()
  })

  it('should say what each choice does', () => {
    expect(currencyHint(view({ currency: 'EUR', mode: 'now' }), 'USD')).toBe('Your invoices are in USD.')
    expect(currencyHint(view({ currency: 'EUR', mode: 'now' }), 'EUR')).toBe(
      'Your invoices will be in EUR once you save.'
    )
    expect(currencyHint(view({ currency: 'EUR', mode: 'now' }), 'EUR', true)).toMatch(/^Suggested for your country/)
    expect(currencyHint(view({ currency: 'EUR', mode: 'request', renews_on: '2027-03-30' }), 'EUR')).toBe(
      "Changes at your next renewal on Mar 30, 2027; past invoices keep their currency. We'll confirm the change."
    )
    expect(
      currencyHint(
        view(
          { currency: 'EUR', mode: 'requested' },
          {
            request: {
              id: 1,
              status: 'open',
              from: 'USD',
              to: 'EUR',
              renews_on: '2027-03-30',
              requested_by: 'a@b.c',
              requested_at: '',
            },
          }
        ),
        'USD'
      )
    ).toBe("Switch to EUR requested: we'll confirm the change before your renewal on Mar 30, 2027.")
  })

  it('should explain a currency that cannot be chosen', () => {
    const o = { currency: 'EUR', mode: 'unavailable' as const, code: 'CURRENCY_NOT_AVAILABLE' }
    expect(unavailableText(o)).toBe('Your plan is not available in EUR yet. Contact us if you need it.')
    expect(hasCurrencyChoice(view(o))).toBe(false)
    expect(hasCurrencyChoice(view({ currency: 'EUR', mode: 'request' }))).toBe(true)
  })

  it('should explain every refusal, with a fallback', () => {
    const o = (code?: string, detail?: string) => ({ currency: 'EUR', mode: 'unavailable' as const, code, detail })
    expect(unavailableText(o('AWS_MARKETPLACE'))).toBe('You pay through AWS Marketplace, in USD.')
    expect(unavailableText(o('PAYMENT_ACTIONS_UNAVAILABLE'))).toBe('Billing changes are not available yet.')
    expect(unavailableText(o('SUBSCRIPTION_ENDED'))).toBe('Choose the currency when you start a new subscription.')
    expect(unavailableText(o('SOMETHING_NEW', 'A reason from pricing-api.'))).toBe('A reason from pricing-api.')
    expect(unavailableText(o('SOMETHING_NEW'))).toBe('Not available in EUR.')
    expect(currencyHint(view(o('CURRENCY_NOT_AVAILABLE')), 'EUR')).toBe(
      'Your plan is not available in EUR yet. Contact us if you need it.'
    )
    expect(pickerCurrencyNote({ currency: 'EUR', mode: 'requested' })).toBe(
      "Switch to EUR requested: we'll confirm it before your renewal. Prices in EUR for comparison."
    )
  })

  it('should confirm what a save did', () => {
    expect(currencySavedText({ currency: 'EUR', applied: true, requested: false })).toBe(
      'Your invoices are now in EUR.'
    )
    expect(currencySavedText({ currency: 'EUR', applied: false, requested: true })).toMatch(/confirm the switch to EUR/)
    expect(currencySavedText({ applied: false, requested: true })).toBe(
      "We'll confirm the switch to the new currency before your next renewal."
    )
    expect(currencySavedText({ applied: true })).toBe('Your invoices are now in the new currency.')
    expect(currencySavedText({})).toBe('Your next invoices use it.')
    expect(pickerCurrencyNote({ currency: 'EUR', mode: 'now' })).toBe('You will be billed in EUR from this change on.')
    expect(pickerCurrencyNote({ currency: 'EUR', mode: 'request' })).toMatch(/for comparison/)
    expect(pickerCurrencyNote(undefined)).toBe('')
  })
})
