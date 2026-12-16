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
          className="group h-auto min-h-9 max-w-full gap-2.5 px-3 py-1.5 focus-visible:-outline-offset-2 motion-reduce:transition-none motion-reduce:active:scale-100 max-[400px]:gap-1.5 max-[400px]:px-2"
          data-copied={copied}
          variant="outline"
          color="neutral"
          data-action={`${source}__copy-agent-setup`}
          aria-label="Onboard your agent"
          onClick={copyPrompt}
        >
          <span aria-hidden="true" className="flex shrink-0 items-center gap-[5px]">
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
          </span>
          <span
            aria-hidden="true"
            className="grid min-w-0 place-items-center text-center leading-4 [perspective:300px]"
          >
            <span className="col-start-1 row-start-1 group-data-[copied=true]:opacity-0 motion-safe:transition-[opacity,transform] motion-safe:duration-200 motion-safe:ease-out motion-safe:group-data-[copied=true]:[transform:translateY(-25%)_rotateX(55deg)]">
              Onboard your agent
            </span>
            <span className="col-start-1 row-start-1 text-positive opacity-0 group-data-[copied=true]:opacity-100 motion-safe:transition-[opacity,transform] motion-safe:duration-200 motion-safe:ease-out motion-safe:group-data-[copied=false]:[transform:translateY(25%)_rotateX(-55deg)]">
              Prompt copied
            </span>
          </span>
          <span aria-hidden="true" className="grid size-4 shrink-0 place-items-center text-neutral-subtle">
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
