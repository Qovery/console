import { useMutation, useQueryClient } from '@tanstack/react-query'
import { mutations } from '@qovery/domains/environments/data-access'
import { queries } from '@qovery/state/util-queries'

export function useMigrateEnvironmentRoutingMode({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient()

  return useMutation(mutations.migrateEnvironmentRoutingMode, {
    // A 500 may come after the migration is committed: refresh whatever the outcome.
    // Returned so `mutateAsync` settles once the environment list, and its `routing_capabilities`, are fresh.
    onSettled(_data, _error, { environmentId }) {
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: queries.environments.list({ projectId }).queryKey }),
        queryClient.invalidateQueries({
          queryKey: queries.environments.routingModeMigrationPlan({ environmentId }).queryKey,
        }),
        queryClient.invalidateQueries({ queryKey: queries.environments.listStatuses(projectId).queryKey }),
        queryClient.invalidateQueries({
          queryKey: queries.environments.deploymentHistory({ environmentId }).queryKey,
        }),
        // The history screens read V2, under one key per page size.
        queryClient.invalidateQueries({ queryKey: [...queries.environments.deploymentHistoryV2._def, environmentId] }),
        // The migration rewrites or removes the services' host variables.
        queryClient.invalidateQueries({ queryKey: queries.variables.list._def }),
      ])
    },
    meta: {
      notifyOnSuccess: { title: 'Environment migrated. It is redeploying.' },
    },
  })
}

export default useMigrateEnvironmentRoutingMode
