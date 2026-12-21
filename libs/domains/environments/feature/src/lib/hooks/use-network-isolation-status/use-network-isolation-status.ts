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
  const [deploymentEnds, setDeploymentEnds] = useState(0)
  const [settledDeploymentEnds, setSettledDeploymentEnds] = useState(0)
  if (wasDeploymentRunning !== isDeploymentRunning) {
    setWasDeploymentRunning(isDeploymentRunning)
    if (wasDeploymentRunning) {
      setDeploymentEnds((ends) => ends + 1)
    }
  }

  useEffect(() => {
    if (deploymentEnds > 0) {
      // Without cached data, refetch() joins a read in flight, which may predate the deployment's end.
      queryClient
        .cancelQueries({ queryKey: queries.environments.networkIsolationStatus({ environmentId }).queryKey })
        .then(() => refetch())
        .finally(() => setSettledDeploymentEnds((settled) => Math.max(settled, deploymentEnds)))
    }
  }, [deploymentEnds, environmentId, queryClient, refetch])

  const isRefreshingAfterDeployment = settledDeploymentEnds < deploymentEnds

  return { data, isLoading, isError, refetch, isDeploymentRunning, isRefreshingAfterDeployment }
}

export default useNetworkIsolationStatus
