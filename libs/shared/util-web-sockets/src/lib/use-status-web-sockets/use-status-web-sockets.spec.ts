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

  const stacksKey = queries.services.stacks('env').queryKey

  function sendStatusMessage(queryClient: QueryClient) {
    renderHook(() =>
      useDeploymentStatusWebSocket({
        organizationId: 'org',
        clusterId: 'cluster',
        projectId: 'project',
        environmentId: 'env',
      })
    )
    mockSubscriptions[0].onMessage(queryClient, { environment: { id: 'env' }, stages: [] })
  }

  function failedStacksRead(status: number) {
    const queryClient = new QueryClient()
    const query = queryClient.getQueryCache().build(queryClient, { queryKey: stacksKey })
    query.setState({ ...query.state, status: 'error', error: { code: String(status), response: { status } } })
    return queryClient
  }

  it("marks the environment's stacks for a new read on each status message", () => {
    const queryClient = new QueryClient()
    queryClient.setQueryData(stacksKey, [])
    const invalidateQueries = jest.spyOn(queryClient, 'invalidateQueries')

    sendStatusMessage(queryClient)

    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: stacksKey }, { cancelRefetch: false })
    expect(queryClient.getQueryState(stacksKey)?.isInvalidated).toBe(true)
  })

  it('leaves the stacks alone when the API has no stack route', () => {
    const queryClient = failedStacksRead(404)

    sendStatusMessage(queryClient)

    expect(queryClient.getQueryState(stacksKey)?.isInvalidated).toBe(false)
  })

  it('reads the stacks again after any other error', () => {
    const queryClient = failedStacksRead(500)

    sendStatusMessage(queryClient)

    expect(queryClient.getQueryState(stacksKey)?.isInvalidated).toBe(true)
  })
})
