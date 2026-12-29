import { useClusterMetrics, useClusterRunningStatus, useClusterSocketState } from '@qovery/domains/clusters/feature'
import { act, renderHook } from '@qovery/shared/util-tests'
import { useClusterNodesState } from './use-cluster-nodes-state'

jest.mock('@qovery/domains/clusters/feature', () => ({
  useClusterMetrics: jest.fn(),
  useClusterRunningStatus: jest.fn(),
  useClusterSocketState: jest.fn(),
}))

const metrics = { nodes: [{ name: 'node-1', conditions: [{ type: 'Ready', status: 'True' }] }] }
const statusWithoutSummary = { computed_status: { global_status: 'RUNNING' } }
const statusWithSummary = {
  computed_status: {
    global_status: 'RUNNING',
    node_summary: { ready: 1, total: 1, starting: 0, maintenance: 0, removing: 0, not_ready: [] },
  },
}
const lastFrameAt = new Date('2026-12-29T14:02:00Z').getTime()
const statusFrameAt = new Date('2026-12-29T14:05:00Z').getTime()

interface SocketMock {
  data: unknown
  isLive: boolean
  lastFrameAt?: number
}

function mockSockets({ metrics: metricsSocket, status: statusSocket }: { metrics: SocketMock; status?: SocketMock }) {
  const status = statusSocket ?? { data: statusWithoutSummary, isLive: true, lastFrameAt }
  jest.mocked(useClusterMetrics).mockReturnValue({ data: metricsSocket.data } as ReturnType<typeof useClusterMetrics>)
  jest
    .mocked(useClusterRunningStatus)
    .mockReturnValue({ data: status.data } as ReturnType<typeof useClusterRunningStatus>)
  jest.mocked(useClusterSocketState).mockImplementation(({ socket }) => {
    const { isLive, lastFrameAt } = socket === 'status' ? status : metricsSocket
    return { isLive, lastFrameAt }
  })
}

function mockSocket(metricsSocket: SocketMock) {
  mockSockets({ metrics: metricsSocket })
}

describe('useClusterNodesState', () => {
  const props = { organizationId: 'org-1', clusterId: 'cluster-1' }

  beforeEach(() => {
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('reads both sockets of the cluster', () => {
    mockSocket({ data: metrics, isLive: true, lastFrameAt })
    renderHook(() => useClusterNodesState(props))

    expect(useClusterSocketState).toHaveBeenCalledWith({ ...props, socket: 'metrics' })
    expect(useClusterSocketState).toHaveBeenCalledWith({ ...props, socket: 'status' })
  })

  describe('without a node summary, from the metrics socket', () => {
    it('is live once the metrics socket received a frame on its current connection', () => {
      mockSocket({ data: metrics, isLive: true, lastFrameAt })
      const { result } = renderHook(() => useClusterNodesState(props))

      expect(result.current).toEqual({ state: 'live', tableState: 'live', lastFrameAt })
    })

    it('is loading while waiting for a first frame, then unknown once loading passes 3 seconds', () => {
      mockSocket({ data: undefined, isLive: false })
      const { result } = renderHook(() => useClusterNodesState(props))

      act(() => jest.advanceTimersByTime(2_900))
      expect(result.current.state).toBe('loading')
      expect(result.current.tableState).toBe('loading')

      act(() => jest.advanceTimersByTime(100))
      expect(result.current).toEqual({ state: 'unknown', tableState: 'unknown', lastFrameAt: undefined })
    })

    it('is unknown at once when the agent is not found before any frame', () => {
      mockSocket({ data: 'NotFound', isLive: false })
      const { result } = renderHook(() => useClusterNodesState(props))

      expect(result.current.state).toBe('unknown')
    })

    it('is unknown at once with the time of the last frame after a drop or when coming back, even with cached metrics', () => {
      mockSocket({ data: metrics, isLive: false, lastFrameAt })
      const { result } = renderHook(() => useClusterNodesState(props))

      expect(result.current).toEqual({ state: 'unknown', tableState: 'unknown', lastFrameAt })
    })

    it('is unknown when the socket is live but the cached metrics say the agent is not found', () => {
      mockSocket({ data: 'NotFound', isLive: true, lastFrameAt })
      const { result } = renderHook(() => useClusterNodesState(props))

      expect(result.current.state).toBe('unknown')
    })

    it('stays unknown on a status frame without the node summary while the metrics socket is down', () => {
      mockSockets({
        metrics: { data: metrics, isLive: false, lastFrameAt },
        status: { data: statusWithoutSummary, isLive: true, lastFrameAt: statusFrameAt },
      })
      const { result } = renderHook(() => useClusterNodesState(props))

      expect(result.current).toEqual({ state: 'unknown', tableState: 'unknown', lastFrameAt })
    })
  })

  describe('with a node summary, from the status socket', () => {
    it('is live with the counts of the status socket while the metrics socket is down, but the node table is not', () => {
      mockSockets({
        metrics: { data: metrics, isLive: false, lastFrameAt },
        status: { data: statusWithSummary, isLive: true, lastFrameAt: statusFrameAt },
      })
      const { result } = renderHook(() => useClusterNodesState(props))

      expect(result.current).toEqual({ state: 'live', tableState: 'unknown', lastFrameAt: statusFrameAt })
    })

    it('is unknown with the time of the last status frame while the status socket is down, even with live metrics', () => {
      mockSockets({
        metrics: { data: metrics, isLive: true, lastFrameAt },
        status: { data: statusWithSummary, isLive: false, lastFrameAt: statusFrameAt },
      })
      const { result } = renderHook(() => useClusterNodesState(props))

      expect(result.current).toEqual({ state: 'unknown', tableState: 'unknown', lastFrameAt: statusFrameAt })
    })

    it('shows the node table only once both sockets are live', () => {
      mockSockets({
        metrics: { data: metrics, isLive: true, lastFrameAt },
        status: { data: statusWithSummary, isLive: true, lastFrameAt: statusFrameAt },
      })
      const { result } = renderHook(() => useClusterNodesState(props))

      expect(result.current).toEqual({ state: 'live', tableState: 'live', lastFrameAt: statusFrameAt })
    })

    it('keeps the node table loading until the first metrics frame', () => {
      mockSockets({
        metrics: { data: undefined, isLive: false },
        status: { data: statusWithSummary, isLive: true, lastFrameAt: statusFrameAt },
      })
      const { result } = renderHook(() => useClusterNodesState(props))

      expect(result.current.state).toBe('live')
      expect(result.current.tableState).toBe('loading')

      act(() => jest.advanceTimersByTime(3_000))
      expect(result.current.state).toBe('live')
      expect(result.current.tableState).toBe('unknown')
    })
  })

  describe('when the status socket cannot find the agent', () => {
    it('is unknown with the time of the last status frame, even with live metrics', () => {
      mockSockets({
        metrics: { data: metrics, isLive: true, lastFrameAt },
        status: { data: 'NotFound', isLive: false, lastFrameAt: statusFrameAt },
      })
      const { result } = renderHook(() => useClusterNodesState(props))

      expect(result.current).toEqual({ state: 'unknown', tableState: 'unknown', lastFrameAt: statusFrameAt })
    })

    it('is unknown at once before any status frame, even with live metrics', () => {
      mockSockets({
        metrics: { data: metrics, isLive: true, lastFrameAt },
        status: { data: 'NotFound', isLive: false },
      })
      const { result } = renderHook(() => useClusterNodesState(props))

      expect(result.current).toEqual({ state: 'unknown', tableState: 'unknown', lastFrameAt: undefined })
    })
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
