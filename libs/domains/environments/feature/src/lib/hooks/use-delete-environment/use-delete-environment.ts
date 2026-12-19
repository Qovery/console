import { useMutation, useQueryClient } from '@tanstack/react-query'
import { mutations } from '@qovery/domains/environments/data-access'
import { queries } from '@qovery/state/util-queries'

export function useDeleteEnvironment({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient()

  return useMutation(mutations.deleteEnvironment, {
    onSuccess() {
      queryClient.invalidateQueries({
        queryKey: queries.environments.listStatuses(projectId).queryKey,
      })
      queryClient.invalidateQueries({
        queryKey: queries.environments.list({ projectId }).queryKey,
      })
      // The organization isn't known here: refresh every organization's list.
      queryClient.invalidateQueries({ queryKey: queries.environments.listByOrganization._def })
      queryClient.invalidateQueries({
        queryKey: queries.projects.environmentsOverview({ projectId }).queryKey,
      })
    },
    meta: {
      notifyOnSuccess: {
        title: 'Your environment is being deleted',
      },
      notifyOnError: true,
    },
  })
}

export default useDeleteEnvironment
