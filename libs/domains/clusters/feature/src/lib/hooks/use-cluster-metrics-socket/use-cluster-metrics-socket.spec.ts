import { QueryClient } from '@tanstack/react-query'
import { type ClusterMetricsDto } from 'qovery-ws-typescript-axios'
import { act, renderHook } from '@qovery/shared/util-tests'
import { queries, useReactQueryWsSubscription } from '@qovery/state/util-queries'
import { useClusterSocketState } from '../use-cluster-socket-state/use-cluster-socket-state'
import { useClusterMetricsSocket } from './use-cluster-metrics-socket'

jest.mock('@qovery/shared/util-node-env', () => ({
  QOVERY_WS: 'wss://ws.qovery.com',
}))

jest.mock('@qovery/state/util-queries', () => ({
  ...jest.requireActual('@qovery/state/util-queries'),
  useReactQueryWsSubscription: jest.fn(),
}))

const useReactQueryWsSubscriptionMock = jest.mocked(useReactQueryWsSubscription)

const metricsFrame = {
  nodes: [{ name: 'node-1', instance_type: 't3.large', conditions: [{ type: 'Ready', status: 'True' }] }],
} as unknown as ClusterMetricsDto

describe('useClusterMetricsSocket', () => {
  let clusterId: string
  let clusterIndex = 0

  function useSocketWithState() {
    useClusterMetricsSocket({ organizationId: 'org-1', clusterId })
    return useClusterSocketState({ organizationId: 'org-1', clusterId, socket: 'metrics' })
  }

  function socketOptions() {
    const options = useReactQueryWsSubscriptionMock.mock.lastCall?.[0]
    if (!options) throw new Error('The metrics socket was not opened')
    return options
  }

  function metricsOf(queryClient: QueryClient) {
    return queryClient.getQueryData(queries.clusters.metrics({ organizationId: 'org-1', clusterId }).queryKey)
  }

  beforeEach(() => {
    jest.clearAllMocks()
    // The socket state lives for the session: each test reads its own cluster
    clusterId = `cluster-${++clusterIndex}`
  })

  it('opens the cluster metrics socket by default', () => {
    renderHook(() => useClusterMetricsSocket({ organizationId: 'org-1', clusterId: 'cluster-1' }))

    expect(useReactQueryWsSubscriptionMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        url: 'wss://ws.qovery.com/cluster/metrics',
        urlSearchParams: { organization: 'org-1', cluster: 'cluster-1' },
        enabled: true,
      })
    )
  })

  it('keeps the socket closed when disabled', () => {
    renderHook(() => useClusterMetricsSocket({ organizationId: 'org-1', clusterId: 'cluster-1', enabled: false }))

    expect(useReactQueryWsSubscriptionMock).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }))
  })

  it('reconnects with a backoff that resets only at the first message of a socket', () => {
    renderHook(() => useClusterMetricsSocket({ organizationId: 'org-1', clusterId }))

    expect(useReactQueryWsSubscriptionMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ shouldReconnect: true, resetBackoffOnFirstMessage: true })
    )
  })

  it('writes each frame to the metrics and becomes live at the first one', () => {
    const queryClient = new QueryClient()
    const { result } = renderHook(useSocketWithState)
    expect(result.current.isLive).toBe(false)

    act(() => socketOptions().onMessage?.(queryClient, metricsFrame))

    expect(result.current.isLive).toBe(true)
    expect(metricsOf(queryClient)).toEqual(metricsFrame)
  })

  it('keeps the last metrics on a drop, and reads not live with the time of the last frame', () => {
    const queryClient = new QueryClient()
    const { result } = renderHook(useSocketWithState)
    act(() => socketOptions().onMessage?.(queryClient, metricsFrame))
    const frameAt = result.current.lastFrameAt

    act(() => socketOptions().onDisconnect?.(queryClient, new CloseEvent('close', { code: 1006, reason: '' })))

    expect(result.current).toEqual({ isLive: false, lastFrameAt: frameAt })
    expect(metricsOf(queryClient)).toEqual(metricsFrame)
  })

  it('writes NotFound to the metrics when the close reason says the agent is not found', () => {
    const queryClient = new QueryClient()
    const { result } = renderHook(useSocketWithState)
    act(() => socketOptions().onMessage?.(queryClient, metricsFrame))

    act(() =>
      socketOptions().onDisconnect?.(queryClient, new CloseEvent('close', { code: 4001, reason: 'AgentNotFound' }))
    )

    expect(result.current.isLive).toBe(false)
    expect(metricsOf(queryClient)).toBe('NotFound')
  })

  it('leaves Fargate nodes out by their compute-type label and keeps the nodes without an instance type', () => {
    const queryClient = new QueryClient()
    renderHook(useSocketWithState)
    const frame = {
      nodes: [
        { name: 'node-ec2', instance_type: 't3.large', labels: { 'eks.amazonaws.com/compute-type': 'ec2' } },
        { name: 'node-unlabelled', labels: {} },
        { name: 'fargate-ip-10-0-1-2', labels: { 'eks.amazonaws.com/compute-type': 'fargate' } },
      ],
    } as unknown as ClusterMetricsDto

    act(() => socketOptions().onMessage?.(queryClient, frame))

    expect((metricsOf(queryClient) as ClusterMetricsDto).nodes.map(({ name }) => name)).toEqual([
      'node-ec2',
      'node-unlabelled',
    ])
  })

  it('registers no connection while disabled', () => {
    const queryClient = new QueryClient()
    const { result } = renderHook(() => {
      useClusterMetricsSocket({ organizationId: 'org-1', clusterId, enabled: false })
      return useClusterSocketState({ organizationId: 'org-1', clusterId, socket: 'metrics' })
    })

    act(() => socketOptions().onMessage?.(queryClient, metricsFrame))

    expect(result.current).toEqual({ isLive: false })
  })
})
