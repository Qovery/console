import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type Member, type OrganizationAvailableRole } from 'qovery-typescript-axios'
import { mutations } from '@qovery/domains/organizations/data-access'
import { queries } from '@qovery/state/util-queries'

export function useEditMemberRole() {
  const queryClient = useQueryClient()

  return useMutation(mutations.editMemberRole, {
    async onSuccess(_, { organizationId, userId, roleIds }) {
      const queryKey = queries.organizations.members({ organizationId }).queryKey
      // Auth0's search index can still return the previous roles immediately after a successful update.
      await queryClient.cancelQueries({ queryKey })
      const availableRoles = queryClient.getQueryData<OrganizationAvailableRole[]>(
        queries.organizations.availableRoles({ organizationId }).queryKey
      )
      queryClient.setQueryData<Member[]>(queryKey, (members) =>
        members?.map((member) => {
          if (member.id !== userId) return member
          const roleNames = new Map<string, string>()
          if (member.role_id) roleNames.set(member.role_id, member.role_name || member.role || member.role_id)
          for (const role of [...(availableRoles ?? []), ...(member.roles ?? [])]) roleNames.set(role.id, role.name)
          const roles = roleIds.map((id) => ({ id, name: roleNames.get(id) ?? id }))
          return { ...member, roles, role_id: roles[0]?.id, role_name: roles[0]?.name }
        })
      )
    },
    meta: {
      notifyOnSuccess: {
        title: 'Member roles updated',
        description: 'The member can sign in again to apply the change immediately, or wait a few minutes.',
      },
      notifyOnError: true,
    },
  })
}

export default useEditMemberRole
