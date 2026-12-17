import { useUserRole } from '@qovery/shared/iam/feature'
import { renderWithRouter, screen } from '@qovery/shared/util-tests'
import { SectionDomainsHighlight } from './section-domains-highlight'

jest.unmock('@tanstack/react-router')
jest.mock('@qovery/shared/iam/feature', () => ({ useUserRole: jest.fn() }))

const renderCard = () =>
  renderWithRouter(<SectionDomainsHighlight />, {
    path: '/organization/$organizationId/overview',
    route: '/organization/org-1/overview',
  })

describe('SectionDomainsHighlight', () => {
  beforeEach(() => {
    window.matchMedia = jest.fn().mockReturnValue({ matches: true })
    jest
      .mocked(useUserRole)
      .mockReturnValue({ roles: ['organization:org-1:admin'], isQoveryAdminUser: false, loading: false })
  })

  afterEach(() => {
    localStorage.removeItem('domains-highlight-visible')
  })

  it('links to the current organization’s domains', async () => {
    await renderCard()
    expect(screen.getByRole('link', { name: 'View domains' })).toHaveAttribute('href', '/organization/org-1/domains')
  })

  it.each([
    { roles: ['organization:org-1:member'], loading: false },
    { roles: ['organization:org-2:admin'], loading: false },
    { roles: ['organization:org-1:admin'], loading: true },
  ])('hides the card without confirmed access ($roles, loading: $loading)', async ({ roles, loading }) => {
    jest.mocked(useUserRole).mockReturnValue({ roles, isQoveryAdminUser: false, loading })
    await renderCard()
    expect(screen.queryByText('View domains')).not.toBeInTheDocument()
  })

  it('remembers dismissal independently of the previous promotion', async () => {
    localStorage.setItem('agent-tasks-highlight-visible', 'false')
    const { userEvent, unmount } = await renderCard()
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss Domains card' }))
    expect(screen.queryByText('View domains')).not.toBeInTheDocument()
    unmount()
    await renderCard()
    expect(screen.queryByText('View domains')).not.toBeInTheDocument()
    localStorage.removeItem('agent-tasks-highlight-visible')
  })
})
