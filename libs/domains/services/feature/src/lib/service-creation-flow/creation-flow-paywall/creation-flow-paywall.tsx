import { useParams } from '@tanstack/react-router'
import type { GateIntro } from 'qovery-pricing-typescript-axios'
import { type ReactNode, useState } from 'react'
import { GatedPage, useBillingPaywall, usePricingClient } from '@qovery/shared/billing/feature'
import { LoaderSpinner } from '@qovery/shared/ui'
import { useSupportChat } from '@qovery/shared/util-hooks'

export interface CreationFlowPaywallProps {
  /** The gate's console action, e.g. `blueprint.create`. */
  action: string
  /** "Not now": back to where the flow was opened from. */
  onExit: () => void
  children: ReactNode
}

/**
 * A creation flow behind a paywall: locked → the full-page paywall instead of the flow; included →
 * the intro on first use when staff turned it on (Continue shows the flow, Not now exits).
 * Keyed by organization and action, so switching either starts from that gate's own state.
 */
export function CreationFlowPaywall(props: CreationFlowPaywallProps) {
  const { organizationId = '' } = useParams({ strict: false })
  return <Gate key={`${organizationId}:${props.action}`} organizationId={organizationId} {...props} />
}

function Gate({ organizationId, action, onExit, children }: CreationFlowPaywallProps & { organizationId: string }) {
  const { showChat } = useSupportChat()
  const client = usePricingClient()
  const paywall = useBillingPaywall(organizationId, { actions: [action] })
  // Held once read: showing the intro marks it seen, so the gate no longer offers it.
  const due = paywall.intro(action)
  const [intro, setIntro] = useState<GateIntro | null>()
  const [continued, setContinued] = useState(false)
  if (due && intro === undefined) setIntro(due)

  if (paywall.pending) return <LoaderSpinner />

  if (!paywall.locked(action)) {
    if (!intro || continued) return children
    return (
      <GatedPage
        organizationId={organizationId}
        client={client}
        intro={intro}
        overlay
        onContinue={() => setContinued(true)}
        onClose={onExit}
      />
    )
  }

  return (
    <GatedPage
      organizationId={organizationId}
      client={client}
      gate={paywall.gate(action)}
      overlay
      onContactSales={showChat}
      keepOpenAfterDone
      onDone={paywall.reload}
      onClose={onExit}
    />
  )
}

export default CreationFlowPaywall
