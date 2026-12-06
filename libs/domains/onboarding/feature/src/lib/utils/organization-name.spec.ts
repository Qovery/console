import { organizationNameFromEmail, suggestedOrganizationName } from './organization-name'

describe('organizationNameFromEmail', () => {
  it.each([
    ['john@acme.com', 'acme'],
    ['john@ACME.io', 'acme'],
    ['john@eu.acme.com', 'acme'],
    ['john@acme.co.uk', 'acme'],
    ['john@team.acme.com.au', 'acme'],
    [' john@acme.dev ', 'acme'],
  ])('derives %j as %j', (email, name) => {
    expect(organizationNameFromEmail(email)).toBe(name)
  })

  it.each(['', 'john', 'john@', 'john@acme', 'john@gmail.com', 'john@proton.me'])(
    'does not suggest a name for %j',
    (email) => {
      expect(organizationNameFromEmail(email)).toBe('')
    }
  )
})

describe('suggestedOrganizationName', () => {
  it('prefers the company name over the email domain', () => {
    expect(suggestedOrganizationName(' Acme Corp ', 'john@globex.com')).toBe('Acme Corp')
    expect(suggestedOrganizationName('  ', 'john@globex.com')).toBe('globex')
  })
})
