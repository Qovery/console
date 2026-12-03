import { useMutation, useQueryClient } from '@tanstack/react-query'
import { mutations } from '@qovery/domains/organizations/data-access'
import { queries } from '@qovery/state/util-queries'

export function useEditMemberRole() {
  const queryClient = useQueryClient()

  return useMutation(mutations.editMemberRole, {
    onSuccess(_, { organizationId }) {
      return queryClient.invalidateQueries({
        queryKey: queries.organizations.members({ organizationId }).queryKey,
      })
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
