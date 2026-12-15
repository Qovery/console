import { useMutation, useQueryClient } from '@tanstack/react-query'
import { mutations } from '@qovery/domains/services/data-access'
import { useDeployService } from '@qovery/domains/services/feature'
import { queries } from '@qovery/state/util-queries'

export function useCreateCustomDomain({
  organizationId,
  projectId,
  environmentId,
}: {
  organizationId: string
  projectId: string
  environmentId: string
}) {
  const queryClient = useQueryClient()
  const { mutate: deployService } = useDeployService({ organizationId, projectId, environmentId })

  return useMutation(mutations.createCustomDomain, {
    onSuccess(_, { serviceType, serviceId }) {
      queryClient.invalidateQueries({ queryKey: queries.customDomains.organizationList._def })
      // A changed domain must not keep the DNS status of its previous state on the organization Domains tab.
      queryClient.invalidateQueries({ queryKey: queries.customDomains.organizationCheck._def })
      queryClient.invalidateQueries({
        queryKey: queries.services.customDomains({ serviceId, serviceType }).queryKey,
      })
      queryClient.invalidateQueries({
        queryKey: queries.services.listLinks({ serviceId, serviceType }).queryKey,
      })
    },
    meta: {
      notifyOnSuccess(_: unknown, variables: unknown) {
        const { serviceId, serviceType } = variables as Parameters<typeof mutations.createCustomDomain>[0]
        return {
          title: 'Your domain has been created',
          description: 'Service must be redeployed to apply the settings update',
          callback() {
            deployService({ serviceId, serviceType })
          },
          labelAction: 'Update',
        }
      },
      notifyOnError: true,
    },
  })
}

export default useCreateCustomDomain
