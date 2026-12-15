import { redirectLegacyBillingEmailLinks } from './settings-billing-notifications'

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  // jsdom has no Response, which TanStack's redirect builds
  redirect: (options: unknown) => ({ redirect: true, options }),
}))

describe('redirectLegacyBillingEmailLinks', () => {
  const thrownBy = (search: string) => {
    try {
      redirectLegacyBillingEmailLinks({ params: { organizationId: 'org-1' }, search })
    } catch (error) {
      return error
    }
    return undefined
  }

  it('should send the emails link ?section=emails to Settings, Notifications, Billing', () => {
    const error = thrownBy('?section=emails')

    expect(error).toEqual({
      redirect: true,
      options: {
        to: '/organization/$organizationId/settings/notifications',
        params: { organizationId: 'org-1' },
        replace: true,
      },
    })
  })

  it('should send an earlier plan proposal link to Usage with the proposal selected', () => {
    expect(thrownBy('?proposal=12')).toEqual({
      redirect: true,
      options: {
        to: '/organization/$organizationId/settings/usage',
        params: { organizationId: 'org-1' },
        search: { proposal: 12 },
        replace: true,
      },
    })
  })

  it.each(['', '?section=usage', '?proposal=1e3', '?proposal=9007199254740993'])(
    'should keep Billing for search %s',
    (search) => {
      expect(thrownBy(search)).toBeUndefined()
    }
  )
})
