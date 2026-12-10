/*
 * The billing currency (pricing-api INTEGRATION.md 3.4m): what each choice does and how the
 * console says it. Prices are never converted: pricing-api offers a currency only when the plan
 * has its own price in it. Kept apart from React so the rules are tested on their own.
 */
import type { BillingCurrencyView, CurrencyOption } from '@qovery/shared/billing/data-access'
import { date } from './format'

/** EU and EEA countries (ISO 3166-1 alpha-2), where EUR is suggested to an account not billed yet. */
const EU_EEA = new Set([
  'AT',
  'BE',
  'BG',
  'HR',
  'CY',
  'CZ',
  'DK',
  'EE',
  'FI',
  'FR',
  'DE',
  'GR',
  'HU',
  'IE',
  'IT',
  'LV',
  'LT',
  'LU',
  'MT',
  'NL',
  'PL',
  'PT',
  'RO',
  'SK',
  'SI',
  'ES',
  'SE',
  'IS',
  'LI',
  'NO',
])

export const isEuropean = (country: string) => EU_EEA.has(country.trim().toUpperCase())

export const optionFor = (view: BillingCurrencyView | undefined, currency: string): CurrencyOption | undefined =>
  view?.options.find((o) => o.currency === currency)

/** Whether there is a choice to show: another currency than the account's, not refused. */
export const hasCurrencyChoice = (view: BillingCurrencyView | undefined) =>
  !!view && view.options.some((o) => o.mode !== 'current' && o.mode !== 'unavailable')

/**
 * The currency to preselect for a billing country: EUR in the EU/EEA, only while the switch would
 * apply at once (nothing billed yet). Never a change on its own: the customer still saves it.
 */
export function suggestedCurrency(view: BillingCurrencyView | undefined, country: string): string | undefined {
  if (!view || view.currency === 'EUR' || !isEuropean(country)) return undefined
  return optionFor(view, 'EUR')?.mode === 'now' ? 'EUR' : undefined
}

/** One plain line under the currency field: what the selected currency means. */
export function currencyHint(view: BillingCurrencyView, selected: string, suggested = false): string {
  const waiting = view.request && (view.request.status === 'open' || view.request.status === 'approved')
  if (selected === view.currency) {
    if (waiting && view.request)
      return `Switch to ${view.request.to} requested: we'll confirm the change${view.request.renews_on ? ` before your renewal on ${date(view.request.renews_on)}` : ''}.`
    return `Your invoices are in ${selected}.`
  }
  const o = optionFor(view, selected)
  switch (o?.mode) {
    case 'now':
      return `${suggested ? 'Suggested for your country. ' : ''}Your invoices will be in ${selected} once you save.`
    case 'request':
      return `Changes at your next renewal${o.renews_on ? ` on ${date(o.renews_on)}` : ''}; past invoices keep their currency. We'll confirm the change.`
    case 'requested':
      return `Switch to ${selected} requested: we'll confirm the change${o.renews_on ? ` before your renewal on ${date(o.renews_on)}` : ''}.`
    case 'unavailable':
      return unavailableText(o)
  }
  return ''
}

/** Why a currency cannot be chosen, in the customer's words. */
export function unavailableText(o: CurrencyOption): string {
  switch (o.code) {
    case 'CURRENCY_NOT_AVAILABLE':
      return `Your plan is not available in ${o.currency} yet. Contact us if you need it.`
    case 'AWS_MARKETPLACE':
      return 'You pay through AWS Marketplace, in USD.'
    case 'PAYMENT_ACTIONS_UNAVAILABLE':
      return 'Billing changes are not available yet.'
    case 'SUBSCRIPTION_ENDED':
      return 'Choose the currency when you start a new subscription.'
  }
  return o.detail ?? `Not available in ${o.currency}.`
}

/** The success message after saving with a currency change. */
export function currencySavedText(change: { currency?: string; applied?: boolean; requested?: boolean }): string {
  if (!change.currency) return 'Your next invoices use it.'
  if (change.applied) return `Your invoices are now in ${change.currency}.`
  if (change.requested) return `We'll confirm the switch to ${change.currency} before your next renewal.`
  return 'Your next invoices use it.'
}

/** The plan picker's note for the currency selected there (empty: the account's own). */
export function pickerCurrencyNote(option: CurrencyOption | undefined): string {
  switch (option?.mode) {
    case 'now':
      return `You will be billed in ${option.currency} from this change on.`
    case 'request':
      return `Prices in ${option.currency} for comparison. Billing in ${option.currency} starts at your next renewal${option.renews_on ? ` on ${date(option.renews_on)}` : ''} once we confirm it; past invoices keep their currency.`
    case 'requested':
      return `Switch to ${option.currency} requested: we'll confirm it before your renewal. Prices in ${option.currency} for comparison.`
  }
  return ''
}
