import { useFeatureFlagEnabled } from 'posthog-js/react'
import { type AnyService } from '@qovery/domains/services/data-access'
import { mayBeInUnreadStack, useStacks } from '../use-stacks/use-stacks'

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

  const mayBeStackPart = Boolean(stack) || Boolean(service && mayBeInUnreadStack(service, isError))

  return { stack, mayBeStackPart, isLoading }
}

export default useServiceStack
