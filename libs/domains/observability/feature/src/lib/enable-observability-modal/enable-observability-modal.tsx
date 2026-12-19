import { useParams } from '@tanstack/react-router'
import clsx from 'clsx'
import posthog from 'posthog-js'
import { useEffect, useState } from 'react'
import { useBillingPaywall } from '@qovery/shared/billing/feature'
import { Button } from '@qovery/shared/ui'
import { useSupportChat } from '@qovery/shared/util-hooks'
import { twMerge } from '@qovery/shared/util-js'

export function EnableObservabilityContent({ className }: { className?: string }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="h4 max-w-sm truncate text-neutral">Observability is here!</h2>
      <div className={twMerge('flex flex-col leading-relaxed', className)}>
        <p className="leading-normal text-neutral">
          We've just released our brand-new Observability feature, now available for everyone. <br />
          Why is this exciting?
        </p>
        <ul className="list-disc pl-5 text-neutral">
          <li>
            <strong>1-click setup</strong>: Dev + Ops friendly
          </li>
          <li>
            <strong>Zero maintenance</strong>: Qovery manages it for you within your infrastructure
          </li>
          <li>
            <strong>Your data stays in your infrastructure</strong>
          </li>
          <li>
            <strong>Correlated infrastructure and application events</strong>: troubleshoot with ease
          </li>
          <li>
            <strong>Faster recovery</strong>: strong MTTR (Mean Time to Repair) reduction
          </li>
          <li>
            <strong>Built to be used by Software Engineers</strong>: troubleshoot and recover directly from your
            application
          </li>
        </ul>
      </div>
    </div>
  )
}

export function EnableObservabilityVideo() {
  const [showIframe, setShowIframe] = useState(false)

  // Hack to avoid having small glitch when the modal is opened
  useEffect(() => {
    const timer = setTimeout(() => {
      setShowIframe(true)
    }, 200)

    return () => clearTimeout(timer)
  }, [])

  return (
    <div className="relative box-content aspect-video max-h-[80svh] w-full">
      <iframe
        src="https://app.supademo.com/embed/cmfcqnhn97zlz39ozsterxe7n?embed_v=2&utm_source=embed"
        loading="lazy"
        title="Monitor application performance in real time"
        allow="clipboard-write"
        allowFullScreen
        className={clsx(
          'absolute left-0 top-0 h-full w-full',
          showIframe ? 'animate-[fadein_0.12s_ease-in-out_forwards' : 'rounded bg-surface-neutral',
          !showIframe && 'invisible'
        )}
      />
    </div>
  )
}

export type EnableObservabilitySource = 'monitoring-teaser' | 'logs-placeholder'

export function EnableObservabilityButton({
  source,
  callback,
  text = 'Turn on Observe',
}: {
  source: EnableObservabilitySource
  callback?: () => void
  text?: string
}) {
  const { organizationId = '' } = useParams({ strict: false })
  const { showChat } = useSupportChat()
  const paywall = useBillingPaywall(
    organizationId,
    { actions: ['observe.enable'] },
    { onContactSales: showChat, variant: 'page' }
  )
  const locked = paywall.locked('observe.enable')

  return (
    <>
      <Button
        color="brand"
        variant="solid"
        type="button"
        size="md"
        loading={paywall.pending}
        onClick={() => {
          callback?.()
          posthog.capture('observe-contact-us-clicked', { source, path: locked ? 'paywall' : 'chat' })
          if (locked) paywall.open('observe.enable')
          else paywall.proceed('observe.enable', showChat)
        }}
      >
        {text}
      </Button>
      {paywall.element}
    </>
  )
}
