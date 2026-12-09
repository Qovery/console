import { type Promotion } from 'qovery-pricing-typescript-axios'
import { localDate } from './format'

/** "3 months of Starter free, until Mar 1, 2027". */
export function promotionLine(p: Pick<Promotion, 'summary' | 'ends_at'>, locale?: string): string {
  return `${p.summary}, until ${localDate(p.ends_at, locale)}`
}

/**
 * What a refused code means, in plain words. pricing-api's message is customer-safe and says which
 * rule failed; a few codes get a sentence of their own.
 */
export function promoErrorText(code: string, message: string, retryAfter?: number): string {
  switch (code) {
    case 'PROMO_CODE_RATE_LIMITED': {
      const minutes = Math.max(1, Math.ceil((retryAfter ?? 900) / 60))
      return `Too many codes that do not exist were tried. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`
    }
    case 'BILLING_ROLE_REQUIRED':
      return 'Only an Owner, Admin or Billing Manager of this organization can use a promo code.'
    case 'QOVERY_ADMIN_READ_ONLY':
      return 'Qovery admins cannot redeem a code for a customer: ask one of its Owners, Admins or Billing Managers.'
    case 'PAYMENT_ACTIONS_UNAVAILABLE':
      return 'This code needs a paid subscription, and billing changes are not available yet. Contact us.'
  }
  return message.trim() || 'This code cannot be used.'
}

/** A code is worth sending once it has 4 letters or digits. */
export const promoCodeReady = (code: string) => code.replace(/[^A-Za-z0-9]/g, '').length >= 4

/** "SSO", "Members: 10", "Clusters: unlimited". */
export function grantText(g: Promotion['grants'][number]): string {
  if (g.value === true) return g.name
  return `${g.name}: ${g.value}`
}
