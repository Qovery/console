import { useMutation, useQueryClient } from '@tanstack/react-query'
import { mutations } from '@qovery/domains/clusters/data-access'
import { queries } from '@qovery/state/util-queries'

export function useDeployCluster({ silently = false } = {}) {
  const queryClient = useQueryClient()

  return useMutation(mutations.deployCluster, {
    onSuccess(_, { organizationId, clusterId }) {
      queryClient.invalidateQueries({
        queryKey: queries.clusters.listStatuses({ organizationId }).queryKey,
      })
      queryClient.invalidateQueries({
        queryKey: queries.clusters.status({ organizationId, clusterId }).queryKey,
      })
    },
    meta: {
      notifyOnSuccess: silently
        ? false
        : {
            title: 'Your cluster is being deployed',
          },
      notifyOnError: !silently,
    },
  })
}

export default useDeployCluster
