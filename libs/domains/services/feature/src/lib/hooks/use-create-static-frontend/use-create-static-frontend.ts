import { useMutation, useQueryClient } from '@tanstack/react-query'
import { queries } from '@qovery/state/util-queries'
import { deployStaticFrontend } from '../../utils/deploy-static-frontend/deploy-static-frontend'

export function useCreateStaticFrontend() {
  const client = useQueryClient()
  return useMutation(deployStaticFrontend, {
    retry: false,
    meta: { notifyOnError: { title: 'Deployment issue' } },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: queries.variables.list._def })
    },
    onSuccess: (created, { environmentId }) => {
      void client.invalidateQueries({ queryKey: queries.services.blueprint({ blueprintId: created.id }).queryKey })
      void client.invalidateQueries({ queryKey: queries.services.list(environmentId).queryKey })
      void client.invalidateQueries({ queryKey: queries.services.stacks(environmentId).queryKey })
    },
  })
}

export default useCreateStaticFrontend
