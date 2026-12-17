import { useNavigate, useParams } from '@tanstack/react-router'
import posthog from 'posthog-js'
import { type ComponentPropsWithoutRef, useContext as mockUseContext, useEffect as mockUseEffect } from 'react'
import { DevopsCopilotContext as mockCopilotContext } from '@qovery/shared/devops-copilot/context'
import { ModalProvider } from '@qovery/shared/ui'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { OnboardingCard } from '../onboarding-card/onboarding-card'
import { OnboardingCopilot } from '../onboarding-copilot/onboarding-copilot'
import { readPendingOnboarding, savePendingOnboarding } from '../utils/pending-onboarding'
import { OnboardingCluster } from './onboarding-cluster'

const mockSendMessage = jest.fn()

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useNavigate: jest.fn(),
  useParams: jest.fn(),
  Link: ({
    to,
    params,
    onClick,
    children,
    ...props
  }: ComponentPropsWithoutRef<'a'> & { to: string; params: { organizationId: string } }) => (
    <a
      {...props}
      href={to.replace('$organizationId', params.organizationId)}
      onClick={(event) => {
        event.preventDefault()
        onClick?.(event)
      }}
    >
      {children}
    </a>
  ),
}))
jest.mock('@qovery/shared/auth', () => ({ useAuth: () => ({ user: { sub: 'user-1' } }) }))
jest.mock('@qovery/shared/devops-copilot/feature', () => ({
  DevopsCopilotTrigger: function MockCopilot() {
    const { devopsCopilotOpen, setDevopsCopilotOpen, sendMessageRef } = mockUseContext(mockCopilotContext)
    mockUseEffect(() => {
      if (sendMessageRef) sendMessageRef.current = mockSendMessage
    }, [sendMessageRef])
    if (!devopsCopilotOpen) return null
    return (
      <div role="dialog" aria-label="Copilot">
        <button onClick={() => setDevopsCopilotOpen(false)}>Close Copilot</button>
      </div>
    )
  },
}))
jest.mock('posthog-js', () => ({ capture: jest.fn() }))
const navigate = jest.fn()
const progress = {
  organizationId: 'created-org',
  projectId: 'created-project',
  completionTracked: true,
  profile: {
    full_name: 'John Doe',
    user_email: 'john@acme.com',
    company_name: 'Acme',
    organization_name: 'Acme',
    phone: '',
  },
}
function renderCluster() {
  return renderWithProviders(
    <ModalProvider>
      <OnboardingCard step={2}>
        <OnboardingCluster />
      </OnboardingCard>
    </ModalProvider>
  )
}

describe('OnboardingCluster', () => {
  beforeEach(() => {
    sessionStorage.clear()
    jest.clearAllMocks()
    navigate.mockResolvedValue(undefined)
    jest.mocked(useParams).mockReturnValue({ organizationId: 'created-org' })
    jest.mocked(useNavigate).mockReturnValue(navigate)
    savePendingOnboarding('user-1', progress)
  })
  afterEach(() => sessionStorage.clear())

  it('copies the agent prompt without starting manual creation or losing progress', async () => {
    const { userEvent } = renderCluster()
    await userEvent.click(screen.getByRole('button', { name: 'Onboard your agent' }))
    expect(await navigator.clipboard.readText()).toContain('Qovery organization created-org')
    expect(navigate).not.toHaveBeenCalled()
    expect(readPendingOnboarding('user-1')).toEqual(progress)
    expect(posthog.capture).toHaveBeenCalledWith('organization-agent-setup-clicked', {
      organization_id: 'created-org',
      source: 'onboarding-cluster',
      copy_result: 'copied',
    })
  })

  it('shows step two and opens the existing cloud cluster flow', async () => {
    const { userEvent } = renderCluster()
    expect(screen.getByRole('progressbar')).toHaveValue(2)
    expect(screen.queryByRole('button', { name: 'Need help? Ask Qopilot' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Create a cluster/ }))
    expect(navigate).toHaveBeenCalledWith({
      to: '/organization/$organizationId/cluster/new',
      params: { organizationId: 'created-org' },
    })
    expect(posthog.capture).toHaveBeenCalledTimes(1)
    expect(posthog.capture).toHaveBeenCalledWith('onboarding-cluster-selected', {
      option: 'create-cluster',
      organization_id: 'created-org',
      $groups: { organization_id: 'created-org' },
    })
    expect(readPendingOnboarding('user-1')).toEqual(progress)
  })
  it('links to the hosted demo platform without discarding profile progress', async () => {
    const { userEvent } = renderCluster()
    const demoLink = screen.getByRole('link', { name: /Test the platform/ })
    expect(demoLink).toHaveAttribute('href', 'https://console-demo.qovery.com')
    expect(demoLink).toHaveAttribute('target', '_self')
    demoLink.addEventListener('click', (event) => event.preventDefault())
    await userEvent.click(demoLink)
    expect(navigate).not.toHaveBeenCalled()
    expect(posthog.capture).toHaveBeenCalledTimes(1)
    expect(posthog.capture).toHaveBeenCalledWith('onboarding-demo-selected', {
      option: 'platform-demo',
      organization_id: 'created-org',
      $groups: { organization_id: 'created-org' },
    })
    expect(readPendingOnboarding('user-1')).toEqual(progress)
  })
  it('does not show the redundant explore link', () => {
    renderCluster()
    expect(screen.queryByRole('link', { name: /^explore.*platform/i })).not.toBeInTheDocument()
  })
  it('goes back to the saved profile without discarding created resources', async () => {
    const { userEvent } = renderCluster()
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/onboarding/profile' })
    expect(readPendingOnboarding('user-1')).toEqual(progress)
  })
  it('returns to the overview when there is no matching profile to resume', async () => {
    jest.mocked(useParams).mockReturnValue({ organizationId: 'other-org' })
    const { userEvent } = renderCluster()
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(navigate).toHaveBeenCalledWith({
      to: '/organization/$organizationId/overview',
      params: { organizationId: 'other-org' },
    })
    expect(readPendingOnboarding('user-1')).toEqual(progress)
  })
  it('opens the demo Copilot with the installation prompt only once', async () => {
    const { userEvent } = renderWithProviders(<OnboardingCopilot />)
    expect(screen.queryByRole('dialog', { name: 'Copilot' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Need help? Ask Qopilot' }))
    expect(screen.getByRole('dialog', { name: 'Copilot' })).toBeInTheDocument()
    expect(mockSendMessage).toHaveBeenCalledWith("I can't install the demo cluster, explain how to do it.")
    await userEvent.click(screen.getByRole('button', { name: 'Close Copilot' }))
    expect(screen.queryByRole('dialog', { name: 'Copilot' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Need help? Ask Qopilot' }))
    expect(screen.getByRole('dialog', { name: 'Copilot' })).toBeInTheDocument()
    expect(mockSendMessage).toHaveBeenCalledTimes(1)
  })
})
