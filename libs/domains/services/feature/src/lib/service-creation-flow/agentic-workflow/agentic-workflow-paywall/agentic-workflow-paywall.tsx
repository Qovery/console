import { type ReactNode } from 'react'
import { CreationFlowPaywall } from '../../creation-flow-paywall/creation-flow-paywall'

export const AGENTIC_WORKFLOW_CREATE_ACTION = 'agentic_workflow.create'

export interface AgenticWorkflowPaywallProps {
  /** "Not now": back to the environment's Automations tab. */
  onExit: () => void
  children: ReactNode
}

/**
 * Opening the agent task creation flow (from a template, from scratch or a deep link) without
 * agent tasks in the plan shows the full-page paywall instead of the flow; with them, the intro on
 * first use when staff turned it on.
 */
export function AgenticWorkflowPaywall({ onExit, children }: AgenticWorkflowPaywallProps) {
  return (
    <CreationFlowPaywall action={AGENTIC_WORKFLOW_CREATE_ACTION} onExit={onExit}>
      {children}
    </CreationFlowPaywall>
  )
}

export default AgenticWorkflowPaywall
