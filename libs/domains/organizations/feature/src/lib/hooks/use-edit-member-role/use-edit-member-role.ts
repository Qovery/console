import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type Member } from 'qovery-typescript-axios'
import { mutations } from '@qovery/domains/organizations/data-access'
import { queries } from '@qovery/state/util-queries'

export function useEditMemberRole(roleLabels: ReadonlyMap<string, string>) {
  const queryClient = useQueryClient()

  return useMutation(mutations.editMemberRole, {
    async onSuccess(_, { organizationId, userId, roleIds }) {
      const queryKey = queries.organizations.members({ organizationId }).queryKey
      // Auth0's search index can still return the previous roles immediately after a successful update.
      await queryClient.cancelQueries({ queryKey })
      const roles = roleIds.map((id) => ({ id, name: roleLabels.get(id) ?? id }))
      queryClient.setQueryData<Member[]>(queryKey, (members) =>
        members?.map((member) =>
          member.id === userId ? { ...member, roles, role_id: roles[0]?.id, role_name: roles[0]?.name } : member
        )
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
