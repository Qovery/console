import posthog from 'posthog-js'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { AgentSetupButton } from './agent-setup-button'

jest.mock('posthog-js', () => ({
  capture: jest.fn(),
}))

describe('AgentSetupButton', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('copies the setup guide for the active organization and tells the user where to paste it', async () => {
    const { userEvent } = renderWithProviders(<AgentSetupButton source="org-overview" organizationId="org-123" />)
    await userEvent.click(screen.getByRole('button', { name: 'Onboard your agent' }))

    const prompt = await navigator.clipboard.readText()
    expect(prompt).toContain('Qovery organization org-123')
    expect(prompt).toContain('https://www.qovery.com/docs/getting-started/quickstart/agent-skills.md')
    expect(prompt).toContain('help me get started on this organization')
    expect(prompt).toContain('deploy my application with Qovery until the first deployment succeeds')
    expect(prompt).toContain('Use the existing organization. Check for a usable cluster first.')
    expect(prompt).toContain('Pause for sign-in, missing information or required approvals.')
    expect(prompt).toContain('Confirm the plan and costs before creating resources.')
    expect(prompt).not.toContain('Stop only when I need to sign in')
    expect(prompt).not.toContain('Stop once the skills are installed')
    expect(posthog.capture).toHaveBeenCalledTimes(1)
    expect(posthog.capture).toHaveBeenCalledWith('organization-agent-setup-clicked', {
      source: 'org-overview',
      organization_id: 'org-123',
      copy_result: 'copied',
    })
    expect(screen.getByRole('button', { name: 'Onboard your agent' })).toHaveAttribute('data-copied', 'true')
    expect(screen.getByRole('button', { name: 'Onboard your agent' })).toHaveTextContent('Setup prompt copied')
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    expect(screen.getByText('Setup prompt copied. Paste it into your coding agent.')).toBeInTheDocument()
  })

  it('shows the prompt for manual copying when clipboard access is denied', async () => {
    const { userEvent } = renderWithProviders(<AgentSetupButton source="org-overview" organizationId="org-456" />)
    jest.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('Clipboard access denied'))
    await userEvent.click(screen.getByRole('button', { name: 'Onboard your agent' }))

    expect(screen.getByRole('status')).toHaveTextContent('Qovery organization org-456')
    expect(screen.getByRole('status')).toHaveTextContent('Confirm the plan and costs before creating resources.')
    expect(posthog.capture).toHaveBeenCalledTimes(1)
    expect(posthog.capture).toHaveBeenCalledWith('organization-agent-setup-clicked', {
      source: 'org-overview',
      organization_id: 'org-456',
      copy_result: 'manual',
    })
    expect(screen.getByRole('button', { name: 'Onboard your agent' })).toBeInTheDocument()
  })
})
