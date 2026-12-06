import {
  authProviderFromSubject,
  emailClass,
  entryReferrerDomain,
  profileFieldErrorCode,
} from './onboarding-profile-tracking'

describe('onboarding profile tracking', () => {
  it.each([
    ['google-oauth2|123', 'google'],
    ['github|123', 'github'],
    ['Gitlab|123', 'gitlab'],
    ['bitbucket|123', 'bitbucket'],
    ['windowslive|123', 'microsoft'],
    ['samlp|acme|123', 'saml'],
    ['oidc|acme|123', 'saml'],
    ['auth0|123', 'email'],
    ['user-1', 'unknown'],
    [undefined, 'unknown'],
  ])('maps subject %s to %s', (sub, provider) => {
    expect(authProviderFromSubject(sub)).toBe(provider)
  })

  it.each([
    ['ada@gmail.com', 'personal'],
    ['ada@acme.com', 'company'],
    ['', 'unknown'],
    ['not-an-email', 'unknown'],
  ])('classifies %s as %s', (email, expected) => {
    expect(emailClass(email)).toBe(expected)
  })

  it('reads the referrer host and ignores a missing or invalid referrer', () => {
    const original = document.referrer
    const setReferrer = (value: string) => {
      Object.defineProperty(document, 'referrer', { configurable: true, value })
    }

    try {
      expect(entryReferrerDomain()).toBeNull()
      setReferrer('https://www.qovery.com/pricing')
      expect(entryReferrerDomain()).toBe('www.qovery.com')
      setReferrer('not a url')
      expect(entryReferrerDomain()).toBeNull()
    } finally {
      setReferrer(original)
    }
  })

  it.each([
    ['Please enter your professional email address.', 'personal_domain'],
    ['Please choose an organization name other than "test".', 'reserved_name'],
    ['Please enter your organization name.', 'required'],
    ['Something new', 'invalid'],
    [undefined, 'invalid'],
  ])('maps %s to %s', (message, code) => {
    expect(profileFieldErrorCode(message)).toBe(code)
  })
})
