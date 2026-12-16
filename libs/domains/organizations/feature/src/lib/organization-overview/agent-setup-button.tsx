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
      <Tooltip
        open={copied}
        content={
          <span className="block text-center">
            <strong className="block font-medium">Prompt copied</strong>Paste it into your coding agent.
          </span>
        }
      >
        <Button
          type="button"
          size="md"
          radius="full"
          className="group h-9 gap-2 pl-1.5 pr-3 focus-visible:-outline-offset-2 motion-reduce:transition-none motion-reduce:active:scale-100"
          data-copied={copied}
          variant="outline"
          color="neutral"
          data-action={`${source}__copy-agent-setup`}
          aria-label="Onboard your agent"
          onClick={copyPrompt}
        >
          <span
            aria-hidden="true"
            className="flex -space-x-1.5 [&>span]:grid [&>span]:size-6 [&>span]:place-items-center [&>span]:rounded-full [&>span]:border [&>span]:border-neutral [&>span]:bg-background"
          >
            <span>
              <img
                src="/assets/ai-tools/claude.svg"
                alt=""
                className="size-3.5 motion-safe:transition-transform motion-safe:group-hover:rotate-[12deg]"
              />
            </span>
            <span>
              <span className="size-3.5 bg-current [mask:url('/assets/ai-tools/cursor.svg')_center/contain_no-repeat] motion-safe:transition-transform motion-safe:group-hover:-rotate-[6deg]" />
            </span>
            <span>
              <img
                src="/assets/ai-tools/codex.png"
                alt=""
                className="size-3.5 motion-safe:transition-transform motion-safe:group-hover:rotate-[6deg]"
              />
            </span>
          </span>
          <span className="whitespace-nowrap">Onboard your agent</span>
          <span aria-hidden="true" className="grid size-4 place-items-center text-neutral-subtle">
            <Icon
              iconName="copy"
              className="col-start-1 row-start-1 group-data-[copied=true]:opacity-0 motion-safe:transition-opacity"
            />
            <Icon
              iconName="check"
              className="col-start-1 row-start-1 text-positive opacity-0 group-data-[copied=true]:opacity-100 motion-safe:transition-opacity"
            />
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
