import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { OrganizationBanners } from './organization-banners'

const mockShowChat = jest.fn()
const mockRestriction = jest.fn()

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-1' }),
}))
jest.mock('@qovery/domains/organizations/feature', () => ({
  useOrganization: () => ({ data: { name: 'Acme' } }),
}))
jest.mock('@qovery/domains/clusters/feature', () => ({
  useClusterCreationRestriction: () => ({ isClusterCreationRestricted: mockRestriction() }),
}))
jest.mock('@qovery/shared/billing/feature', () => ({
  OfferHost: ({ organizationId }: { organizationId: string }) => <div>Offers for {organizationId}</div>,
  usePricingClient: jest.fn(),
}))
jest.mock('@qovery/shared/iam/feature', () => ({ useUserRole: () => ({ roles: [], isQoveryAdminUser: false }) }))
jest.mock('@qovery/shared/posthog/feature', () => ({ AnnouncementBanner: () => null }))
jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useSupportChat: () => ({ showChat: mockShowChat }),
}))

describe('OrganizationBanners', () => {
  it('shows billing offers without prompting the organization to add a card', () => {
    mockRestriction.mockReturnValue(false)
    renderWithProviders(<OrganizationBanners />)

    expect(screen.getByText('Offers for org-1')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add credit card' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Contact us' })).not.toBeInTheDocument()
  })

  it('opens support when deployments are restricted', async () => {
    mockRestriction.mockReturnValue(true)
    const { userEvent } = renderWithProviders(<OrganizationBanners />)

    expect(screen.getByText(/Deployments are restricted/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Contact us' }))
    expect(mockShowChat).toHaveBeenCalledTimes(1)
  })
})
