import posthog from 'posthog-js'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { EnableObservabilityButton } from './enable-observability-modal'

jest.mock('posthog-js', () => ({
  capture: jest.fn(),
}))

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-1' }),
}))

const mockShowPylonForm = jest.fn()
const mockShowChat = jest.fn()

jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useSupportChat: () => ({ showPylonForm: mockShowPylonForm, showChat: mockShowChat }),
}))

const mockOpen = jest.fn()
const mockProceed = jest.fn()
const mockUseBillingPaywall = jest.fn()
const paywallState = { locked: false, pending: false }

jest.mock('@qovery/shared/billing/feature', () => ({
  useBillingPaywall: (...args: unknown[]) => mockUseBillingPaywall(...args),
}))

describe('EnableObservabilityButton', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    paywallState.locked = false
    paywallState.pending = false
    mockProceed.mockImplementation((_action: string, go: () => void) => go())
    mockUseBillingPaywall.mockImplementation(() => ({
      locked: () => paywallState.locked,
      open: mockOpen,
      proceed: mockProceed,
      pending: paywallState.pending,
      element: <div data-testid="paywall-element" />,
    }))
  })

  it('should open the support chat when the gate is open', async () => {
    const callback = jest.fn()
    const { userEvent } = renderWithProviders(
      <EnableObservabilityButton source="logs-placeholder" callback={callback} />
    )

    await userEvent.click(screen.getByRole('button', { name: 'Turn on Observe' }))

    expect(mockProceed).toHaveBeenCalledWith('observe.enable', mockShowChat)
    expect(mockShowChat).toHaveBeenCalledTimes(1)
    expect(mockShowPylonForm).not.toHaveBeenCalled()
    expect(mockOpen).not.toHaveBeenCalled()
    expect(callback).toHaveBeenCalledTimes(1)
    expect(posthog.capture).toHaveBeenCalledWith('observe-contact-us-clicked', {
      source: 'logs-placeholder',
      path: 'chat',
    })
  })

  it('should open the paywall when the gate is locked', async () => {
    paywallState.locked = true
    const { userEvent } = renderWithProviders(<EnableObservabilityButton source="monitoring-teaser" />)

    await userEvent.click(screen.getByRole('button', { name: 'Turn on Observe' }))

    expect(mockOpen).toHaveBeenCalledWith('observe.enable')
    expect(mockProceed).not.toHaveBeenCalled()
    expect(mockShowChat).not.toHaveBeenCalled()
    expect(mockShowPylonForm).not.toHaveBeenCalled()
    expect(posthog.capture).toHaveBeenCalledWith('observe-contact-us-clicked', {
      source: 'monitoring-teaser',
      path: 'paywall',
    })
  })

  it('should read the observe.enable gate of the route organization', () => {
    renderWithProviders(<EnableObservabilityButton source="monitoring-teaser" />)

    expect(mockUseBillingPaywall).toHaveBeenCalledWith(
      'org-1',
      { actions: ['observe.enable'] },
      expect.objectContaining({ onContactSales: mockShowChat, variant: 'page' })
    )
    expect(screen.getByTestId('paywall-element')).toBeInTheDocument()
  })

  it('should show a loading state while the gate is being read', () => {
    paywallState.pending = true
    renderWithProviders(<EnableObservabilityButton source="monitoring-teaser" />)

    expect(screen.getByTestId('spinner')).toBeInTheDocument()
  })

  it('should do nothing on keyboard activation while the gate is being read', async () => {
    paywallState.pending = true
    const callback = jest.fn()
    const { userEvent } = renderWithProviders(
      <EnableObservabilityButton source="monitoring-teaser" callback={callback} />
    )

    screen.getByRole('button').focus()
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard(' ')

    expect(callback).not.toHaveBeenCalled()
    expect(posthog.capture).not.toHaveBeenCalled()
    expect(mockProceed).not.toHaveBeenCalled()
    expect(mockOpen).not.toHaveBeenCalled()
  })

  it('should let the text override the default label', () => {
    renderWithProviders(<EnableObservabilityButton source="logs-placeholder" text="Unlock with Observe plan" />)

    expect(screen.getByRole('button', { name: 'Unlock with Observe plan' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Turn on Observe' })).not.toBeInTheDocument()
  })
})
