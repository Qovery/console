import { isPersonalEmail } from './personal-email-domains'

// Generic second-level labels used under country TLDs (co.uk, ne.jp, com.br, gob.ar, ...).
// Not a full public suffix list: an unknown suffix gives a wrong but editable suggestion.
const SECOND_LEVEL_SUFFIXES = new Set([
  'ac',
  'biz',
  'co',
  'com',
  'ed',
  'edu',
  'firm',
  'gen',
  'go',
  'gob',
  'gov',
  'gr',
  'gv',
  'ind',
  'info',
  'lg',
  'ltd',
  'me',
  'mil',
  'ne',
  'net',
  'nom',
  'or',
  'org',
  'plc',
  'sch',
])

// acme.com -> "acme", eu.acme.co.uk -> "acme", acme.ne.jp -> "acme".
function registrableLabel(domain: string): string {
  const labels = domain.split('.')
  const tld = labels.pop() ?? ''
  if (tld.length === 2 && labels.length > 1 && SECOND_LEVEL_SUFFIXES.has(labels[labels.length - 1])) labels.pop()
  return labels[labels.length - 1] ?? ''
}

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

// Personal or invalid emails give no suggestion: "gmail" is not an organization name.
export function organizationNameFromEmail(email: string): string {
  const value = email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(value) || isPersonalEmail(value)) return ''

  const name = registrableLabel(value.split('@')[1])
  return SECOND_LEVEL_SUFFIXES.has(name) || CONSUMER_MAIL_BRANDS.has(name) ? '' : name
}

export function suggestedOrganizationName(companyName: string, email: string): string {
  return companyName.trim() || organizationNameFromEmail(email)
}
