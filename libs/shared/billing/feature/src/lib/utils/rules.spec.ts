// The billing kit's pure rules, from pricing-api's web/tests/billing-kit.test.ts.
import type { CustomerInvoice } from 'qovery-pricing-typescript-axios'
import {
  cardState,
  emptyBillingInfo,
  normalizeBillingInfo,
  validOfferURL,
  validateBillingInfo,
} from './billing-settings-rules'
import { discountRoom, discountsExpanded, discountsUpTo, requestableDiscounts } from './discount-rules'
import {
  amountDue,
  creditNoteLines,
  creditedAmount,
  filterInvoices,
  invoiceStatus,
  invoiceYears,
  minutesToWait,
  runSequential,
} from './invoice-rules'

// The same cases as the server's validOfferURL: the console links only to AWS Marketplace pages.
const OFFER_URLS: [string, boolean][] = [
  ['https://aws.amazon.com/marketplace/pp/prodview-abc123', true],
  ['https://console.aws.amazon.com/marketplace/home#/offers/offer-1', true],
  ['https://eu-west-1.console.aws.amazon.com/marketplace/home', true],
  ['HTTPS://AWS.AMAZON.COM/Marketplace/pp/x', true],
  ['http://aws.amazon.com/marketplace/pp/x', false],
  ['https://aws.amazon.com/other/page', false],
  ['https://aws.amazon.com.evil.example/marketplace', false],
  ['https://evil.example/aws.amazon.com/marketplace', false],
  ['https://evil.example/?u=https://aws.amazon.com/marketplace', false],
  ['https://aws.amazon.com@evil.example/marketplace', false],
  ['https://user@aws.amazon.com/marketplace', false],
  ['https://user:pass@aws.amazon.com/marketplace', false],
  ['https://aws.amazon.com:8443/marketplace', false],
  ['https://aws.amazon.com\\@evil.example/marketplace', false],
  ['https://notconsole.aws.amazon.com/marketplace', false],
  ['https://amazon.com/marketplace', false],
  ['https://aws.amazon.com./marketplace', false],
  ['https://ａｗｓ.amazon.com/marketplace', false],
  ['https://[::1]/marketplace', false],
  ['javascript:alert(1)//aws.amazon.com/marketplace', false],
  ['data:text/html,https://aws.amazon.com/marketplace', false],
  ['//aws.amazon.com/marketplace', false],
  ['https:aws.amazon.com/marketplace', false],
  [' https://aws.amazon.com/marketplace', false],
  ['https://aws.amazon.com/market place', false],
  ['https://aws.amazon.com/marketplace\n', false],
  ['https://aws.amazon.com/\u0000marketplace', false],
  ['https://aws.amazon.com/' + 'a'.repeat(2048) + 'marketplace', false],
  ['', false],
]

it('only AWS Marketplace pages are linked as an offer', () => {
  for (const [url, want] of OFFER_URLS) expect([url, validOfferURL(url)]).toEqual([url, want])
  expect(validOfferURL(null)).toBe(false)
  expect(validOfferURL(undefined)).toBe(false)
})

const inv = (o: Partial<CustomerInvoice>): CustomerInvoice => ({
  id: 'i',
  status: 'paid',
  date: '2026-03-01T00:00:00Z',
  due_date: null,
  paid_at: null,
  currency: 'USD',
  total: 100,
  amount_due: 0,
  amount_paid: 100,
  collectable: false,
  lines: [],
  ...o,
})

it('invoice status reads as the customer expects', () => {
  const now = new Date('2026-11-20T00:00:00Z')
  expect(invoiceStatus(inv({ status: 'paid' }), now)).toEqual({ label: 'Paid', color: 'green' })
  expect(invoiceStatus(inv({ status: 'payment_due', due_date: '2026-12-01T00:00:00Z' }), now).label).toBe('Due')
  expect(invoiceStatus(inv({ status: 'payment_due', due_date: '2026-11-01T00:00:00Z' }), now).label).toBe('Overdue')
  expect(invoiceStatus(inv({ status: 'not_paid' }), now).color).toBe('red')
  expect(invoiceStatus(inv({ status: 'voided' }), now).label).toBe('Voided')
})

it('filters, years and what is due', () => {
  const list = [
    inv({ id: 'a', date: '2026-02-01T00:00:00Z' }),
    inv({ id: 'b', status: 'payment_due', collectable: true, amount_due: 500, date: '2026-10-01T00:00:00Z' }),
    inv({
      id: 'c',
      status: 'not_paid',
      collectable: true,
      amount_due: 300,
      currency: 'EUR',
      date: '2025-12-31T23:00:00Z',
    }),
    inv({ id: 'd', status: 'voided', date: '2025-01-01T00:00:00Z' }),
  ]
  expect(invoiceYears(list)).toEqual([2026, 2025])
  expect(filterInvoices(list, 'unpaid', 'all').map((i) => i.id)).toEqual(['b', 'c'])
  expect(filterInvoices(list, 'all', 2025).map((i) => i.id)).toEqual(['c', 'd'])
  expect(filterInvoices(list, 'paid', 2026).map((i) => i.id)).toEqual(['a'])
  expect(amountDue(list)).toEqual([
    { currency: 'USD', amount: 500, count: 1 },
    { currency: 'EUR', amount: 300, count: 1 },
  ])
  expect(minutesToWait(540)).toBe(9)
  expect(minutesToWait(1)).toBe(1)
})

it('a card expires at the end of its month; expiring within 60 days', () => {
  const now = new Date('2026-11-20T00:00:00Z')
  expect(cardState({ status: 'valid', expiry_month: 10, expiry_year: 2026 }, now)).toBe('expired')
  expect(cardState({ status: 'valid', expiry_month: 11, expiry_year: 2026 }, now)).toBe('expiring')
  expect(cardState({ status: 'valid', expiry_month: 12, expiry_year: 2026 }, now)).toBe('expiring')
  expect(cardState({ status: 'valid', expiry_month: 6, expiry_year: 2027 }, now)).toBe('ok')
  expect(cardState({ status: 'expired', expiry_month: 6, expiry_year: 2030 }, now)).toBe('expired')
})

it('billing information is checked like the server does', () => {
  const ok = { ...emptyBillingInfo, email: 'ap@acme.example', country: 'fr', vat_number: 'FR 123 456 789 01' }
  expect(validateBillingInfo(ok)).toEqual({})
  expect(normalizeBillingInfo(ok).vat_number).toEqual('FR12345678901')
  expect(normalizeBillingInfo(ok).country).toBe('FR')
  const bad = validateBillingInfo({
    ...emptyBillingInfo,
    email: 'nope',
    country: 'France',
    city: 'x'.repeat(51),
    vat_number: 'FR<1>',
  })
  expect(Object.keys(bad).sort()).toEqual(['city', 'country', 'email', 'vat_number'])
  expect(validateBillingInfo(emptyBillingInfo).email).toBeTruthy()
})

it('download all runs one at a time, counts failures and stops when cancelled', async () => {
  const waits: number[] = []
  const seen: number[] = []
  const r = await runSequential(
    [1, 2, 3],
    async (n) => {
      seen.push(n)
      if (n === 2) throw new Error('x')
    },
    {
      gapMs: 800,
      sleep: async (ms) => {
        waits.push(ms)
      },
    }
  )
  expect(r).toEqual({ done: 2, failed: 1, cancelled: false })
  expect(seen).toEqual([1, 2, 3])
  expect(waits).toEqual([800, 800])
  const ac = new AbortController()
  const r2 = await runSequential(
    [1, 2, 3],
    async (n) => {
      if (n === 1) ac.abort()
    },
    { signal: ac.signal, sleep: () => Promise.resolve() }
  )
  expect(r2).toEqual({ done: 1, failed: 0, cancelled: true })
})

describe('discounts card', () => {
  const levers = [
    { id: 'logo', percent: 3, requires: [], excludes: [] },
    { id: 'multi-year-2', percent: 5, requires: [], excludes: ['multi-year-3'] },
    { id: 'multi-year-3', percent: 12, requires: [], excludes: ['multi-year-2'] },
    { id: 'term-upfront', percent: 5, requires: ['multi-year-2', 'multi-year-3'], excludes: [] },
  ]

  it('is collapsed by default and opens with a ticked lever, a request to show, or the button', () => {
    expect(discountsExpanded({ selected: [], requests: [] })).toBe(false)
    expect(discountsExpanded({ selected: [], requests: [{ status: 'withdrawn' }] })).toBe(false)
    expect(discountsExpanded({ selected: ['logo'], requests: [] })).toBe(true)
    expect(discountsExpanded({ selected: [], requests: [{ status: 'declined' }] })).toBe(true)
    expect(discountsExpanded({ opened: true, selected: [], requests: [] })).toBe(true)
    expect(discountsExpanded({ opened: false, selected: ['logo'], requests: [] })).toBe(false)
  })

  it('says how much the levers can save, one of each exclusive pair, capped', () => {
    expect(discountsUpTo(levers, 35)).toBe(20)
    expect(discountsUpTo(levers, 10)).toBe(10)
    expect(discountsUpTo([levers[3]], 35)).toBe(0)
  })

  it('counts the discounts in the contract toward the cap and never requests them', () => {
    expect(discountRoom(35, 5)).toBe(30)
    expect(discountRoom(35, 38)).toBe(0)
    expect(discountsUpTo(levers, discountRoom(35, 30))).toBe(5)
    expect(requestableDiscounts(['case-study', 'logo'], [{ id: 'logo' }])).toEqual(['case-study'])
    expect(requestableDiscounts(['case-study'])).toEqual(['case-study'])
  })
})

it('credit notes read as what happened to the money', () => {
  const credited = {
    currency: 'USD',
    credited: 3870,
    credit_notes: [
      { id: 'cn_1', amount: 3270, date: '2026-12-08T10:00:00Z', status: 'refund_due' },
      { id: 'cn_2', amount: 500, date: '2026-12-09T10:00:00Z', status: 'adjusted' },
      { id: 'cn_3', amount: 2000, date: '2026-12-10T10:00:00Z', status: 'refunded' },
      { id: 'cn_4', amount: 100, date: '2026-12-11T10:00:00Z', status: 'something_new' },
      // The same amount, date and status as cn_1: told apart by its id.
      { id: 'cn_5', amount: 3270, date: '2026-12-08T10:00:00Z', status: 'refund_due' },
    ],
  }
  expect(creditNoteLines(credited, 'en-US')).toEqual([
    { id: 'cn_1', text: 'Credited $32.70 on Dec 8, 2026, kept for your next invoices' },
    { id: 'cn_2', text: 'Credited $5.00 on Dec 9, 2026, taken off this invoice' },
    { id: 'cn_3', text: 'Credited $20.00 on Dec 10, 2026, refunded' },
    { id: 'cn_4', text: 'Credited $1.00 on Dec 11, 2026' },
    { id: 'cn_5', text: 'Credited $32.70 on Dec 8, 2026, kept for your next invoices' },
  ])
  expect(creditedAmount(credited)).toBe(3870)
  // An older server sends neither field.
  expect(creditNoteLines(inv({}))).toEqual([])
  expect(creditedAmount(inv({}))).toBe(0)
})
