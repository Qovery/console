import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type BlueprintCreationResponse } from 'qovery-typescript-axios'
import { queries } from '@qovery/state/util-queries'
import { cloudFrontUrl, deploymentState, frontendUrlKey } from '../../utils/frontend-deployment/frontend-deployment'

export function useStaticFrontendCreationStatus(
  created: Pick<BlueprintCreationResponse, 'id' | 'deployment_id' | 'environment_id'>
) {
  const client = useQueryClient()
  const { id: blueprintId, deployment_id: deploymentId, environment_id: environmentId } = created
  const stack = useQuery({
    ...queries.services.blueprint({ blueprintId, deploymentId }),
    staleTime: 0,
    retry: 1,
    refetchInterval: (data) => (deploymentState(data, deploymentId) === 'pending' ? 5000 : false),
    refetchOnWindowFocus: (query) => deploymentState(query.state.data, deploymentId) === 'pending',
    onSuccess(data) {
      if (deploymentState(data, deploymentId) !== 'pending') {
        void client.invalidateQueries({ queryKey: queries.services.list(environmentId).queryKey })
        void client.invalidateQueries({ queryKey: queries.services.stacks(environmentId).queryKey })
      }
    },
  })
  const state = deploymentState(stack.data, deploymentId)
  const urlKey = frontendUrlKey(stack.data)
  const output = useQuery({
    ...queries.variables.list({ parentId: environmentId, scope: 'ENVIRONMENT', isSecret: false }),
    enabled: state === 'published' && Boolean(urlKey),
    staleTime: 0,
    select: (variables) => cloudFrontUrl(variables?.find((v) => v.key === urlKey)?.value),
  })
  return { state, stack, output, urlKey }
}
