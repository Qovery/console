import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type BlueprintCreationResponse, type BlueprintDetailsResponse } from 'qovery-typescript-axios'
import { useRef } from 'react'
import { toast } from '@qovery/shared/ui'
import { queries } from '@qovery/state/util-queries'
import {
  cloudFrontUrl,
  deploymentState,
  frontendUrlKey,
  pendingFrontends,
} from '../../utils/frontend-deployment/frontend-deployment'

function notifyPublished(name: string, url?: string) {
  if (!url) return toast('success', 'Frontend deployed', name)
  toast('success', 'Frontend deployed', name, () => window.open(url, '_blank', 'noopener,noreferrer'), 'Open site')
}

function notifyStopped(deployment: BlueprintDetailsResponse['latest_deployment']) {
  if (!deployment) return
  toast(
    'error',
    'Frontend deployment stopped',
    [deployment.failed_member, deployment.error_message || deployment.status].filter(Boolean).join(' · ')
  )
}

// With no explicit deployment, the service list follows a deployment left in progress.
export function useStaticFrontendCreationStatus(environmentId: string, created?: BlueprintCreationResponse) {
  const client = useQueryClient()
  const pending = created ?? pendingFrontends.get(environmentId)
  const id = pending?.deployment_id
  const memberCount = useRef(0)
  const refreshServices = () => client.invalidateQueries({ queryKey: queries.services.list(environmentId).queryKey })
  function finish() {
    if (!id || pendingFrontends.get(environmentId)?.deployment_id !== id) return false
    pendingFrontends.delete(environmentId)
    void refreshServices()
    return !created
  }

  const stack = useQuery({
    ...queries.services.blueprint({ blueprintId: pending?.id ?? '', deploymentId: id }),
    enabled: Boolean(id),
    staleTime: 0,
    retry: created ? 1 : false,
    refetchInterval: (data) => (id && deploymentState(data, id) === 'pending' ? 5000 : false),
    refetchOnWindowFocus: (query) => Boolean(id && deploymentState(query.state.data, id) === 'pending'),
    onError() {
      if (!created && finish())
        toast('warning', 'Frontend deployment status unavailable', 'The deployment may still be running.')
    },
    onSuccess(data) {
      if (!id) return
      const state = deploymentState(data, id)
      if (state === 'pending') {
        const count =
          data.members?.filter((member) => member.service_type === 'TERRAFORM' && member.service_id).length ?? 0
        if (!created && count > memberCount.current) void refreshServices()
        memberCount.current = count
        return
      }
      if (!created && state === 'published' && frontendUrlKey(data)) return
      if (!finish()) return
      if (state === 'published') notifyPublished(data.name)
      if (state === 'stopped') notifyStopped(data.latest_deployment)
    },
  })
  const state = id ? deploymentState(stack.data, id) : 'pending'
  const urlKey = frontendUrlKey(stack.data)
  const output = useQuery({
    ...queries.variables.list({ parentId: environmentId, scope: 'ENVIRONMENT', isSecret: false }),
    enabled: state === 'published' && Boolean(urlKey),
    staleTime: 0,
    select: (variables) => cloudFrontUrl(variables?.find((v) => v.key === urlKey)?.value),
    onSettled(url) {
      if (!created && state === 'published' && stack.data && finish()) notifyPublished(stack.data.name, url)
    },
  })
  return { state, stack, output, urlKey }
}
