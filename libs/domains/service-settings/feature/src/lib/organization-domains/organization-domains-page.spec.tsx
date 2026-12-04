import { act, renderWithProviders, screen } from '@qovery/shared/util-tests'
import { OrganizationDomainsPage } from './organization-domains-page'

let mockFlagEnabled: boolean | undefined
let mockHasLoadedFlags = false
let mockGroups: Record<string, string> = {}
type FlagsListener = (flags: string[], variants: object, context?: { errorsLoading?: boolean }) => void
let mockFlagsListeners: FlagsListener[] = []
const mockReloadFeatureFlags = jest.fn()

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-123' }),
  Navigate: ({ to }: { to: string }) => <div data-testid="navigate">{to}</div>,
}))

jest.mock('posthog-js/react', () => ({
  useFeatureFlagEnabled: () => mockFlagEnabled,
  usePostHog: () => mockPostHog,
}))

const mockPostHog = {
  get featureFlags() {
    return { hasLoadedFlags: mockHasLoadedFlags }
  },
  reloadFeatureFlags: () => mockReloadFeatureFlags(),
  getGroups: () => mockGroups,
  onFeatureFlags: (listener: FlagsListener) => {
    mockFlagsListeners.push(listener)
    return () => {
      mockFlagsListeners = mockFlagsListeners.filter((item) => item !== listener)
    }
  },
}

jest.mock('./organization-domains', () => ({
  OrganizationDomains: () => <div>Organization domains</div>,
}))

describe('OrganizationDomainsPage', () => {
  beforeEach(() => {
    mockFlagEnabled = undefined
    mockHasLoadedFlags = false
    mockFlagsListeners = []
    mockGroups = { organization_id: 'org-123' }
  })

  it('waits for the flags before redirecting', () => {
    renderWithProviders(<OrganizationDomainsPage />)
    expect(screen.queryByTestId('navigate')).not.toBeInTheDocument()
    expect(screen.queryByText('Organization domains')).not.toBeInTheDocument()
  })

  it('redirects to the overview when the flags load without the domains flag', () => {
    renderWithProviders(<OrganizationDomainsPage />)
    act(() => mockFlagsListeners.forEach((listener) => listener([], {})))
    expect(screen.getByTestId('navigate')).toHaveTextContent('/organization/$organizationId/overview')
  })

  it('redirects right away when the flags were already loaded without the domains flag', () => {
    mockHasLoadedFlags = true
    renderWithProviders(<OrganizationDomainsPage />)
    expect(screen.getByTestId('navigate')).toBeInTheDocument()
  })

  it('offers to load the flags again when they fail to load, instead of redirecting', async () => {
    const { userEvent } = renderWithProviders(<OrganizationDomainsPage />)
    act(() => mockFlagsListeners.forEach((listener) => listener([], {}, { errorsLoading: true })))
    expect(screen.queryByTestId('navigate')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(mockReloadFeatureFlags).toHaveBeenCalled()
  })

  it('waits for the flags of the organization before redirecting after switching organizations', () => {
    // The flags loaded are those of the previous organization: its layout has not set the new group yet.
    mockHasLoadedFlags = true
    mockGroups = { organization_id: 'previous-org' }
    renderWithProviders(<OrganizationDomainsPage />)
    act(() => mockFlagsListeners.forEach((listener) => listener([], {})))
    expect(screen.queryByTestId('navigate')).not.toBeInTheDocument()

    // The layout sets the group of this organization and its flags load.
    mockGroups = { organization_id: 'org-123' }
    act(() => mockFlagsListeners.forEach((listener) => listener([], {})))
    expect(screen.getByTestId('navigate')).toBeInTheDocument()
  })

  it('shows the domains when the flag is enabled', () => {
    mockFlagEnabled = true
    renderWithProviders(<OrganizationDomainsPage />)
    expect(screen.getByText('Organization domains')).toBeInTheDocument()
  })
})
