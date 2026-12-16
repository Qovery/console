import posthog from 'posthog-js'
import { useEffect, useState } from 'react'
import { Button, Icon, Tooltip } from '@qovery/shared/ui'

const AGENT_SKILLS_GUIDE = 'https://www.qovery.com/docs/getting-started/quickstart/agent-skills.md'

export function AgentSetupButton({
  organizationId,
  source,
}: {
  organizationId: string
  source: 'org-overview' | 'onboarding-cluster'
}) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'manual'>('idle')
  const prompt = `Set up my coding agent for Qovery organization ${organizationId}. Fetch ${AGENT_SKILLS_GUIDE} and follow the installation instructions for my agent. Then help me get started on this organization and deploy my application with Qovery until the first deployment succeeds. Stop only when I need to sign in.`

  const copied = copyState === 'copied'

  useEffect(() => {
    if (!copied) return
    const timeout = window.setTimeout(() => setCopyState('idle'), 2400)
    return () => window.clearTimeout(timeout)
  }, [copied])

  const copyPrompt = async () => {
    posthog.capture('organization-agent-setup-clicked', { organization_id: organizationId, source })
    try {
      await navigator.clipboard.writeText(prompt)
      setCopyState('copied')
    } catch {
      setCopyState('manual')
    }
  }

  return (
    <div className="flex max-w-full flex-col items-start gap-2">
      <Tooltip open={copied} content="Paste it into your coding agent.">
        <Button
          type="button"
          size="md"
          radius="full"
          className="group h-9 pl-[11px] pr-[15px] focus-visible:-outline-offset-2 motion-reduce:transition-none motion-reduce:active:scale-100"
          data-copied={copied}
          variant="outline"
          color="neutral"
          data-action={`${source}__copy-agent-setup`}
          aria-label="Onboard your agent"
          title="Copy setup prompt for your coding agent"
          onClick={copyPrompt}
        >
          <span aria-hidden="true" className="grid place-items-center">
            <span className="col-start-1 row-start-1 flex items-center gap-[5px] group-data-[copied=true]:opacity-0 motion-safe:transition-[opacity,transform] motion-safe:group-data-[copied=true]:-translate-y-1">
              <img
                src="/assets/ai-tools/claude.svg"
                alt=""
                className="size-[17px] motion-safe:transition-transform motion-safe:group-hover:rotate-[12deg]"
              />
              <span className="h-4 w-[15px] bg-current [mask:url('/assets/ai-tools/cursor.svg')_center/contain_no-repeat] motion-safe:transition-transform motion-safe:group-hover:-rotate-[6deg]" />
              <img
                src="/assets/ai-tools/codex.png"
                alt=""
                className="size-[17px] motion-safe:transition-transform motion-safe:group-hover:rotate-[6deg]"
              />
              <span className="ml-[5px] whitespace-nowrap">Onboard your agent</span>
            </span>
            <span className="col-start-1 row-start-1 flex items-center gap-1 text-[13px] text-positive opacity-0 group-data-[copied=true]:opacity-100 motion-safe:transition-[opacity,transform] motion-safe:group-data-[copied=false]:translate-y-1">
              <Icon iconName="check" /> Prompt copied
            </span>
          </span>
        </Button>
      </Tooltip>
      <span aria-live="polite" className="sr-only">
        {copied ? 'Prompt copied. Paste it into your coding agent.' : ''}
      </span>
      {copyState === 'manual' && (
        <div role="status" className="min-w-0 max-w-full text-sm text-neutral">
          <p>Copy this prompt and paste it into your agent.</p>
          <p className="mt-1 select-all rounded border border-neutral p-2 [overflow-wrap:anywhere]">{prompt}</p>
        </div>
      )}
    </div>
  )
}
