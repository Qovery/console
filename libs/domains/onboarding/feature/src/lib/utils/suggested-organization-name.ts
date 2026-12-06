import { isPersonalEmail } from './personal-email-domains'

const DNS_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

// Company name sits in front of these suffixes. "acme.ne.jp" is Acme, not Ne.
const COMPOUND_PUBLIC_SUFFIXES = new Set([
  'ac.id',
  'ac.il',
  'ac.jp',
  'ac.kr',
  'ac.nz',
  'ac.th',
  'ac.uk',
  'asn.au',
  'co.id',
  'co.il',
  'co.in',
  'co.jp',
  'co.kr',
  'co.nz',
  'co.th',
  'co.uk',
  'co.za',
  'com.ar',
  'com.au',
  'com.br',
  'com.cn',
  'com.co',
  'com.ec',
  'com.eg',
  'com.es',
  'com.hk',
  'com.mx',
  'com.my',
  'com.ng',
  'com.pe',
  'com.ph',
  'com.pk',
  'com.pl',
  'com.pt',
  'com.sa',
  'com.sg',
  'com.tr',
  'com.tw',
  'com.ua',
  'com.uy',
  'com.vn',
  'ed.jp',
  'edu.au',
  'firm.in',
  'gen.in',
  'go.id',
  'go.jp',
  'go.kr',
  'gov.au',
  'gov.cn',
  'gov.il',
  'gov.uk',
  'gov.za',
  'govt.nz',
  'gr.jp',
  'id.au',
  'in.th',
  'ind.in',
  'lg.jp',
  'ltd.uk',
  'me.uk',
  'ne.jp',
  'ne.kr',
  'net.au',
  'net.br',
  'net.cn',
  'net.il',
  'net.in',
  'net.nz',
  'net.uk',
  'net.za',
  'or.id',
  'or.jp',
  'or.kr',
  'org.au',
  'org.br',
  'org.cn',
  'org.il',
  'org.in',
  'org.nz',
  'org.uk',
  'org.za',
  'plc.uk',
  're.kr',
  'web.id',
  'web.za',
])

function isDnsLabel(label: string): boolean {
  return DNS_LABEL.test(label)
}

export function organizationNameFromEmail(email: string): string | undefined {
  const domain = email.trim().toLowerCase().split('@')[1]
  if (!domain || !domain.includes('.') || domain.includes(' ')) return undefined

  const labels = domain.split('.')
  if (labels.length < 2 || labels.some((label) => !isDnsLabel(label))) return undefined

  const publicSuffix = labels.slice(-2).join('.')
  const lastLabel = labels[labels.length - 1] ?? ''
  const previousLabel = labels[labels.length - 2] ?? ''
  // An unknown two-letter country suffix must not become the organization name.
  if (
    labels.length >= 3 &&
    !COMPOUND_PUBLIC_SUFFIXES.has(publicSuffix) &&
    lastLabel.length === 2 &&
    previousLabel.length === 2
  ) {
    return undefined
  }

  const nameLabel =
    labels.length >= 3 && COMPOUND_PUBLIC_SUFFIXES.has(publicSuffix) ? labels[labels.length - 3] : previousLabel

  if (!nameLabel || nameLabel.length < 2 || nameLabel === 'test') return undefined

  return nameLabel.charAt(0).toUpperCase() + nameLabel.slice(1)
}

// Work email is required and personal domains stay blocked, so the domain is the company when they skip company name.
export function suggestedOrganizationName({ fullName, email }: { fullName: string; email: string }): string {
  const trimmedEmail = email.trim()
  if (trimmedEmail && !isPersonalEmail(trimmedEmail)) {
    const fromEmail = organizationNameFromEmail(trimmedEmail)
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
