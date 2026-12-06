import {
  organizationNameForCompany,
  organizationNameFromEmail,
  suggestedOrganizationName,
} from './suggested-organization-name'

describe('organization name suggestion', () => {
  it.each([
    ['jane@acme.com', 'Acme'],
    ['jane@mail.acme.com', 'Acme'],
    ['jane@acme.co.uk', 'Acme'],
    ['jane@acme.com.au', 'Acme'],
    ['jane@acme.ne.jp', 'Acme'],
    ['jane@acme.co.jp', 'Acme'],
    ['  Jane@ACME.COM ', 'Acme'],
  ])('reads a company label from %s', (email, expected) => {
    expect(organizationNameFromEmail(email)).toBe(expected)
  })

  it.each([
    '',
    'not-an-email',
    'jane@localhost',
    'jane@test.com',
    'jane@x.com',
    'jane@acme..com',
    'jane@-acme.com',
    'jane@acme.xx.jp',
  ])('does not invent a name from %s', (email) => {
    expect(organizationNameFromEmail(email)).toBeUndefined()
  })

  it('prefers the work-email domain over the person name', () => {
    expect(suggestedOrganizationName({ fullName: 'Jane Doe', email: 'jane@globex.com' })).toBe('Globex')
  })

  it('uses the person name for a personal email or a domain that cannot name an organization', () => {
    expect(suggestedOrganizationName({ fullName: 'Jane Doe', email: 'jane@gmail.com' })).toBe('Jane Doe')
    expect(suggestedOrganizationName({ fullName: 'Jane Doe', email: 'jane@gmail.com ' })).toBe('Jane Doe')
    expect(suggestedOrganizationName({ fullName: 'Jane Doe', email: 'jane@test.com' })).toBe('Jane Doe')
    expect(suggestedOrganizationName({ fullName: '  Jane   Doe ', email: '' })).toBe('Jane Doe')
  })

  it('falls back when both the domain and the name are unusable', () => {
    expect(suggestedOrganizationName({ fullName: 'test', email: 'jane@gmail.com' })).toBe('My organization')
    expect(suggestedOrganizationName({ fullName: '   ', email: '' })).toBe('My organization')
  })

  it('keeps a typed company name and replaces a blank one with the suggestion', () => {
    expect(
      organizationNameForCompany({ companyName: '  Acme Corp ', fullName: 'Jane Doe', email: 'jane@globex.com' })
    ).toBe('  Acme Corp ')
    expect(organizationNameForCompany({ companyName: '   ', fullName: 'Jane Doe', email: 'jane@globex.com' })).toBe(
      'Globex'
    )
  })
})
