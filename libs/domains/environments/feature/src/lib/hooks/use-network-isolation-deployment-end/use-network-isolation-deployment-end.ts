import { useQueryClient } from '@tanstack/react-query'
import { type StateEnum } from 'qovery-typescript-axios'
import { useEffect, useState } from 'react'
import { isCancelBuildAvailable } from '@qovery/shared/util-js'
import { queries } from '@qovery/state/util-queries'
import { useDeploymentStatus } from '../use-deployment-status/use-deployment-status'

export interface UseNetworkIsolationDeploymentEndProps {
  environmentId: string
}

const isEnvironmentDeploymentRunning = (state?: StateEnum) =>
  state !== undefined && (isCancelBuildAvailable(state) || state === 'QUEUED' || state === 'CANCELING')

export interface DeploymentEnds {
  environmentId: string
  ended: number
  settled: number
}

// A read can settle after a switch, before its effect's cleanup: it counts only for its own environment.
export const settleDeploymentEnd = (ends: DeploymentEnds, environmentId: string, ended: number): DeploymentEnds =>
  ends.environmentId === environmentId ? { ...ends, settled: Math.max(ends.settled, ended) } : ends

const networkIsolationQueryKeys = (environmentId: string) => [
  queries.environments.networkIsolationStatus({ environmentId }).queryKey,
  queries.environments.allowedTrafficSources({ environmentId }).queryKey,
]

/**
 * Reads the network isolation status and the allowed traffic sources again when a deploy or restart ends, since it
 * may have changed what is applied. Call it once per page: `isRefreshingAfterDeployment` stays true until the reads
 * after the latest end settle, so the cached status can be held back meanwhile.
 */
export function useNetworkIsolationDeploymentEnd({ environmentId }: UseNetworkIsolationDeploymentEndProps) {
  const { data: deploymentStatus } = useDeploymentStatus({ environmentId })
  const isDeploymentRunning = isEnvironmentDeploymentRunning(deploymentStatus?.state)
  const queryClient = useQueryClient()

  // The deployment status comes from the WebSocket. Counting the ends keeps a second end, while the first read is
  // pending, from being lost.
  const [wasDeploymentRunning, setWasDeploymentRunning] = useState(isDeploymentRunning)
  const [deploymentEnds, setDeploymentEnds] = useState<DeploymentEnds>({ environmentId, ended: 0, settled: 0 })
  if (deploymentEnds.environmentId !== environmentId) {
    setDeploymentEnds({ environmentId, ended: 0, settled: 0 })
    setWasDeploymentRunning(isDeploymentRunning)
  } else if (wasDeploymentRunning !== isDeploymentRunning) {
    setWasDeploymentRunning(isDeploymentRunning)
    if (wasDeploymentRunning) {
      setDeploymentEnds((ends) => ({ ...ends, ended: ends.ended + 1 }))
    }
  }

  const { ended, settled } = deploymentEnds
  useEffect(() => {
    if (ended === 0) {
      return
    }
    // A later end or an environment switch supersedes this read: it must neither read again nor settle.
    let isCurrent = true
    const queryKeys = networkIsolationQueryKeys(environmentId)
    // Without cached data, a refetch joins a read in flight, which may predate the deployment's end.
    Promise.all(queryKeys.map((queryKey) => queryClient.cancelQueries({ queryKey })))
      .then(() =>
        isCurrent
          ? Promise.all(queryKeys.map((queryKey) => queryClient.refetchQueries({ queryKey, exact: true })))
          : undefined
      )
      .finally(() => {
        if (isCurrent) {
          setDeploymentEnds((ends) => settleDeploymentEnd(ends, environmentId, ended))
        }
      })
    return () => {
      isCurrent = false
    }
  }, [ended, environmentId, queryClient])

  const isRefreshingAfterDeployment = settled < ended

  return { isDeploymentRunning, isRefreshingAfterDeployment }
}

export default useNetworkIsolationDeploymentEnd
