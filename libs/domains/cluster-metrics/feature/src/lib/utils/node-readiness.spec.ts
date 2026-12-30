import { type ClusterNodeDto } from 'qovery-ws-typescript-axios'
import { type ClusterNodeSummary, classifyNode, getNodeReadiness, getNodeSummary } from './node-readiness'

const NOW = new Date('2026-12-29T14:14:00Z').getTime()
const minutesAgo = (minutes: number) => NOW - minutes * 60_000

function node({
  name,
  ready,
  readySince = minutesAgo(600),
  createdAt = minutesAgo(600),
  unschedulable = false,
  taints = [],
}: {
  name: string
  ready?: 'True' | 'False' | 'Unknown'
  readySince?: number
  createdAt?: number
  unschedulable?: boolean
  taints?: string[]
}) {
  return {
    name,
    created_at: createdAt,
    unschedulable,
    taints: taints.map((key) => ({ key, value: '', effect: 'NoSchedule' })),
    conditions: ready ? [{ type: 'Ready', status: ready, last_transition_time: readySince }] : [],
    labels: {},
  } as unknown as ClusterNodeDto
}

describe('classifyNode', () => {
  it('reads a node with Ready=True as ready, cordoned or not', () => {
    expect(classifyNode(node({ name: 'a', ready: 'True' }), NOW)).toEqual({ state: 'READY', isReady: true })
    expect(classifyNode(node({ name: 'a', ready: 'True', unschedulable: true }), NOW).state).toBe('READY')
  })

  it.each(['False', 'Unknown'] as const)('reads Ready=%s as not ready since its last transition', (ready) => {
    expect(classifyNode(node({ name: 'a', ready, readySince: minutesAgo(12) }), NOW)).toEqual({
      state: 'NOT_READY',
      isReady: false,
      notReadySince: minutesAgo(12),
    })
  })

  it('reads a node without a Ready condition as starting, with no since', () => {
    expect(classifyNode(node({ name: 'a' }), NOW)).toEqual({
      state: 'STARTING',
      isReady: false,
      notReadySince: undefined,
    })
  })

  it('reads a node created less than 10 minutes ago that is not ready as starting', () => {
    expect(classifyNode(node({ name: 'a', ready: 'False', createdAt: minutesAgo(9) }), NOW).state).toBe('STARTING')
    expect(classifyNode(node({ name: 'a', ready: 'False', createdAt: minutesAgo(10) }), NOW).state).toBe('NOT_READY')
  })

  it('reads a cordoned node not ready for less than 30 minutes as in maintenance, then as not ready', () => {
    const cordoned = { name: 'a', ready: 'Unknown', unschedulable: true } as const
    expect(classifyNode(node({ ...cordoned, readySince: minutesAgo(29) }), NOW).state).toBe('MAINTENANCE')
    expect(classifyNode(node({ ...cordoned, readySince: minutesAgo(30) }), NOW).state).toBe('NOT_READY')
  })

  it.each([
    'ToBeDeletedByClusterAutoscaler',
    'karpenter.sh/disrupted',
    'aws-node-termination-handler/spot-itn',
    'cloud.google.com/impending-node-termination',
  ])('reads a node with the %s taint as removing, ready or not', (taint) => {
    expect(classifyNode(node({ name: 'a', ready: 'True', taints: [taint] }), NOW)).toEqual({
      state: 'REMOVING',
      isReady: true,
    })
    expect(classifyNode(node({ name: 'a', ready: 'False', readySince: minutesAgo(5), taints: [taint] }), NOW)).toEqual({
      state: 'REMOVING',
      isReady: false,
      notReadySince: minutesAgo(5),
    })
  })

  it('reads a node being removed and not ready for 30 minutes or more as not ready', () => {
    const removed = node({
      name: 'a',
      ready: 'False',
      readySince: minutesAgo(30),
      taints: ['ToBeDeletedByClusterAutoscaler'],
    })
    expect(classifyNode(removed, NOW).state).toBe('NOT_READY')
  })

  it('never reads an unschedulable node as removing', () => {
    expect(classifyNode(node({ name: 'a', unschedulable: true }), NOW).state).toBe('MAINTENANCE')
  })
})

describe('getNodeReadiness', () => {
  it('returns nothing without a node summary or nodes', () => {
    expect(getNodeReadiness({})).toBeUndefined()
  })

  describe('from the raw conditions, without a node summary', () => {
    const nodes = [
      node({ name: 'node-a', ready: 'True' }),
      node({ name: 'node-f', ready: 'True', unschedulable: true }),
      node({ name: 'node-b', ready: 'False', readySince: minutesAgo(12) }),
      node({ name: 'node-c' }),
      node({ name: 'node-d', ready: 'Unknown', readySince: minutesAgo(4), unschedulable: true }),
      node({ name: 'node-e', ready: 'False', readySince: minutesAgo(1), taints: ['karpenter.sh/disrupted'] }),
      node({ name: 'node-g', ready: 'True', taints: ['ToBeDeletedByClusterAutoscaler'] }),
    ]

    it('counts the nodes by state and leaves the nodes being removed out of the total', () => {
      const readiness = getNodeReadiness({ nodes, now: NOW })

      expect(readiness).toMatchObject({ ready: 2, total: 5, starting: 1, maintenance: 1, removing: 2 })
    })

    it('lists every node that is not ready by name, being removed included', () => {
      const readiness = getNodeReadiness({ nodes, now: NOW })

      expect(readiness?.notReady).toEqual([
        { name: 'node-b', state: 'NOT_READY', notReadySince: minutesAgo(12) },
        { name: 'node-c', state: 'STARTING', notReadySince: undefined },
        { name: 'node-d', state: 'MAINTENANCE', notReadySince: minutesAgo(4) },
        { name: 'node-e', state: 'REMOVING', notReadySince: minutesAgo(1) },
      ])
    })

    it('gives the state of each node', () => {
      const readiness = getNodeReadiness({ nodes, now: NOW })

      expect(nodes.map((node) => readiness?.stateOf(node).state)).toEqual([
        'READY',
        'READY',
        'NOT_READY',
        'STARTING',
        'MAINTENANCE',
        'REMOVING',
        'REMOVING',
      ])
    })

    it('counts no node when the cluster reports none', () => {
      expect(getNodeReadiness({ nodes: [], now: NOW })).toMatchObject({ ready: 0, total: 0, notReady: [] })
    })
  })

  describe('from the node summary of the cluster status', () => {
    const nodeSummary: ClusterNodeSummary = {
      ready: 1,
      total: 4,
      starting: 1,
      maintenance: 1,
      removing: 1,
      not_ready: [
        {
          name: 'node-b',
          state: 'NOT_READY',
          ready_status: 'FALSE',
          not_ready_since: 1799997600000,
          node_pool_name: null,
        },
        { name: 'node-c', state: 'STARTING', ready_status: 'ABSENT', not_ready_since: null, node_pool_name: null },
      ],
    }

    it('takes the counts and the nodes that are not ready from the summary, not from the conditions', () => {
      const readiness = getNodeReadiness({ nodeSummary, nodes: [node({ name: 'node-b', ready: 'True' })], now: NOW })

      expect(readiness).toMatchObject({ ready: 1, total: 4, starting: 1, maintenance: 1, removing: 1 })
      expect(readiness?.notReady).toEqual([
        { name: 'node-b', state: 'NOT_READY', notReadySince: 1799997600000 },
        { name: 'node-c', state: 'STARTING', notReadySince: undefined },
      ])
      expect(readiness?.stateOf(node({ name: 'node-b', ready: 'True' }))).toEqual({
        state: 'NOT_READY',
        isReady: false,
        notReadySince: 1799997600000,
      })
    })

    it('reads a node the summary does not list from its own conditions, ready, removing or not ready', () => {
      const readiness = getNodeReadiness({ nodeSummary, now: NOW })

      expect(readiness?.stateOf(node({ name: 'node-a', ready: 'True' }))).toEqual({ state: 'READY', isReady: true })
      expect(readiness?.stateOf(node({ name: 'node-a', ready: 'False', readySince: minutesAgo(12) }))).toEqual({
        state: 'NOT_READY',
        isReady: false,
        notReadySince: minutesAgo(12),
      })
      expect(readiness?.stateOf(node({ name: 'node-e', ready: 'True', taints: ['karpenter.sh/disrupted'] }))).toEqual({
        state: 'REMOVING',
        isReady: true,
      })
    })
  })
})

describe('getNodeSummary', () => {
  it('reads the node summary of a cluster status', () => {
    const nodeSummary = { ready: 0, total: 0, starting: 0, maintenance: 0, removing: 0, not_ready: [] }

    expect(getNodeSummary({ computed_status: { node_summary: nodeSummary } })).toBe(nodeSummary)
  })

  it.each([
    ['an older gateway', { computed_status: { global_status: 'RUNNING' } }],
    ['a missing agent', 'NotFound'],
    ['no status yet', undefined],
  ])('returns nothing for %s', (_, runningStatus) => {
    expect(getNodeSummary(runningStatus)).toBeUndefined()
  })
})
