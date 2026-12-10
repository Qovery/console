import { organizationNameFromEmail, suggestedOrganizationName } from './organization-name'

describe('organizationNameFromEmail', () => {
  it.each([
    ['john@acme.com', 'acme'],
    ['john@ACME.io', 'acme'],
    ['john@acme.co.uk', 'acme'],
    ['john@team.acme.com.au', 'acme'],
    ['john@acme.ne.jp', 'acme'],
    ['john@district.k12.ca.us', 'district'],
    ['dev+tag@my-team.github.io', 'my-team'],
    ['john@acme.gob.ar', 'acme'],
    ['john@acme.ltd.uk', 'acme'],
    ['john@google.com', 'google'],
    ['john@orange.com', 'orange'],
    ['john@eu.acme.com', 'acme'],
    [' john@acme.dev ', 'acme'],
  ])('derives %j as %j', (email, name) => {
    expect(organizationNameFromEmail(email)).toBe(name)
  })

  it.each([
    '',
    'john',
    'john@',
    'john@acme',
    'john@gmail.com',
    'john@proton.me',
    'john@co.uk',
    'john@k12.ca.us',
    'john@acme-.com',
    'john@acme..com',
    'john@-acme.com',
    'john@aol.co.uk',
    'john@hotmail.fr',
  ])('does not suggest a name for %j', (email) => {
    expect(organizationNameFromEmail(email)).toBe('')
  })
})

describe('suggestedOrganizationName', () => {
  it('prefers the company name over the email domain', () => {
    expect(suggestedOrganizationName(' Acme Corp ', 'john@globex.com')).toBe('Acme Corp')
    expect(suggestedOrganizationName('  ', 'john@globex.com')).toBe('globex')
  })
})
