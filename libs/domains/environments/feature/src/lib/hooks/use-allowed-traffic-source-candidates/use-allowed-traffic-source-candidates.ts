import { useQuery } from '@tanstack/react-query'
import { queries } from '@qovery/state/util-queries'

export interface UseAllowedTrafficSourceCandidatesProps {
  environmentId: string
  enabled?: boolean
}

export function useAllowedTrafficSourceCandidates({
  environmentId,
  enabled = true,
}: UseAllowedTrafficSourceCandidatesProps) {
  return useQuery({
    ...queries.environments.allowedTrafficSourceCandidates({ environmentId }),
    enabled: Boolean(environmentId) && enabled,
  })
}

export default useAllowedTrafficSourceCandidates
