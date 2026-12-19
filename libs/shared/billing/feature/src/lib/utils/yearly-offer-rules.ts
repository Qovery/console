import type { BillingUsage } from 'qovery-pricing-typescript-axios'
import { date, money } from './format'

/**
 * The yearly billing offer pricing-api sends with the usage (billing roles, monthly billing): the
 * plan billed yearly (same_plan), or on a legacy plan the move to the plan that replaces it, billed
 * yearly (upgrade), applied as one plan change. Amounts are cents per year: today (12 monthly
 * payments), the offered plan billed yearly, and its first year with the percent off. `discount`:
 * the organization holds the emailed discount until `discount_until`.
 * Not in qovery-pricing-typescript-axios 0.1.2 yet, so it is read from the payload here.
 */
export interface YearlyOffer {
  kind: 'same_plan' | 'upgrade'
  plan: string
  plan_name: string
  to_plan: string
  to_plan_name: string
  currency: string
  today_year: number
  yearly: number
  first_year: number
  percent: number
  discount: boolean
  discount_until?: string
  gains?: { label: string; today: string; new: string }[]
  changes?: { label: string; today: string; new: string }[]
}

/** The offer in the usage payload, undefined when the organization has none (or an older pricing-api). */
export function yearlyOfferOf(u: BillingUsage): YearlyOffer | undefined {
  const o = (u as BillingUsage & { yearly_offer?: YearlyOffer }).yearly_offer
  // A legacy plan is never offered yearly billing of itself, whatever the payload says.
  if (o?.kind === 'same_plan' && u.plan?.legacy) return undefined
  return o && (o.kind === 'same_plan' || o.kind === 'upgrade') && o.to_plan ? o : undefined
}

export interface YearlyOfferCopy {
  heading: string
  body: string
  cta: string
}

const versusToday = (d: number, currency: string) =>
  d === 0 ? 'the same as today' : `${money(Math.abs(d), currency)} ${d > 0 ? 'more' : 'less'} than today`

/** The card's words. A legacy plan is never offered yearly billing of itself: the move to its successor. */
export function yearlyOfferCopy(o: YearlyOffer): YearlyOfferCopy {
  const cur = o.currency
  const pct = `${o.percent}%`
  const until = o.discount_until ? date(o.discount_until) : ''
  if (o.kind === 'same_plan') {
    return {
      heading: o.discount ? `Save with yearly billing: ${pct} off your first year` : 'Save with yearly billing',
      body: o.discount
        ? `${o.to_plan_name} billed yearly: ${money(o.first_year, cur)} the first year with ${pct} off${until ? ` (offer open until ${until})` : ''}, then ${money(o.yearly, cur)} a year. Today: ${money(o.today_year, cur)} a year.`
        : 'Yearly plans cost about 20% less than 12 monthly payments.',
      cta: 'Switch to yearly billing',
    }
  }
  const price = o.discount
    ? `${o.to_plan_name} billed yearly: ${money(o.first_year, cur)} the first year with ${pct} off (${versusToday(o.first_year - o.today_year, cur)}), then ${money(o.yearly, cur)} a year (${versusToday(o.yearly - o.today_year, cur)}).${until ? ` Offer open until ${until}.` : ''}`
    : `${o.to_plan_name} billed yearly: ${money(o.yearly, cur)} a year (${versusToday(o.yearly - o.today_year, cur)}).`
  const adds = o.gains?.length
    ? ` ${o.to_plan_name} adds ${o.gains
        .slice(0, 3)
        .map((g) => `${g.label} (${g.new})`)
        .join(', ')}.`
    : ''
  // What else differs from today (a lower limit), said before the review.
  const lower = o.changes?.length
    ? ` Also changes: ${o.changes.map((c) => `${c.label} (${c.today} → ${c.new})`).join(', ')}.`
    : ''
  return {
    heading: `Move to ${o.to_plan_name}, billed yearly${o.discount ? `: ${pct} off your first year` : ''}`,
    body: `${o.plan_name} is no longer sold. Today you pay ${money(o.today_year, cur)} a year. ${price}${adds}${lower} One change: the plan and the billing period switch together.`,
    cta: `Review the move to ${o.to_plan_name}`,
  }
}

export function isEnding(ended: boolean, status?: string): boolean {
  return !ended && (status === 'scheduled' || status === 'requested')
}

/** ?offer=yearly: the yearly offer email's button, opened on the offer's review. */
export function yearlyOfferFromSearch(search: string): boolean {
  return new URLSearchParams(search).get('offer') === 'yearly'
}
