import { useMutation, useQueryClient } from '@tanstack/react-query'
import { mutations } from '@qovery/domains/services/data-access'
import { invalidateStackAndServiceLists } from '../use-stacks/use-stacks'

export function useDeployStack({ environmentId }: { environmentId: string }) {
  const queryClient = useQueryClient()

  return useMutation(mutations.deployBlueprint, {
    onSuccess: () => invalidateStackAndServiceLists(queryClient, environmentId),
    meta: {
      notifyOnSuccess: {
        title: 'Your services are queuing',
      },
      notifyOnError: true,
    },
  })
}

export default useDeployStack
