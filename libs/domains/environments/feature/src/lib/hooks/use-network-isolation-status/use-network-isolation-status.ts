import { useQuery } from '@tanstack/react-query'
import { queries } from '@qovery/state/util-queries'

export interface UseNetworkIsolationStatusProps {
  environmentId: string
}

export function useNetworkIsolationStatus({ environmentId }: UseNetworkIsolationStatusProps) {
  return useQuery({
    ...queries.environments.networkIsolationStatus({ environmentId }),
    enabled: Boolean(environmentId),
  })
}

export default useNetworkIsolationStatus
