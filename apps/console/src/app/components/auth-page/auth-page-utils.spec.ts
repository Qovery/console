import { readAuthEntryReferrer } from '@qovery/shared/auth'
import { authPageBeforeLoad, clearAuthEntry, readAuthEntry } from './auth-page-utils'

describe('auth entry', () => {
  beforeEach(() => {
    sessionStorage.clear()
    localStorage.clear()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('remembers the screen and redirect of a `?connection=` auto-login', async () => {
    const login = jest.fn().mockResolvedValue(undefined)

    await authPageBeforeLoad({
      page: 'signup',
      auth: { isAuthenticated: false, login },
      search: { connection: 'acme.com', redirect: '/organization/123/overview' },
    })

    expect(login).toHaveBeenCalledWith('/organization/123/overview', 'acme')
    expect(readAuthEntry()).toEqual({ screen: 'signup', redirect: '/organization/123/overview' })
  })

  it.each([
    ['https://docs.example.com/setup?token=private', 'docs.example.com'],
    ['', null],
  ])('keeps the original referring domain through an SSO retry from %j', async (referrer, expected) => {
    const entry = { page: 'signup' as const, auth: { isAuthenticated: false, login: jest.fn() }, search: {} }
    const documentReferrer = jest.spyOn(Document.prototype, 'referrer', 'get').mockReturnValue(referrer)

    await authPageBeforeLoad(entry)
    expect(readAuthEntryReferrer()).toBe(expected)
    documentReferrer.mockReturnValue('https://auth.example.com/authorize')
    await authPageBeforeLoad({ ...entry, search: { connection: 'acme.com' } })

    expect(entry.auth.login).toHaveBeenCalled()
    expect(readAuthEntryReferrer()).toBe(expected)
  })

  it('remembers SAML SSO as the last used login of a `?connection=` auto-login', async () => {
    localStorage.setItem('lastUsedLogin', 'github')

    await authPageBeforeLoad({
      page: 'login',
      auth: { isAuthenticated: false, login: jest.fn().mockResolvedValue(undefined) },
      search: { connection: 'acme' },
    })

    expect(localStorage.getItem('lastUsedLogin')).toBe('saml_sso')
  })

  it('falls back to the login page and the root when nothing was remembered', () => {
    expect(readAuthEntry()).toEqual({ screen: 'login', redirect: '/' })
  })

  it('forgets the entry once cleared', async () => {
    await authPageBeforeLoad({
      page: 'signup',
      auth: { isAuthenticated: false, login: jest.fn().mockResolvedValue(undefined) },
      search: { connection: 'acme.com' },
    })

    clearAuthEntry()

    expect(readAuthEntry()).toEqual({ screen: 'login', redirect: '/' })
  })

  it('still starts the `?connection=` auto-login when the session storage is unavailable', async () => {
    const login = jest.fn().mockResolvedValue(undefined)
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    jest.spyOn(console, 'error').mockImplementation(() => undefined)

    await authPageBeforeLoad({
      page: 'signup',
      auth: { isAuthenticated: false, login },
      search: { connection: 'acme.com' },
    })

    expect(login).toHaveBeenCalledWith('/', 'acme')
  })
})
