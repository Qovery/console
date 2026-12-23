import { useFeatureFlagEnabled } from 'posthog-js/react'
import { type AnyService, isBlueprintService } from '@qovery/domains/services/data-access'
import { useStacks } from '../use-stacks/use-stacks'

export interface UseServiceStackProps {
  environmentId: string
  service?: AnyService
  suspense?: boolean
}

export function useServiceStack({ environmentId, service, suspense = false }: UseServiceStackProps) {
  const isStackListEnabled = Boolean(useFeatureFlagEnabled('static-frontend'))
  const canBeStackPart = service?.serviceType === 'TERRAFORM' || service?.serviceType === 'HELM'
  const {
    data: stacks,
    isLoading,
    isError,
  } = useStacks({
    environmentId,
    enabled: isStackListEnabled && canBeStackPart,
    suspense,
  })

  const stack = service
    ? stacks.find(({ members }) => members.some(({ service_id }) => service_id === service.id))
    : undefined

  // While the stacks can't be read, any blueprint service may be one of their parts
  const mayBeStackPart = Boolean(stack) || Boolean(isError && service && isBlueprintService(service))

  return { stack, mayBeStackPart, isLoading }
}

export default useServiceStack
