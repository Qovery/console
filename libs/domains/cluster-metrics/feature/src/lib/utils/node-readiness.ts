import { type ClusterNodeDto } from 'qovery-ws-typescript-axios'

const STARTING_PERIOD_MS = 10 * 60_000
const LONG_NOT_READY_PERIOD_MS = 30 * 60_000
const REMOVAL_TAINT_KEYS = [
  'ToBeDeletedByClusterAutoscaler',
  'karpenter.sh/disrupted',
  'aws-node-termination-handler/spot-itn',
  'cloud.google.com/impending-node-termination',
]

export type NodeNotReadyState = 'NOT_READY' | 'STARTING' | 'MAINTENANCE' | 'REMOVING'
export type NodeReadinessState = 'READY' | NodeNotReadyState

// `computed_status.node_summary` of the cluster status socket, not in the ws client yet
export interface ClusterNodeSummary {
  ready: number
  total: number
  starting: number
  maintenance: number
  removing: number
  not_ready: {
    name: string
    state: NodeNotReadyState
    ready_status: 'FALSE' | 'UNKNOWN' | 'ABSENT'
    not_ready_since: number | null
    node_pool_name: string | null
  }[]
}

export type NodeReadinessOfNode =
  | { state: 'READY' | 'REMOVING'; isReady: true; notReadySince?: undefined }
  | { state: NodeNotReadyState; isReady: false; notReadySince?: number }

export interface NotReadyNode {
  name: string
  state: NodeNotReadyState
  notReadySince?: number
}

export interface NodeReadiness {
  ready: number
  /** Nodes being removed are left out */
  total: number
  starting: number
  maintenance: number
  removing: number
  /** Every node whose Ready condition isn't True, being removed included, sorted by name */
  notReady: NotReadyNode[]
  stateOf: (node: ClusterNodeDto) => NodeReadinessOfNode
}

export function getNodeSummary(runningStatus: unknown): ClusterNodeSummary | undefined {
  if (typeof runningStatus !== 'object' || runningStatus === null) return undefined
  const { computed_status } = runningStatus as { computed_status?: { node_summary?: ClusterNodeSummary | null } }
  return computed_status?.node_summary ?? undefined
}

function isBeingRemoved(node: ClusterNodeDto) {
  return node.taints?.some((taint) => REMOVAL_TAINT_KEYS.includes(taint.key)) ?? false
}

// Same rule as the gateway's node summary; the metrics have no deletion date, so removal is read from taints only
export function classifyNode(node: ClusterNodeDto, now: number): NodeReadinessOfNode {
  const readyCondition = node.conditions?.find((condition) => condition.type === 'Ready')
  if (readyCondition?.status === 'True') {
    return { state: isBeingRemoved(node) ? 'REMOVING' : 'READY', isReady: true }
  }

  const notReadySince = readyCondition?.last_transition_time || undefined
  const isLongNotReady = notReadySince !== undefined && now - notReadySince >= LONG_NOT_READY_PERIOD_MS
  const isCreatedRecently = now - new Date(node.created_at).getTime() < STARTING_PERIOD_MS

  const state = ((): NodeNotReadyState => {
    if (isBeingRemoved(node)) return isLongNotReady ? 'NOT_READY' : 'REMOVING'
    if (node.unschedulable && !isLongNotReady) return 'MAINTENANCE'
    if (!readyCondition || isCreatedRecently) return 'STARTING'
    return 'NOT_READY'
  })()

  return { state, isReady: false, notReadySince }
}

function byName(a: NotReadyNode, b: NotReadyNode) {
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0
}

function fromNodeSummary(summary: ClusterNodeSummary): NodeReadiness {
  const notReady = summary.not_ready.map(
    ({ name, state, not_ready_since }): NotReadyNode => ({ name, state, notReadySince: not_ready_since ?? undefined })
  )
  const notReadyByName = new Map(notReady.map((node) => [node.name, node]))

  return {
    ready: summary.ready,
    total: summary.total,
    starting: summary.starting,
    maintenance: summary.maintenance,
    removing: summary.removing,
    notReady,
    stateOf(node) {
      const notReadyNode = notReadyByName.get(node.name)
      if (notReadyNode) {
        return { state: notReadyNode.state, isReady: false, notReadySince: notReadyNode.notReadySince }
      }
      // The summary lists only nodes that aren't ready: a ready node being removed is told by its taints
      return { state: isBeingRemoved(node) ? 'REMOVING' : 'READY', isReady: true }
    },
  }
}

function fromNodes(nodes: ClusterNodeDto[], now: number): NodeReadiness {
  const readinessByName = new Map(nodes.map((node) => [node.name, classifyNode(node, now)]))
  const readiness = [...readinessByName.values()]
  const countOf = (state: NodeReadinessState) => readiness.filter((node) => node.state === state).length

  return {
    ready: countOf('READY'),
    total: readiness.length - countOf('REMOVING'),
    starting: countOf('STARTING'),
    maintenance: countOf('MAINTENANCE'),
    removing: countOf('REMOVING'),
    notReady: [...readinessByName]
      .flatMap(([name, readiness]): NotReadyNode[] =>
        readiness.isReady ? [] : [{ name, state: readiness.state, notReadySince: readiness.notReadySince }]
      )
      .sort(byName),
    stateOf: (node) => readinessByName.get(node.name) ?? classifyNode(node, now),
  }
}

export function getNodeReadiness({
  nodeSummary,
  nodes,
  now = Date.now(),
}: {
  nodeSummary?: ClusterNodeSummary
  nodes?: ClusterNodeDto[]
  now?: number
}): NodeReadiness | undefined {
  if (nodeSummary) return fromNodeSummary(nodeSummary)
  if (nodes) return fromNodes(nodes, now)
  return undefined
}
