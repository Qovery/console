import { useMutation, useQueryClient } from '@tanstack/react-query'
import { mutations } from '@qovery/domains/environments/data-access'
import { queries } from '@qovery/state/util-queries'

// No `notifyOnError`: the form shows each refusal beside the list, in its own words.
export function useEditAllowedTrafficSources() {
  const queryClient = useQueryClient()

  return useMutation(mutations.editAllowedTrafficSources, {
    async onSuccess(saved, { environmentId }) {
      const { queryKey } = queries.environments.allowedTrafficSources({ environmentId })
      // A read started before the PUT would otherwise answer after it and put the old list back.
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, saved)
      queryClient.invalidateQueries({
        queryKey: queries.environments.networkIsolationStatus({ environmentId }).queryKey,
      })
    },
  })
}

export default useEditAllowedTrafficSources
