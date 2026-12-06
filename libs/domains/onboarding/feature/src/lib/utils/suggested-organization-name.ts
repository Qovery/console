import { isPersonalEmail } from './personal-email-domains'

// Second labels of common two-part public suffixes. "acme.co.uk" should suggest "Acme", not "Co".
const SECOND_LEVEL_SUFFIXES = new Set(['co', 'com', 'org', 'net', 'ac', 'gov', 'edu'])

export function organizationNameFromEmail(email: string): string | undefined {
  const domain = email.trim().toLowerCase().split('@')[1]
  if (!domain || !domain.includes('.') || domain.includes(' ')) return undefined

  const labels = domain.split('.').filter(Boolean)
  if (labels.length < 2) return undefined

  const nameLabel =
    labels.length >= 3 && SECOND_LEVEL_SUFFIXES.has(labels[labels.length - 2] ?? '')
      ? labels[labels.length - 3]
      : labels[labels.length - 2]

  if (!nameLabel || nameLabel.length < 2 || nameLabel === 'test' || !/^[a-z0-9-]+$/.test(nameLabel)) return undefined

  return nameLabel.charAt(0).toUpperCase() + nameLabel.slice(1)
}

// Work email is required and personal domains stay blocked, so the domain is the company when they skip company name.
export function suggestedOrganizationName({ fullName, email }: { fullName: string; email: string }): string {
  if (email.trim() && !isPersonalEmail(email)) {
    const fromEmail = organizationNameFromEmail(email)
    if (fromEmail) return fromEmail
  }

  const name = fullName.trim().replace(/\s+/g, ' ')
  if (name && name.toLowerCase() !== 'test') return name

  return 'My organization'
}

// Mirror company name while it has text. Otherwise show the suggestion so the organization field is never a blank surprise.
export function organizationNameForCompany({
  companyName,
  fullName,
  email,
}: {
  companyName: string
  fullName: string
  email: string
}): string {
  if (companyName.trim()) return companyName
  return suggestedOrganizationName({ fullName, email })
}
