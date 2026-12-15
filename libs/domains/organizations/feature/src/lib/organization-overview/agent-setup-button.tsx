import posthog from 'posthog-js'
import { useState } from 'react'
import { Button, Icon } from '@qovery/shared/ui'

const AGENT_SKILLS_GUIDE = 'https://www.qovery.com/docs/getting-started/quickstart/agent-skills.md'

export function AgentSetupButton({ organizationId }: { organizationId: string }) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'manual'>('idle')
  const prompt = `Set up my coding agent for Qovery organization ${organizationId}. Fetch ${AGENT_SKILLS_GUIDE} and follow the installation instructions for my agent. Then help me get started on this organization and deploy my application with Qovery until the first deployment succeeds. Stop only when I need to sign in.`

  const copyPrompt = async () => {
    posthog.capture('organization-agent-setup-clicked', { organization_id: organizationId })
    try {
      await navigator.clipboard.writeText(prompt)
      setCopyState('copied')
    } catch {
      setCopyState('manual')
    }
  }

  return (
    <div className="flex max-w-full flex-col items-start gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        color="neutral"
        data-action="org-overview__copy-agent-setup"
        title="Copy setup instructions for your coding agent"
        onClick={copyPrompt}
      >
        <Icon iconName={copyState === 'copied' ? 'check' : 'robot'} />
        <span aria-live="polite">{copyState === 'copied' ? 'Paste into your agent' : 'Set up your agent'}</span>
        {copyState !== 'copied' && <Icon iconName="copy" />}
      </Button>
      {copyState === 'manual' && (
        <div role="status" className="max-w-prose text-sm text-neutral">
          <p>Copy this prompt and paste it into your agent.</p>
          <p className="mt-1 select-all break-words rounded border border-neutral p-2">{prompt}</p>
        </div>
      )}
    </div>
  )
}
