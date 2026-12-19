// The yearly billing card, from pricing-api's web/tests/yearly-offer.test.ts.
import type { BillingUsage } from 'qovery-pricing-typescript-axios'
import { type YearlyOffer, yearlyOfferCopy, yearlyOfferFromSearch, yearlyOfferOf } from './yearly-offer-rules'

// Business 2025 at $2,099 a month, Scale $35,988 a year.
const legacy: YearlyOffer = {
  kind: 'upgrade',
  plan: 'BUSINESS_2025',
  plan_name: 'Business 2025',
  to_plan: 'SCALE_2026',
  to_plan_name: 'Scale',
  currency: 'USD',
  today_year: 2518800,
  yearly: 3598800,
  first_year: 2879040,
  percent: 20,
  discount: true,
  discount_until: '2027-01-05',
  gains: [{ label: 'SOC 2 Type II report', today: 'Not included', new: 'Included' }],
  changes: [{ label: 'Members', today: '30', new: '25' }],
}

describe('yearlyOfferCopy', () => {
  it('should offer a legacy plan the move to its successor, never yearly billing of itself', () => {
    const c = yearlyOfferCopy(legacy)
    expect(c.heading).toBe('Move to Scale, billed yearly: 20% off your first year')
    expect(c.cta).toBe('Review the move to Scale')
    expect(c.body).toContain('Business 2025 is no longer sold')
    expect(c.body).toContain(
      '$28,790 the first year with 20% off ($3,602 more than today), then $35,988 a year ($10,800 more than today)'
    )
    expect(c.heading + c.body + c.cta).not.toMatch(/Business 2025, billed yearly|Switch to yearly/)
    expect(c.body).toContain('Scale adds SOC 2 Type II report (Included).')
    expect(c.body).toContain('Also changes: Members (30 → 25).')
  })

  it('should show the regular yearly price without the emailed discount', () => {
    const c = yearlyOfferCopy({ ...legacy, discount: false, discount_until: undefined })
    expect(c.heading).toBe('Move to Scale, billed yearly')
    expect(c.body).toContain('$35,988 a year ($10,800 more than today)')
    expect(c.body).not.toContain('20%')
  })

  it('should keep the same-plan card on a current plan', () => {
    const c = yearlyOfferCopy({
      ...legacy,
      kind: 'same_plan',
      plan_name: 'Scale',
      discount: false,
      gains: [],
      changes: [],
    })
    expect(c.heading).toBe('Save with yearly billing')
    expect(c.cta).toBe('Switch to yearly billing')
  })
})

describe('yearlyOfferOf', () => {
  it('should read the offer from the usage payload, and nothing from an older pricing-api', () => {
    expect(yearlyOfferOf({ yearly_offer: legacy } as unknown as BillingUsage)).toEqual(legacy)
    expect(yearlyOfferOf({} as BillingUsage)).toBeUndefined()
    expect(
      yearlyOfferOf({
        plan: { legacy: true },
        yearly_offer: { ...legacy, kind: 'same_plan' },
      } as unknown as BillingUsage)
    ).toBeUndefined()
  })
})

describe('yearlyOfferFromSearch', () => {
  it('should open the offer from the email link only', () => {
    expect(yearlyOfferFromSearch('?offer=yearly')).toBe(true)
    expect(yearlyOfferFromSearch('?proposal=3')).toBe(false)
  })
})

describe('yearlyOfferCopy without discount_until', () => {
  const noDate = { discount_until: undefined }

  it('should not name a date in the yearly card of the same plan', () => {
    const c = yearlyOfferCopy({ ...legacy, ...noDate, kind: 'same_plan' })
    expect(c.body).not.toMatch(/until|\(\s*\)|\s\.|\(offer/i)
    expect(c.body).toContain('with 20% off')
    expect(c.body).toMatch(/then \$35,988 a year\. Today:/)
  })

  it('should not name a date in the move to the successor plan', () => {
    const c = yearlyOfferCopy({ ...legacy, ...noDate })
    expect(c.body).not.toMatch(/until|\(\s*\)|\s\.\s/i)
    expect(c.body).toContain('then $35,988 a year ($10,800 more than today). Scale adds')
  })
})

describe('yearlyOfferCopy without gains or changes', () => {
  it('should not throw and say nothing of what is missing', () => {
    const offer = { ...legacy, gains: undefined, changes: undefined } as unknown as YearlyOffer
    const c = yearlyOfferCopy(offer)
    expect(c.body).not.toContain('adds')
    expect(c.body).not.toContain('Also changes')
    expect(c.body).toContain('One change: the plan and the billing period switch together.')
  })
})
