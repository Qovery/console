import { useClusterMetrics, useClusterSocketState } from '@qovery/domains/clusters/feature'
import { act, renderHook } from '@qovery/shared/util-tests'
import { useClusterNodesState } from './use-cluster-nodes-state'

jest.mock('@qovery/domains/clusters/feature', () => ({
  useClusterMetrics: jest.fn(),
  useClusterSocketState: jest.fn(),
}))

const metrics = { nodes: [{ name: 'node-1', conditions: [{ type: 'Ready', status: 'True' }] }] }
const lastFrameAt = new Date('2026-12-29T14:02:00Z').getTime()

function mockSocket({ data, isLive, lastFrameAt }: { data: unknown; isLive: boolean; lastFrameAt?: number }) {
  jest.mocked(useClusterMetrics).mockReturnValue({ data } as ReturnType<typeof useClusterMetrics>)
  jest.mocked(useClusterSocketState).mockReturnValue({ isLive, lastFrameAt })
}

describe('useClusterNodesState', () => {
  const props = { organizationId: 'org-1', clusterId: 'cluster-1' }

  beforeEach(() => {
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('reads the metrics socket of the cluster', () => {
    mockSocket({ data: metrics, isLive: true, lastFrameAt })
    renderHook(() => useClusterNodesState(props))

    expect(useClusterSocketState).toHaveBeenCalledWith({ ...props, socket: 'metrics' })
  })

  it('is live once the metrics socket received a frame on its current connection', () => {
    mockSocket({ data: metrics, isLive: true, lastFrameAt })
    const { result } = renderHook(() => useClusterNodesState(props))

    expect(result.current).toEqual({ state: 'live', lastFrameAt })
  })

  it('is loading while waiting for a first frame, then unknown once loading passes 3 seconds', () => {
    mockSocket({ data: undefined, isLive: false })
    const { result } = renderHook(() => useClusterNodesState(props))

    act(() => jest.advanceTimersByTime(2_900))
    expect(result.current.state).toBe('loading')

    act(() => jest.advanceTimersByTime(100))
    expect(result.current).toEqual({ state: 'unknown', lastFrameAt: undefined })
  })

  it('is unknown at once when the agent is not found before any frame', () => {
    mockSocket({ data: 'NotFound', isLive: false })
    const { result } = renderHook(() => useClusterNodesState(props))

    expect(result.current.state).toBe('unknown')
  })

  it('is unknown at once with the time of the last frame after a drop or when coming back, even with cached metrics', () => {
    mockSocket({ data: metrics, isLive: false, lastFrameAt })
    const { result } = renderHook(() => useClusterNodesState(props))

    expect(result.current).toEqual({ state: 'unknown', lastFrameAt })
  })

  it('is unknown when the socket is live but the cached metrics say the agent is not found', () => {
    mockSocket({ data: 'NotFound', isLive: true, lastFrameAt })
    const { result } = renderHook(() => useClusterNodesState(props))

    expect(result.current.state).toBe('unknown')
  })

  it('waits for a first frame again on another cluster', () => {
    mockSocket({ data: undefined, isLive: false })
    const { result, rerender } = renderHook((clusterId: string) => useClusterNodesState({ ...props, clusterId }), {
      initialProps: 'cluster-1',
    })
    act(() => jest.advanceTimersByTime(3_000))
    expect(result.current.state).toBe('unknown')

    rerender('cluster-2')

    expect(result.current.state).toBe('loading')
  })
})
