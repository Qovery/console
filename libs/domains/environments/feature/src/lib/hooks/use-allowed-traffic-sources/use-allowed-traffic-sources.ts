import { useQuery } from '@tanstack/react-query'
import { queries } from '@qovery/state/util-queries'

export interface UseAllowedTrafficSourcesProps {
  environmentId: string
}

export function useAllowedTrafficSources({ environmentId }: UseAllowedTrafficSourcesProps) {
  return useQuery({
    ...queries.environments.allowedTrafficSources({ environmentId }),
    enabled: Boolean(environmentId),
  })
}

export default useAllowedTrafficSources
