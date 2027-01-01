import { useMutation, useQueryClient } from '@tanstack/react-query'
import { mutations } from '@qovery/domains/clusters/data-access'
import { queries } from '@qovery/state/util-queries'

// No meta: the page writes its own toasts, and never shows the error or the saved body.
export function usePatchClusterAdvancedSettings() {
  const queryClient = useQueryClient()

  return useMutation(mutations.patchAdvancedSettings, {
    onSuccess(settings, { organizationId, clusterId }) {
      queryClient.setQueryData(queries.clusters.advancedSettings({ organizationId, clusterId }).queryKey, settings)
      queryClient.invalidateQueries({
        queryKey: queries.clusters.advancedSettingsContext({ organizationId, clusterId }).queryKey,
      })
      queryClient.invalidateQueries({ queryKey: queries.clusters.list({ organizationId }).queryKey })
    },
    // Only the status is read: the error can carry the request.
    onError(error, { organizationId, clusterId }) {
      if ((error as { response?: { status?: number } } | null)?.response?.status === 409) {
        queryClient.invalidateQueries({
          queryKey: queries.clusters.advancedSettings({ organizationId, clusterId }).queryKey,
        })
      }
    },
  })
}

export default usePatchClusterAdvancedSettings
