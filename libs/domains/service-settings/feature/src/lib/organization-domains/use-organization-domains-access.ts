import { useUserRole } from '@qovery/shared/iam/feature'

export function useOrganizationDomainsAccess(organizationId: string) {
  const { roles, isQoveryAdminUser, loading } = useUserRole()
  const isAdmin =
    isQoveryAdminUser ||
    roles.some(
      (role) => role === `organization:${organizationId}:admin` || role === `organization:${organizationId}:owner`
    )

  return { isAdmin, loading }
}
