import { act } from '@testing-library/react'
import { type ReactNode } from 'react'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { Route } from './domains'

let mockFlagEnabled: boolean | undefined
let mockHasLoadedFlags = false
type FlagsListener = (flags: string[], variants: object, context?: { errorsLoading?: boolean }) => void
let mockFlagsListeners: FlagsListener[] = []
const mockReloadFeatureFlags = jest.fn()

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  createFileRoute: () => (options: { component: unknown }) => ({
    options,
    useParams: () => ({ organizationId: 'org-123' }),
  }),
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
  onFeatureFlags: (listener: FlagsListener) => {
    mockFlagsListeners.push(listener)
    return () => {
      mockFlagsListeners = mockFlagsListeners.filter((item) => item !== listener)
    }
  },
}

jest.mock('@qovery/domains/service-settings/feature', () => ({
  DOMAIN_DNS_STATUSES: ['failing', 'unknown', 'valid'],
  OrganizationDomains: () => <div>Organization domains</div>,
}))

const RouteComponent = Route.options.component as () => ReactNode

describe('Organization domains route', () => {
  beforeEach(() => {
    mockFlagEnabled = undefined
    mockHasLoadedFlags = false
    mockFlagsListeners = []
  })

  it('waits for the flags before redirecting', () => {
    renderWithProviders(<RouteComponent />)
    expect(screen.queryByTestId('navigate')).not.toBeInTheDocument()
    expect(screen.queryByText('Organization domains')).not.toBeInTheDocument()
  })

  it('redirects to the overview when the flags load without the domains flag', () => {
    renderWithProviders(<RouteComponent />)
    act(() => mockFlagsListeners.forEach((listener) => listener([], {})))
    expect(screen.getByTestId('navigate')).toHaveTextContent('/organization/$organizationId/overview')
  })

  it('redirects right away when the flags were already loaded without the domains flag', () => {
    mockHasLoadedFlags = true
    renderWithProviders(<RouteComponent />)
    expect(screen.getByTestId('navigate')).toBeInTheDocument()
  })

  it('offers to load the flags again when they fail to load, instead of redirecting', async () => {
    const { userEvent } = renderWithProviders(<RouteComponent />)
    act(() => mockFlagsListeners.forEach((listener) => listener([], {}, { errorsLoading: true })))
    expect(screen.queryByTestId('navigate')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(mockReloadFeatureFlags).toHaveBeenCalled()
  })

  it('shows the domains when the flag is enabled', () => {
    mockFlagEnabled = true
    renderWithProviders(<RouteComponent />)
    expect(screen.getByText('Organization domains')).toBeInTheDocument()
  })
})
