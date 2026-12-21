import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type StateEnum } from 'qovery-typescript-axios'
import { useEffect, useState } from 'react'
import { isCancelBuildAvailable } from '@qovery/shared/util-js'
import { queries } from '@qovery/state/util-queries'
import { useDeploymentStatus } from '../use-deployment-status/use-deployment-status'

export interface UseNetworkIsolationStatusProps {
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

export function useNetworkIsolationStatus({ environmentId }: UseNetworkIsolationStatusProps) {
  const { data: deploymentStatus } = useDeploymentStatus({ environmentId })
  const isDeploymentRunning = isEnvironmentDeploymentRunning(deploymentStatus?.state)

  const queryClient = useQueryClient()
  const { data, isLoading, isError, refetch } = useQuery({
    ...queries.environments.networkIsolationStatus({ environmentId }),
    enabled: Boolean(environmentId),
  })

  // The deployment status comes from the WebSocket: a deploy or restart that ends may have changed what is applied,
  // so the cached status is held back from the render where a deployment ends until the read after the latest end
  // settles. Counting the ends keeps a second end, while the first read is pending, from being lost.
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
    // Without cached data, refetch() joins a read in flight, which may predate the deployment's end.
    queryClient
      .cancelQueries({ queryKey: queries.environments.networkIsolationStatus({ environmentId }).queryKey })
      .then(() => (isCurrent ? refetch() : undefined))
      .finally(() => {
        if (isCurrent) {
          setDeploymentEnds((ends) => settleDeploymentEnd(ends, environmentId, ended))
        }
      })
    return () => {
      isCurrent = false
    }
  }, [ended, environmentId, queryClient, refetch])

  const isRefreshingAfterDeployment = settled < ended

  return { data, isLoading, isError, refetch, isDeploymentRunning, isRefreshingAfterDeployment }
}

export default useNetworkIsolationStatus
