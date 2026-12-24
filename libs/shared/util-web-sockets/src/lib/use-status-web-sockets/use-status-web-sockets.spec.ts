import { QueryClient } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { queries } from '@qovery/state/util-queries'
import { useDeploymentStatusWebSocket } from './use-status-web-sockets'

const mockSubscriptions: { onMessage: (queryClient: QueryClient, message: unknown) => void }[] = []
jest.mock('@qovery/state/util-queries', () => ({
  ...jest.requireActual('@qovery/state/util-queries'),
  useReactQueryWsSubscription: (options: (typeof mockSubscriptions)[number]) => mockSubscriptions.push(options),
}))

describe('useDeploymentStatusWebSocket', () => {
  beforeEach(() => {
    mockSubscriptions.length = 0
  })

  it("marks the environment's stacks for a new read on each status message", () => {
    renderHook(() =>
      useDeploymentStatusWebSocket({
        organizationId: 'org',
        clusterId: 'cluster',
        projectId: 'project',
        environmentId: 'env',
      })
    )
    const queryClient = new QueryClient()
    const stacksKey = queries.services.stacks('env').queryKey
    queryClient.setQueryData(stacksKey, [])
    const invalidateQueries = jest.spyOn(queryClient, 'invalidateQueries')

    mockSubscriptions[0].onMessage(queryClient, { environment: { id: 'env' }, stages: [] })

    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: stacksKey }, { cancelRefetch: false })
    expect(queryClient.getQueryState(stacksKey)?.isInvalidated).toBe(true)
  })
})
