import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import WS from 'jest-websocket-mock'
import { type Client } from 'mock-socket'
import { type Cluster } from 'qovery-typescript-axios'
import { type ClusterStatusDto } from 'qovery-ws-typescript-axios'
import { type PropsWithChildren } from 'react'
import { act, renderHook, renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { queries } from '@qovery/state/util-queries'
import { ClusterRunningStatusIndicator } from '../../cluster-running-status-indicator/cluster-running-status-indicator'
import { useClusterSocketState } from '../use-cluster-socket-state/use-cluster-socket-state'
import { useClusterRunningStatusSocket } from './use-cluster-running-status-socket'

jest.mock('@qovery/shared/util-node-env', () => ({
  ...jest.requireActual('@qovery/shared/util-node-env'),
  QOVERY_WS: 'ws://localhost:1234',
}))

jest.mock('posthog-js/react', () => ({
  useFeatureFlagVariantKey: jest.fn(),
}))

const organizationId = 'org-1'
const statusFrame = {
  computed_status: { global_status: 'RUNNING', node_warnings: {}, qovery_components_in_failure: [] },
} as unknown as ClusterStatusDto
const AGENT_NOT_FOUND = { code: 4001, reason: 'AgentNotFound', wasClean: true }
const DROP = { code: 1006, reason: '', wasClean: false }

// Records each reconnect delay and runs it at once: mock-socket relies on short timeouts so fake timers can't be used here.
// Not a jest spy, so `waitFor` keeps polling with real timers
function skipReconnectDelays() {
  const realSetTimeout = global.setTimeout
  const backoffDelays: number[] = []
  global.setTimeout = ((callback: (...args: unknown[]) => void, ms?: number, ...args: unknown[]) => {
    if (ms && ms >= 5000 && ms <= 100_000) {
      backoffDelays.push(ms)
      return realSetTimeout(callback, 0, ...args)
    }
    return realSetTimeout(callback, ms, ...args)
  }) as typeof setTimeout

  return {
    backoffDelays,
    restore: () => {
      global.setTimeout = realSetTimeout
    },
  }
}

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return { queryClient, wrapper }
}

describe('useClusterRunningStatusSocket', () => {
  let server: WS
  let connections: Client[]
  let clusterId: string
  let clusterIndex = 0

  function useSocketWithState() {
    useClusterRunningStatusSocket({ organizationId, clusterId })
    return useClusterSocketState({ organizationId, clusterId, socket: 'status' })
  }

  function runningStatusOf(queryClient: QueryClient) {
    return queryClient.getQueryData(queries.clusters.runningStatus({ organizationId, clusterId }).queryKey)
  }

  beforeEach(() => {
    // The socket state lives for the session: each test reads its own cluster
    clusterId = `cluster-${++clusterIndex}`
    server = new WS('ws://localhost:1234/cluster/status')
    connections = []
    server.on('connection', (socket) => connections.push(socket))
  })

  afterEach(() => {
    WS.clean()
  })

  it('becomes live at the first frame, not when the socket opens, and writes the frame to the running status', async () => {
    const { queryClient, wrapper } = createWrapper()
    const { result, unmount } = renderHook(useSocketWithState, { wrapper })

    await waitFor(() => expect(connections).toHaveLength(1))
    expect(result.current.isLive).toBe(false)

    act(() => connections[0].send(JSON.stringify(statusFrame)))

    await waitFor(() => expect(result.current.isLive).toBe(true))
    expect(result.current.lastFrameAt).toEqual(expect.any(Number))
    expect(runningStatusOf(queryClient)).toEqual(statusFrame)
    unmount()
  })

  it('reads not live after a drop, keeps the last frame, and is live again only at a frame of the next socket', async () => {
    const { restore } = skipReconnectDelays()
    try {
      const { queryClient, wrapper } = createWrapper()
      const { result, unmount } = renderHook(useSocketWithState, { wrapper })
      await waitFor(() => expect(connections).toHaveLength(1))
      act(() => connections[0].send(JSON.stringify(statusFrame)))
      await waitFor(() => expect(result.current.isLive).toBe(true))
      const frameAt = result.current.lastFrameAt

      act(() => connections[0].close(DROP))

      await waitFor(() => expect(result.current.isLive).toBe(false))
      expect(result.current.lastFrameAt).toBe(frameAt)
      expect(runningStatusOf(queryClient)).toEqual(statusFrame)

      await waitFor(() => expect(connections).toHaveLength(2))
      expect(result.current.isLive).toBe(false)

      act(() => connections[1].send(JSON.stringify(statusFrame)))
      await waitFor(() => expect(result.current.isLive).toBe(true))
      unmount()
    } finally {
      restore()
    }
  })

  it('writes NotFound on an agent not found close and stays not live while each retry opens and is closed again', async () => {
    const { backoffDelays, restore } = skipReconnectDelays()
    try {
      const { queryClient, wrapper } = createWrapper()
      const { result, unmount } = renderHook(useSocketWithState, { wrapper })
      await waitFor(() => expect(connections).toHaveLength(1))
      act(() => connections[0].send(JSON.stringify(statusFrame)))
      await waitFor(() => expect(result.current.isLive).toBe(true))
      const frameAt = result.current.lastFrameAt

      act(() => connections[0].close(AGENT_NOT_FOUND))
      await waitFor(() => expect(runningStatusOf(queryClient)).toBe('NotFound'))

      const retries = connections
      for (let attempt = 1; attempt < 3; attempt++) {
        await waitFor(() => expect(retries).toHaveLength(attempt + 1))
        expect(result.current.isLive).toBe(false)
        act(() => retries[attempt].close(AGENT_NOT_FOUND))
      }
      await waitFor(() => expect(connections).toHaveLength(4))

      expect(backoffDelays).toEqual([5000, 10000, 20000])
      expect(result.current).toEqual({ isLive: false, lastFrameAt: frameAt })
      expect(runningStatusOf(queryClient)).toBe('NotFound')

      act(() => connections[3].send(JSON.stringify(statusFrame)))
      await waitFor(() => expect(result.current.isLive).toBe(true))
      expect(runningStatusOf(queryClient)).toEqual(statusFrame)
      unmount()
    } finally {
      restore()
    }
  })

  it('keeps "Status unavailable" in the status indicator after a frame, then an agent not found close', async () => {
    const cluster = {
      id: clusterId,
      organization: { id: organizationId },
      status: 'DEPLOYED',
      is_demo: false,
    } as unknown as Cluster
    function ClusterHeader() {
      useClusterRunningStatusSocket({ organizationId, clusterId })
      return <ClusterRunningStatusIndicator cluster={cluster} />
    }
    const { unmount } = renderWithProviders(<ClusterHeader />)
    await waitFor(() => expect(connections).toHaveLength(1))

    act(() => connections[0].send(JSON.stringify(statusFrame)))
    expect(await screen.findByText('running')).toBeInTheDocument()

    act(() => connections[0].close(AGENT_NOT_FOUND))

    expect(await screen.findByText('Status unavailable')).toBeInTheDocument()
    unmount()
  })

  it('leaves the socket state when it unmounts, and comes back not live until the first frame of its new socket', async () => {
    const { queryClient, wrapper } = createWrapper()
    const firstVisit = renderHook(useSocketWithState, { wrapper })
    await waitFor(() => expect(connections).toHaveLength(1))
    act(() => connections[0].send(JSON.stringify(statusFrame)))
    await waitFor(() => expect(firstVisit.result.current.isLive).toBe(true))
    const frameAt = firstVisit.result.current.lastFrameAt

    firstVisit.unmount()

    const secondVisit = renderHook(useSocketWithState, { wrapper })
    expect(runningStatusOf(queryClient)).toEqual(statusFrame)
    expect(secondVisit.result.current).toEqual({ isLive: false, lastFrameAt: frameAt })
    await waitFor(() => expect(connections).toHaveLength(2))
    expect(secondVisit.result.current.isLive).toBe(false)

    act(() => connections[1].send(JSON.stringify(statusFrame)))
    await waitFor(() => expect(secondVisit.result.current.isLive).toBe(true))
    secondVisit.unmount()
  })

  it('keeps the live state of a second screen on the same cluster when the first one unmounts', async () => {
    const { wrapper } = createWrapper()
    const overview = renderHook(useSocketWithState, { wrapper })
    const workloads = renderHook(useSocketWithState, { wrapper })
    await waitFor(() => expect(connections).toHaveLength(2))
    act(() => connections.forEach((connection) => connection.send(JSON.stringify(statusFrame))))
    await waitFor(() => expect(workloads.result.current.isLive).toBe(true))

    overview.unmount()

    expect(workloads.result.current.isLive).toBe(true)
    act(() => connections[1].close(DROP))
    await waitFor(() => expect(workloads.result.current.isLive).toBe(false))
    workloads.unmount()
  })
})
