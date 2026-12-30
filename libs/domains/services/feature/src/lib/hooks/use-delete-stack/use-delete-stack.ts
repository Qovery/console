import { useMutation, useQueryClient } from '@tanstack/react-query'
import { mutations } from '@qovery/domains/services/data-access'
import { invalidateStackAndServiceLists } from '../use-stacks/use-stacks'

export function useDeleteStack({ environmentId }: { environmentId: string }) {
  const queryClient = useQueryClient()

  return useMutation(mutations.deleteBlueprint, {
    onSuccess: () => invalidateStackAndServiceLists(queryClient, environmentId),
    meta: {
      notifyOnSuccess: {
        title: 'Your services are being deleted',
      },
      notifyOnError: true,
    },
  })
}

export default useDeleteStack
