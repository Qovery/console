import { isPersonalEmail } from './personal-email-domains'

const SECOND_LEVEL_SUFFIXES = new Set(['ac', 'co', 'com', 'edu', 'gov', 'net', 'org'])

// acme.com -> "acme", eu.acme.co.uk -> "acme". Personal or invalid emails give no suggestion.
export function organizationNameFromEmail(email: string): string {
  const value = email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(value) || isPersonalEmail(value)) return ''

  const labels = value.split('@')[1].split('.')
  labels.pop()
  if (labels.length > 1 && SECOND_LEVEL_SUFFIXES.has(labels[labels.length - 1])) labels.pop()
  return labels[labels.length - 1] ?? ''
}

export function suggestedOrganizationName(companyName: string, email: string): string {
  return companyName.trim() || organizationNameFromEmail(email)
}
