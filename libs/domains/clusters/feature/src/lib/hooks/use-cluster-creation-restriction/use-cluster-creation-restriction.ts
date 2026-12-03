import { useQuery } from '@tanstack/react-query'
import { queries } from '@qovery/state/util-queries'

export interface UseClusterCreationRestrictionProps {
  organizationId: string
}

export function useClusterCreationRestriction({ organizationId }: UseClusterCreationRestrictionProps) {
  const { data: organization, isFetched: isFetchedOrganization } = useQuery(
    queries.organizations.details({ organizationId })
  )
  const restriction = organization?.billing_deployment_restriction

  return {
    isClusterCreationRestricted: isFetchedOrganization && restriction != null && restriction !== 'NO_CREDIT_CARD',
  }
}

export default useClusterCreationRestriction
