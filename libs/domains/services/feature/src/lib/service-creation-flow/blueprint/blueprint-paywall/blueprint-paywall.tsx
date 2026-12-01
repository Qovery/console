import { type ReactNode } from 'react'
import { CreationFlowPaywall } from '../../creation-flow-paywall/creation-flow-paywall'

export interface BlueprintPaywallProps {
  /** "Not now": back to the service catalog. */
  onExit: () => void
  children: ReactNode
}

/**
 * Opening a blueprint without blueprints in the plan (from the catalog or a deep link) shows the
 * full-page paywall instead of the creation flow. Other service types are never gated here.
 * With blueprints in the plan, the first opening shows the intro when staff turned it on.
 */
export function BlueprintPaywall({ onExit, children }: BlueprintPaywallProps) {
  return (
    <CreationFlowPaywall action="blueprint.create" onExit={onExit}>
      {children}
    </CreationFlowPaywall>
  )
}

export default BlueprintPaywall
