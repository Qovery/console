import { useQuery } from '@tanstack/react-query'
import { type StateEnum } from 'qovery-typescript-axios'
import { useEffect, useRef } from 'react'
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

  const query = useQuery({
    ...queries.environments.networkIsolationStatus({ environmentId }),
    enabled: Boolean(environmentId),
  })

  // The deployment status comes from the WebSocket: a deploy or restart that ends may have changed what is applied.
  const { refetch } = query
  const wasDeploymentRunning = useRef(isDeploymentRunning)
  useEffect(() => {
    if (wasDeploymentRunning.current && !isDeploymentRunning) {
      refetch()
    }
    wasDeploymentRunning.current = isDeploymentRunning
  }, [isDeploymentRunning, refetch])

  // eslint-disable-next-line @tanstack/query/no-rest-destructuring -- the caller gets the whole query
  return { ...query, isDeploymentRunning }
}

export default useNetworkIsolationStatus
