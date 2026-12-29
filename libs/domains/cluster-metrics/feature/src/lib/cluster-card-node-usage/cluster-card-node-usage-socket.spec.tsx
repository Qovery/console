import { useParams } from '@tanstack/react-router'
import WS from 'jest-websocket-mock'
import { type Client } from 'mock-socket'
import { type ClusterMetricsDto, type ClusterStatusDto } from 'qovery-ws-typescript-axios'
import {
  useCluster,
  useClusterMetricsSocket,
  useClusterRunningStatus,
  useClusterRunningStatusSocket,
} from '@qovery/domains/clusters/feature'
import { act, renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { ClusterNodesNotReadyCallout } from '../cluster-nodes-not-ready-callout/cluster-nodes-not-ready-callout'
import { ClusterNodesStatusUnknown } from '../cluster-nodes-status-unknown/cluster-nodes-status-unknown'
import { useClusterNodesState } from '../hooks/use-cluster-nodes-state/use-cluster-nodes-state'
import { ClusterCardNodeUsage } from './cluster-card-node-usage'

jest.mock('@qovery/domains/clusters/feature', () => ({
  ...jest.requireActual('@qovery/domains/clusters/feature'),
  useCluster: jest.fn(),
}))

jest.mock('@qovery/shared/util-node-env', () => ({
  ...jest.requireActual('@qovery/shared/util-node-env'),
  QOVERY_WS: 'ws://localhost:1234',
}))

const organizationId = 'org-1'
const AGENT_NOT_FOUND = { code: 4001, reason: 'AgentNotFound', wasClean: true }
const DROP = { code: 1006, reason: '', wasClean: false }
const statusFrame = JSON.stringify({
  computed_status: { global_status: 'RUNNING', node_warnings: {}, qovery_components_in_failure: [] },
} as unknown as ClusterStatusDto)
const statusFrameWithNodeSummary = JSON.stringify({
  computed_status: {
    global_status: 'WARNING',
    node_warnings: {},
    qovery_components_in_failure: [],
    node_summary: {
      ready: 2,
      total: 3,
      starting: 0,
      maintenance: 0,
      removing: 0,
      not_ready: [
        { name: 'node-3', state: 'NOT_READY', ready_status: 'UNKNOWN', not_ready_since: null, node_pool_name: null },
      ],
    },
  },
})
const metricsFrameWithNodeDown = JSON.stringify({
  nodes: ['node-1', 'node-2', 'node-3'].map((name) => ({
    name,
    instance_type: 't3.large',
    created_at: '2026-12-29T10:00:00Z',
    conditions: [
      { type: 'Ready', status: name === 'node-3' ? 'Unknown' : 'True', last_transition_time: Date.now() - 40 * 60_000 },
    ],
  })),
} as unknown as ClusterMetricsDto)
const metricsFrame = JSON.stringify({
  nodes: ['node-1', 'node-2', 'node-3'].map((name) => ({
    name,
    instance_type: 't3.large',
    created_at: '2026-12-29T10:00:00Z',
    conditions: [{ type: 'Ready', status: 'True' }],
  })),
} as unknown as ClusterMetricsDto)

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

const NODE_STATUS_UNKNOWN = "Node status unknown: the cluster agent isn't reporting."

const formatHoursMinutes = (time: number) => {
  const date = new Date(time)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

describe('ClusterCardNodeUsage with the cluster sockets', () => {
  let statusServer: WS
  let metricsServer: WS
  let statusConnections: Client[]
  let metricsConnections: Client[]
  let clusterId: string
  let clusterIndex = 0

  // Same branches as the cluster overview, with the not-ready callout and a placeholder for its node tables
  function ClusterNodes({ clusterId }: { clusterId: string }) {
    useClusterRunningStatusSocket({ organizationId, clusterId })
    useClusterMetricsSocket({ organizationId, clusterId })
    const { data: runningStatus } = useClusterRunningStatus({ organizationId, clusterId })
    const { tableState: nodesTableState } = useClusterNodesState({ organizationId, clusterId })

    return (
      <>
        <ClusterNodesNotReadyCallout />
        {typeof runningStatus === 'string' ? (
          <ClusterNodesStatusUnknown organizationId={organizationId} clusterId={clusterId} />
        ) : (
          <>
            <ClusterCardNodeUsage organizationId={organizationId} clusterId={clusterId} />
            {nodesTableState === 'unknown' ? (
              <ClusterNodesStatusUnknown organizationId={organizationId} clusterId={clusterId} />
            ) : nodesTableState === 'loading' ? (
              <span>Loading node table</span>
            ) : (
              <span>Node table</span>
            )}
          </>
        )}
      </>
    )
  }

  function ClusterPage({ isOpen = true }: { isOpen?: boolean }) {
    return isOpen ? <ClusterNodes clusterId={clusterId} /> : null
  }

  async function receiveFrames() {
    await waitFor(() => expect(statusConnections).toHaveLength(1))
    await waitFor(() => expect(metricsConnections).toHaveLength(1))
    act(() => statusConnections[0].send(statusFrame))
    act(() => metricsConnections[0].send(metricsFrame))
    expect(await screen.findByText('3 of 3')).toBeInTheDocument()
    expect(screen.getByText('Node table')).toBeInTheDocument()
  }

  beforeEach(() => {
    // The socket state lives for the session: each test reads its own cluster
    clusterId = `cluster-${++clusterIndex}`
    jest.mocked(useParams).mockReturnValue({ organizationId, clusterId })
    jest.mocked(useCluster).mockReturnValue({
      data: { cloud_provider: 'AWS', instance_type: 'EC2', min_running_nodes: 1, max_running_nodes: 5 },
    } as ReturnType<typeof useCluster>)
    statusServer = new WS('ws://localhost:1234/cluster/status')
    metricsServer = new WS('ws://localhost:1234/cluster/metrics')
    statusConnections = []
    metricsConnections = []
    statusServer.on('connection', (socket) => statusConnections.push(socket))
    metricsServer.on('connection', (socket) => metricsConnections.push(socket))
  })

  afterEach(() => {
    jest.restoreAllMocks()
    WS.clean()
  })

  it('shows Unknown with the last update in the card and in place of the node table as soon as the metrics socket drops', async () => {
    const { unmount } = renderWithProviders(<ClusterPage />)
    await receiveFrames()

    act(() => metricsConnections[0].close(DROP))

    expect(await screen.findByText('Unknown')).toBeInTheDocument()
    expect(screen.getByText(NODE_STATUS_UNKNOWN)).toBeInTheDocument()
    expect(screen.getAllByText(/^Last update \d{2}:\d{2} \(\d+ seconds? ago\)$/)).toHaveLength(2)
    expect(screen.queryByText('3 of 3')).not.toBeInTheDocument()
    expect(screen.queryByText('Node table')).not.toBeInTheDocument()
    unmount()
  })

  it('shows Unknown at once, in the card and in place of the node table, when the agent is not found before any frame', async () => {
    const { unmount } = renderWithProviders(<ClusterPage />)
    await waitFor(() => expect(metricsConnections).toHaveLength(1))
    expect(screen.getByText('Loading node table')).toBeInTheDocument()

    act(() => metricsConnections[0].close(AGENT_NOT_FOUND))

    expect(await screen.findByText('Unknown')).toBeInTheDocument()
    expect(screen.getByText(NODE_STATUS_UNKNOWN)).toBeInTheDocument()
    expect(screen.queryByText('Loading node table')).not.toBeInTheDocument()
    unmount()
  })

  it('stays Unknown while the metrics socket opens and is closed again, and counts come back only with a metrics frame', async () => {
    const { backoffDelays, restore } = skipReconnectDelays()
    try {
      const { unmount } = renderWithProviders(<ClusterPage />)
      await receiveFrames()

      act(() => metricsConnections[0].close(AGENT_NOT_FOUND))
      expect(await screen.findByText('Unknown')).toBeInTheDocument()
      expect(screen.getByText(NODE_STATUS_UNKNOWN)).toBeInTheDocument()
      const metricsRetries = metricsConnections
      for (let attempt = 1; attempt < 3; attempt++) {
        await waitFor(() => expect(metricsRetries).toHaveLength(attempt + 1))
        act(() => metricsRetries[attempt].close(AGENT_NOT_FOUND))
      }
      await waitFor(() => expect(metricsConnections).toHaveLength(4))
      expect(backoffDelays).toEqual([5000, 10000, 20000])
      expect(screen.getByText('Unknown')).toBeInTheDocument()

      // A status frame without the node summary doesn't bring back the counts of the metrics socket
      act(() => statusConnections[0].send(statusFrame))
      expect(screen.getByText('Unknown')).toBeInTheDocument()
      expect(screen.queryByText('3 of 3')).not.toBeInTheDocument()

      act(() => metricsConnections[3].send(metricsFrame))
      expect(await screen.findByText('3 of 3')).toBeInTheDocument()
      expect(screen.queryByText('Unknown')).not.toBeInTheDocument()
      expect(screen.queryByText(NODE_STATUS_UNKNOWN)).not.toBeInTheDocument()
      expect(screen.getByText('Node table')).toBeInTheDocument()
      unmount()
    } finally {
      restore()
    }
  })

  it('shows the node status block with the time of the last frame, not of the close, when the agent is not found', async () => {
    const frameAt = new Date('2026-12-29T14:02:00Z').getTime()
    const dateNow = jest.spyOn(Date, 'now').mockReturnValue(frameAt)
    const { unmount } = renderWithProviders(<ClusterPage />)
    await receiveFrames()

    dateNow.mockReturnValue(frameAt + 12 * 60_000)
    act(() => statusConnections[0].close(AGENT_NOT_FOUND))
    act(() => metricsConnections[0].close(AGENT_NOT_FOUND))

    expect(await screen.findByText(NODE_STATUS_UNKNOWN)).toBeInTheDocument()
    expect(screen.getByText(`Last update ${formatHoursMinutes(frameAt)} (12 minutes ago)`)).toBeInTheDocument()
    unmount()
  })

  describe('with the node summary in the status frames', () => {
    it('shows the counts of the status socket while the metrics socket is down, and Unknown in place of the node table', async () => {
      const { unmount } = renderWithProviders(<ClusterPage />)
      await waitFor(() => expect(statusConnections).toHaveLength(1))
      await waitFor(() => expect(metricsConnections).toHaveLength(1))
      act(() => statusConnections[0].send(statusFrameWithNodeSummary))
      act(() => metricsConnections[0].send(metricsFrame))
      expect(await screen.findByText('2 of 3')).toBeInTheDocument()

      act(() => metricsConnections[0].close(DROP))

      expect(await screen.findByText(NODE_STATUS_UNKNOWN)).toBeInTheDocument()
      expect(screen.getByText('2 of 3')).toBeInTheDocument()
      expect(screen.queryByText('Unknown')).not.toBeInTheDocument()
      unmount()
    })

    it('shows Unknown while the status socket is down, even with live metrics, until a new status frame', async () => {
      const { restore } = skipReconnectDelays()
      try {
        const { unmount } = renderWithProviders(<ClusterPage />)
        await waitFor(() => expect(statusConnections).toHaveLength(1))
        await waitFor(() => expect(metricsConnections).toHaveLength(1))
        act(() => statusConnections[0].send(statusFrameWithNodeSummary))
        act(() => metricsConnections[0].send(metricsFrame))
        expect(await screen.findByText('2 of 3')).toBeInTheDocument()
        expect(screen.getByText('Node table')).toBeInTheDocument()

        act(() => statusConnections[0].close(DROP))

        expect(await screen.findByText('Unknown')).toBeInTheDocument()
        expect(screen.queryByText('2 of 3')).not.toBeInTheDocument()
        expect(screen.queryByText('Node table')).not.toBeInTheDocument()

        act(() => metricsConnections[0].send(metricsFrame))
        expect(screen.getByText('Unknown')).toBeInTheDocument()

        await waitFor(() => expect(statusConnections).toHaveLength(2))
        act(() => statusConnections[1].send(statusFrameWithNodeSummary))
        expect(await screen.findByText('2 of 3')).toBeInTheDocument()
        expect(screen.getByText('Node table')).toBeInTheDocument()
        unmount()
      } finally {
        restore()
      }
    })
  })

  it('hides the not-ready callout when the status socket closes because the agent is not found, even with live metrics', async () => {
    const { unmount } = renderWithProviders(<ClusterPage />)
    await waitFor(() => expect(statusConnections).toHaveLength(1))
    await waitFor(() => expect(metricsConnections).toHaveLength(1))
    act(() => statusConnections[0].send(statusFrameWithNodeSummary))
    act(() => metricsConnections[0].send(metricsFrameWithNodeDown))
    expect(await screen.findByText('1 node not ready')).toBeInTheDocument()

    act(() => statusConnections[0].close(AGENT_NOT_FOUND))

    expect(await screen.findByText(NODE_STATUS_UNKNOWN)).toBeInTheDocument()
    expect(screen.queryByText('1 node not ready')).not.toBeInTheDocument()
    expect(screen.queryByText('node-3')).not.toBeInTheDocument()
    unmount()
  })

  it('shows Unknown when coming back to the page, never the cached counts or rows, until the first frame of the new socket', async () => {
    const { rerender, unmount } = renderWithProviders(<ClusterPage />)
    await receiveFrames()

    rerender(<ClusterPage isOpen={false} />)
    rerender(<ClusterPage />)

    expect(screen.getByText('Unknown')).toBeInTheDocument()
    expect(screen.getByText(NODE_STATUS_UNKNOWN)).toBeInTheDocument()
    expect(screen.getAllByText(/^Last update/)).toHaveLength(2)
    expect(screen.queryByText('3 of 3')).not.toBeInTheDocument()
    expect(screen.queryByText('Node table')).not.toBeInTheDocument()

    await waitFor(() => expect(metricsConnections).toHaveLength(2))
    act(() => metricsConnections[1].send(metricsFrame))
    expect(await screen.findByText('3 of 3')).toBeInTheDocument()
    expect(screen.getByText('Node table')).toBeInTheDocument()
    unmount()
  })
})
