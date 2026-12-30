import { useMutation, useQueryClient } from '@tanstack/react-query'
import { mutations } from '@qovery/domains/services/data-access'
import { queries } from '@qovery/state/util-queries'

export function useDeleteStack({ environmentId }: { environmentId: string }) {
  const queryClient = useQueryClient()

  return useMutation(mutations.deleteBlueprint, {
    onSuccess() {
      queryClient.invalidateQueries({ queryKey: queries.services.list(environmentId).queryKey })
      return queryClient.invalidateQueries({ queryKey: queries.services.stacks(environmentId).queryKey })
    },
    meta: {
      notifyOnSuccess: {
        title: 'Your services are being deleted',
      },
      notifyOnError: true,
    },
  })
}

export default useDeleteStack
