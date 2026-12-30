import { type QueryClient, useQuery } from '@tanstack/react-query'
import { type BlueprintStackListItem } from 'qovery-typescript-axios'
import { type AnyService, isBlueprintService } from '@qovery/domains/services/data-access'
import { queries } from '@qovery/state/util-queries'

export interface UseStacksProps {
  environmentId: string
  enabled?: boolean
  suspense?: boolean
}

const DEPLOYING_STACKS_REFETCH_INTERVAL = 5_000
const NO_STACKS: BlueprintStackListItem[] = []

export function invalidateStackAndServiceLists(queryClient: QueryClient, environmentId: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queries.services.list(environmentId).queryKey }),
    queryClient.invalidateQueries({ queryKey: queries.services.stacks(environmentId).queryKey }),
  ])
}

// A stack's status isn't pushed over the websocket, so it is read again while one deploys
export function getStacksRefetchInterval(stacks?: BlueprintStackListItem[]) {
  return stacks?.some(({ latest_deployment }) => latest_deployment?.status === 'DEPLOYING')
    ? DEPLOYING_STACKS_REFETCH_INTERVAL
    : false
}

// While the stacks can't be read, any blueprint service may be one of their parts
export function mayBeInUnreadStack(service: AnyService, isStackListFailed: boolean) {
  return isStackListFailed && isBlueprintService(service)
}

function isStackListMissing(error: unknown) {
  const { code, response } = (error ?? {}) as { code?: string; response?: { status?: number } }
  return code === '404' || response?.status === 404
}

export function useStacks({ environmentId, enabled = true, suspense = false }: UseStacksProps) {
  const isEnabled = enabled && Boolean(environmentId)
  // An API older than stacks answers 404: any error leaves the service list ungrouped, without a toast
  const {
    data = NO_STACKS,
    error,
    isInitialLoading,
    isLoadingError,
  } = useQuery({
    ...queries.services.stacks(environmentId),
    enabled: isEnabled,
    suspense,
    useErrorBoundary: false,
    retry: false,
    retryOnMount: false,
    refetchInterval: getStacksRefetchInterval,
  })

  return {
    data: isEnabled ? data : NO_STACKS,
    isLoading: isEnabled && isInitialLoading,
    // Unlike a 404, a failure before the first stacks leaves unknown which services belong to one
    isError: isEnabled && isLoadingError && !isStackListMissing(error),
  }
}

export default useStacks
