import { type QueryClient } from '@tanstack/react-query'
import { type BlueprintDeploymentAckResponse } from 'qovery-typescript-axios'
import { queries } from '@qovery/state/util-queries'

const POLL_INTERVAL_MS = 2_000
const MAX_WAIT_MS = 30_000

/**
 * During a bulk deploy, two queued stacks in the same environment can share the
 * first request's ID. Submit the next stack only once this deployment has its
 * own environment execution or has already finished. A queue ID alone is not enough.
 * Return false on a read failure or timeout so the remaining stacks stay selected for retry.
 */
export async function waitForStackExecution(
  client: QueryClient,
  environmentId: string,
  stackId: string,
  ack: BlueprintDeploymentAckResponse
) {
  if (ack.execution_id.startsWith(`${environmentId}-`)) return true

  const deadline = Date.now() + MAX_WAIT_MS
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS))
    const stacks = await client
      .fetchQuery({ ...queries.services.stacks(environmentId), staleTime: 0, retry: false })
      .catch(() => undefined)
    if (!stacks) return false
    const deployment = stacks.find(({ id }) => id === stackId)?.latest_deployment
    if (deployment?.id !== ack.deployment_id) continue
    if (deployment.status !== 'DEPLOYING' || deployment.execution_id.startsWith(`${environmentId}-`)) return true
  }
  return false
}
