import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { AgentSetupButton } from './agent-setup-button'

describe('AgentSetupButton', () => {
  it('copies the setup guide for the active organization and tells the user where to paste it', async () => {
    const { userEvent } = renderWithProviders(<AgentSetupButton organizationId="org-123" />)
    await userEvent.click(screen.getByRole('button', { name: 'Set up your agent' }))

    const prompt = await navigator.clipboard.readText()
    expect(prompt).toContain('Qovery organization org-123')
    expect(prompt).toContain('https://www.qovery.com/docs/getting-started/quickstart/agent-skills.md')
    expect(screen.getByRole('button', { name: 'Paste into your agent' })).toBeInTheDocument()
  })

  it('shows the prompt for manual copying when clipboard access is denied', async () => {
    const { userEvent } = renderWithProviders(<AgentSetupButton organizationId="org-456" />)
    jest.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('Clipboard access denied'))
    await userEvent.click(screen.getByRole('button', { name: 'Set up your agent' }))

    expect(screen.getByRole('status')).toHaveTextContent('Qovery organization org-456')
    expect(screen.getByRole('button', { name: 'Set up your agent' })).toBeInTheDocument()
  })
})
