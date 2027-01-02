import { useClusterMetrics, useClusterRunningStatus, useClusterSocketState } from '@qovery/domains/clusters/feature'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { type ClusterNodeSummary, type NodeNotReadyState } from '../utils/node-readiness'
import { ClusterNodesNotReadyCallout } from './cluster-nodes-not-ready-callout'

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-id', clusterId: 'cluster-id' }),
}))
jest.mock('@qovery/domains/clusters/feature', () => ({
  useClusterMetrics: jest.fn(),
  useClusterRunningStatus: jest.fn(),
  useClusterSocketState: jest.fn(),
}))

const NOW = new Date('2026-12-29T14:14:00Z').getTime()
const minutesAgo = (minutes: number) => NOW - minutes * 60_000
const formatHoursMinutes = (time: number) => {
  const date = new Date(time)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function notReadyNode(name: string, state: NodeNotReadyState, notReadySince: number | null = minutesAgo(12)) {
  return { name, state, ready_status: 'FALSE', not_ready_since: notReadySince, node_pool_name: null } as const
}

function nodeSummaryOf(notReady: ClusterNodeSummary['not_ready']): ClusterNodeSummary {
  return { ready: 1, total: 10, starting: 0, maintenance: 0, removing: 0, not_ready: notReady }
}

function mockCluster({ nodeSummary, isLive = true }: { nodeSummary: ClusterNodeSummary; isLive?: boolean }) {
  jest.mocked(useClusterRunningStatus).mockReturnValue({
    data: { computed_status: { node_summary: nodeSummary } },
  } as unknown as ReturnType<typeof useClusterRunningStatus>)
  jest
    .mocked(useClusterMetrics)
    .mockReturnValue({ data: { nodes: [] } } as unknown as ReturnType<typeof useClusterMetrics>)
  jest.mocked(useClusterSocketState).mockReturnValue({ isLive, lastFrameAt: minutesAgo(1) })
}

describe('ClusterNodesNotReadyCallout', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(NOW)
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('names each node that is not ready, with how long it has been down', () => {
    mockCluster({
      nodeSummary: nodeSummaryOf([notReadyNode('node-b', 'NOT_READY'), notReadyNode('node-c', 'NOT_READY', null)]),
    })

    renderWithProviders(<ClusterNodesNotReadyCallout />)

    expect(screen.getByText('2 nodes not ready')).toBeInTheDocument()
    expect(screen.getByText('node-b').parentElement).toHaveTextContent(
      `node-b: not ready for 12 minutes (since ${formatHoursMinutes(minutesAgo(12))})`
    )
    expect(screen.getByText('node-c').parentElement).toHaveTextContent(/^node-c: not ready$/)
  })

  it('lists the first 5 nodes not ready, then how many more, and never the nodes in another state', () => {
    mockCluster({
      nodeSummary: nodeSummaryOf([
        ...['node-1', 'node-2', 'node-3', 'node-4', 'node-5', 'node-6', 'node-7'].map((name) =>
          notReadyNode(name, 'NOT_READY')
        ),
        notReadyNode('node-starting', 'STARTING', null),
        notReadyNode('node-maintenance', 'MAINTENANCE'),
        notReadyNode('node-removing', 'REMOVING'),
      ]),
    })

    renderWithProviders(<ClusterNodesNotReadyCallout />)

    expect(screen.getByText('7 nodes not ready')).toBeInTheDocument()
    ;['node-1', 'node-2', 'node-3', 'node-4', 'node-5'].forEach((name) =>
      expect(screen.getByText(name)).toBeInTheDocument()
    )
    expect(screen.queryByText('node-6')).not.toBeInTheDocument()
    expect(screen.getByText('and 2 more nodes: see the node table')).toBeInTheDocument()
    expect(screen.queryByText(/node-starting|node-maintenance|node-removing/)).not.toBeInTheDocument()
  })

  it('does not point to the node table while the metrics socket is down', () => {
    mockCluster({
      nodeSummary: nodeSummaryOf(
        ['node-1', 'node-2', 'node-3', 'node-4', 'node-5', 'node-6', 'node-7'].map((name) =>
          notReadyNode(name, 'NOT_READY')
        )
      ),
    })
    jest
      .mocked(useClusterSocketState)
      .mockImplementation(({ socket }) =>
        socket === 'status'
          ? { isLive: true, lastFrameAt: minutesAgo(1) }
          : { isLive: false, lastFrameAt: minutesAgo(5) }
      )

    renderWithProviders(<ClusterNodesNotReadyCallout />)

    expect(screen.getByText('7 nodes not ready')).toBeInTheDocument()
    expect(screen.getByText(/^and 2 more nodes$/)).toBeInTheDocument()
    expect(screen.queryByText(/see the node table/)).not.toBeInTheDocument()
  })

  it('says "1 node" for a single node', () => {
    mockCluster({ nodeSummary: nodeSummaryOf([notReadyNode('node-b', 'NOT_READY')]) })

    renderWithProviders(<ClusterNodesNotReadyCallout />)

    expect(screen.getByText('1 node not ready')).toBeInTheDocument()
  })

  it('shows nothing when only starting, in-maintenance and being-removed nodes are not ready', () => {
    mockCluster({
      nodeSummary: nodeSummaryOf([
        notReadyNode('node-starting', 'STARTING', null),
        notReadyNode('node-maintenance', 'MAINTENANCE'),
        notReadyNode('node-removing', 'REMOVING'),
      ]),
    })

    const { container } = renderWithProviders(<ClusterNodesNotReadyCallout />)

    expect(container).toBeEmptyDOMElement()
  })

  it('shows nothing while the node status is unknown', () => {
    mockCluster({ nodeSummary: nodeSummaryOf([notReadyNode('node-b', 'NOT_READY')]), isLive: false })

    const { container } = renderWithProviders(<ClusterNodesNotReadyCallout />)

    expect(container).toBeEmptyDOMElement()
  })

  it('shows nothing when the status socket cannot find the agent, even with live metrics listing nodes not ready', () => {
    jest
      .mocked(useClusterRunningStatus)
      .mockReturnValue({ data: 'NotFound' } as unknown as ReturnType<typeof useClusterRunningStatus>)
    jest.mocked(useClusterMetrics).mockReturnValue({
      data: {
        nodes: [
          {
            name: 'node-b',
            created_at: minutesAgo(600),
            taints: [],
            conditions: [{ type: 'Ready', status: 'Unknown', last_transition_time: minutesAgo(40) }],
          },
        ],
      },
    } as unknown as ReturnType<typeof useClusterMetrics>)
    jest
      .mocked(useClusterSocketState)
      .mockImplementation(({ socket }) =>
        socket === 'status'
          ? { isLive: false, lastFrameAt: minutesAgo(5) }
          : { isLive: true, lastFrameAt: minutesAgo(1) }
      )

    const { container } = renderWithProviders(<ClusterNodesNotReadyCallout />)

    expect(container).toBeEmptyDOMElement()
  })

  it('names the nodes not ready from the raw conditions without a node summary', () => {
    jest.mocked(useClusterRunningStatus).mockReturnValue({
      data: { computed_status: { node_warnings: {} } },
    } as unknown as ReturnType<typeof useClusterRunningStatus>)
    jest.mocked(useClusterMetrics).mockReturnValue({
      data: {
        nodes: [
          {
            name: 'node-b',
            created_at: minutesAgo(600),
            taints: [],
            conditions: [{ type: 'Ready', status: 'Unknown', last_transition_time: minutesAgo(40) }],
          },
        ],
      },
    } as unknown as ReturnType<typeof useClusterMetrics>)
    jest.mocked(useClusterSocketState).mockReturnValue({ isLive: true, lastFrameAt: minutesAgo(1) })

    renderWithProviders(<ClusterNodesNotReadyCallout />)

    expect(screen.getByText('1 node not ready')).toBeInTheDocument()
    expect(screen.getByText('node-b').parentElement).toHaveTextContent('node-b: not ready for 40 minutes')
  })
})
