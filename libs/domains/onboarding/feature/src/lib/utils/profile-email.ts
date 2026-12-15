import { getDomainWithoutSuffix } from 'tldts'
import { PERSONAL_EMAIL_DOMAINS } from './personal-email-domains'

// A dot-separated local part and DNS labels with no leading or trailing hyphens.
export const EMAIL_PATTERN =
  /^[A-Z0-9_%+-]+(?:\.[A-Z0-9_%+-]+)*@(?:[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?\.)+[A-Z]{2,63}$/i

// Consumer mail brands that exist under many country domains (aol.co.uk, yahoo.com.ar, ...),
// which the exact-domain personal list cannot all cover. Kept short on purpose: deriving
// brands from the whole list would also block real companies such as google or orange.
const CONSUMER_MAIL_BRANDS = new Set([
  'aol',
  'gmail',
  'gmx',
  'googlemail',
  'hotmail',
  'icloud',
  'live',
  'msn',
  'outlook',
  'protonmail',
  'yahoo',
  'yandex',
  'ymail',
])

export function getProfileEmail(email: string): {
  emailClass: 'unknown' | 'personal' | 'company'
  organizationName: string
} {
  const value = email.trim().toLowerCase()
  if (!EMAIL_PATTERN.test(value)) return { emailClass: 'unknown', organizationName: '' }

  const domain = value.split('@')[1]
  const organizationName = getDomainWithoutSuffix(domain, { allowPrivateDomains: true }) ?? ''
  if (PERSONAL_EMAIL_DOMAINS.has(domain) || CONSUMER_MAIL_BRANDS.has(organizationName)) {
    return { emailClass: 'personal', organizationName: '' }
  }
  return { emailClass: 'company', organizationName }
}
