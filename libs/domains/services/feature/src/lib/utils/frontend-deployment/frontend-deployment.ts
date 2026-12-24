import { type BlueprintCreationResponse, type BlueprintDetailsResponse } from 'qovery-typescript-axios'
import { match } from 'ts-pattern'

// The creation screen and service list are separate routes. Only pass IDs between them.
type PendingDeployment = Pick<BlueprintCreationResponse, 'id' | 'deployment_id'>
export const pendingFrontends = new Map<string, PendingDeployment>()

export function frontendUrlKey(stack?: BlueprintDetailsResponse) {
  const cdn = stack?.members?.find((member) => member.stage === 'cdn')?.service_id
  return cdn && 'QOVERY_OUTPUT_TERRAFORM_Z' + cdn.slice(0, 8).toUpperCase() + '_URL'
}

export function cloudFrontUrl(value?: string | null) {
  return value && /^https:\/\/[a-z0-9-]+\.cloudfront\.net\/?$/i.test(value) ? value : undefined
}

export function deploymentState(stack: BlueprintDetailsResponse | undefined, id: string) {
  const deployment = stack?.latest_deployment
  if (!deployment) return 'pending'
  if (deployment.id !== id || deployment.phase === 'DELETING') return 'replaced'
  return match(deployment.status)
    .with('RUNNING', () => 'published' as const)
    .with('FAILED', 'CANCELED', 'INTERNAL_ERROR', () => 'stopped' as const)
    .otherwise(() => 'pending' as const)
}
