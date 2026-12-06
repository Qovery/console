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
// Personal or invalid emails give no suggestion: "gmail" is not an organization name.
export function organizationNameFromEmail(email: string): string {
  const value = email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(value) || isPersonalEmail(value)) return ''

  const labels = value.split('@')[1].split('.')
  const tld = labels.pop() ?? ''
  if (tld.length === 2 && labels.length > 1 && SECOND_LEVEL_SUFFIXES.has(labels[labels.length - 1])) labels.pop()
  const name = labels[labels.length - 1] ?? ''
  return SECOND_LEVEL_SUFFIXES.has(name) ? '' : name
}

export function suggestedOrganizationName(companyName: string, email: string): string {
  return companyName.trim() || organizationNameFromEmail(email)
}
