import { useQuery } from '@tanstack/react-query'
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

  const { data, isLoading, isError, refetch } = useQuery({
    ...queries.environments.networkIsolationStatus({ environmentId }),
    enabled: Boolean(environmentId),
  })

  // The deployment status comes from the WebSocket: a deploy or restart that ends may have changed what is applied,
  // so the cached status is held back from the render where the deployment ends until it is read again.
  const [wasDeploymentRunning, setWasDeploymentRunning] = useState(isDeploymentRunning)
  const [isRefreshingAfterDeployment, setIsRefreshingAfterDeployment] = useState(false)
  if (wasDeploymentRunning !== isDeploymentRunning) {
    setWasDeploymentRunning(isDeploymentRunning)
    if (wasDeploymentRunning) {
      setIsRefreshingAfterDeployment(true)
    }
  }

  useEffect(() => {
    if (isRefreshingAfterDeployment) {
      refetch().finally(() => setIsRefreshingAfterDeployment(false))
    }
  }, [isRefreshingAfterDeployment, refetch])

  return { data, isLoading, isError, refetch, isDeploymentRunning, isRefreshingAfterDeployment }
}

export default useNetworkIsolationStatus
