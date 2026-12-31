import {
  type OrganizationEventResponse,
  OrganizationEventTargetType,
  OrganizationEventType,
} from 'qovery-typescript-axios'
import { getEventRowId, isEventResultNegative } from './event-display'
import { getTargetTypeLabel } from './target-type-selection-utils'

export const GROUP_MAX_GAP_MS = 10 * 60 * 1000
export const GROUP_MIN_SIZE = 3

// Not the lib's SERVICE_TARGET_TYPES: only the six deployable kinds fold together; an agentic workflow keeps its own class.
const GROUPED_SERVICE_TARGET_TYPES = new Set<string>([
  OrganizationEventTargetType.APPLICATION,
  OrganizationEventTargetType.CONTAINER,
  OrganizationEventTargetType.JOB,
  OrganizationEventTargetType.HELM,
  OrganizationEventTargetType.TERRAFORM,
  OrganizationEventTargetType.DATABASE,
])

// Each record already counts an hour of requests: they never fold and always end a stretch.
const IP_ALLOWLIST_EVENT_TYPES = new Set<string>([
  OrganizationEventType.IP_ALLOWLIST_REFUSED,
  OrganizationEventType.IP_ALLOWLIST_WOULD_REFUSE,
])

export interface AuditEventGroupTarget {
  key: string
  name: string
  // The name, with the environment when another target of the group has the same name.
  label: string
  projectName?: string
  environmentName?: string
}

export interface AuditEventGroupSummary {
  count: number
  oldestTimestamp?: string
  newestTimestamp?: string
  // Distinct targets, in order of first appearance.
  targets: AuditEventGroupTarget[]
  targetTypeLabels: string[]
  // Set only when every event of the group shares the value.
  userAgent?: string
  projectName?: string
  environmentName?: string
}

export type AuditEventRow =
  | { kind: 'event'; id: string; event: OrganizationEventResponse }
  | {
      kind: 'group'
      id: string
      // Row ids of the members, in the order of `events`.
      memberIds: string[]
      events: OrganizationEventResponse[]
      summary: AuditEventGroupSummary
    }

interface IndexedEvent {
  id: string
  event: OrganizationEventResponse
  time: number
}

const getTargetClass = (targetType?: string) =>
  targetType && GROUPED_SERVICE_TARGET_TYPES.has(targetType) ? 'SERVICE' : targetType ?? ''

const getActorKey = ({ triggered_by, origin }: OrganizationEventResponse) => JSON.stringify([triggered_by, origin])

export const getAuditEventGroupKey = (event: OrganizationEventResponse) =>
  JSON.stringify([
    event.event_type,
    event.sub_target_type,
    getTargetClass(event.target_type),
    event.triggered_by,
    event.origin,
  ])

const isIpAllowlistEvent = (event: OrganizationEventResponse) => IP_ALLOWLIST_EVENT_TYPES.has(event.event_type ?? '')

// A missing or unreadable timestamp is never close to anything.
const isWithinGap = (a: IndexedEvent, b: IndexedEvent) => Math.abs(a.time - b.time) <= GROUP_MAX_GAP_MS

const continuesStretch = (stretch: IndexedEvent[], next: IndexedEvent) => {
  const first = stretch[0].event
  const previous = stretch[stretch.length - 1]
  return (
    !isIpAllowlistEvent(first) &&
    !isIpAllowlistEvent(next.event) &&
    getActorKey(first) === getActorKey(next.event) &&
    isEventResultNegative(first.event_type) === isEventResultNegative(next.event.event_type) &&
    isWithinGap(previous, next)
  )
}

const splitIntoStretches = (events: IndexedEvent[]) => {
  const stretches: IndexedEvent[][] = []
  for (const event of events) {
    const current = stretches[stretches.length - 1]
    if (current && continuesStretch(current, event)) {
      current.push(event)
    } else {
      stretches.push([event])
    }
  }
  return stretches
}

const sharedValue = (values: Array<string | null | undefined>) => {
  const [first] = values
  return first && values.every((value) => value === first) ? first : undefined
}

const summarizeTargets = (events: OrganizationEventResponse[]): AuditEventGroupTarget[] => {
  const targets = new Map<string, Omit<AuditEventGroupTarget, 'label'>>()
  for (const event of events) {
    const key = event.target_id ?? JSON.stringify([event.target_type, event.target_name])
    if (!targets.has(key)) {
      targets.set(key, {
        key,
        name: event.target_name ?? '',
        projectName: event.project_name,
        environmentName: event.environment_name,
      })
    }
  }
  const distinct = [...targets.values()]
  return distinct.map((target) => {
    const nameIsShared = distinct.some((other) => other !== target && other.name === target.name)
    return {
      ...target,
      label: nameIsShared && target.environmentName ? `${target.name} (${target.environmentName})` : target.name,
    }
  })
}

const summarize = (members: IndexedEvent[]): AuditEventGroupSummary => {
  const events = members.map(({ event }) => event)
  const byTime = [...members].sort((a, b) => a.time - b.time)
  return {
    count: events.length,
    oldestTimestamp: byTime[0]?.event.timestamp,
    newestTimestamp: byTime[byTime.length - 1]?.event.timestamp,
    targets: summarizeTargets(events),
    targetTypeLabels: [...new Set(events.map(({ target_type }) => getTargetTypeLabel(target_type ?? '')))],
    userAgent: sharedValue(events.map(({ user_agent }) => user_agent)),
    projectName: sharedValue(events.map(({ project_name }) => project_name)),
    environmentName: sharedValue(events.map(({ environment_name }) => environment_name)),
  }
}

const toGroupRow = (members: IndexedEvent[]): AuditEventRow => ({
  kind: 'group',
  // Keyed on the oldest member: on newest-first pages a refetch adds members at the top.
  id: `group-${members[members.length - 1].id}`,
  memberIds: members.map(({ id }) => id),
  events: members.map(({ event }) => event),
  summary: summarize(members),
})

// Inside a stretch: members of one key, each within the gap of the previous member.
const groupStretch = (stretch: IndexedEvent[]): AuditEventRow[] => {
  const lastChainByKey = new Map<string, IndexedEvent[]>()
  const chainOf = new Map<IndexedEvent, IndexedEvent[]>()

  for (const event of stretch) {
    const key = getAuditEventGroupKey(event.event)
    const chain = lastChainByKey.get(key)
    if (chain && isWithinGap(chain[chain.length - 1], event)) {
      chain.push(event)
      chainOf.set(event, chain)
    } else {
      const newChain = [event]
      lastChainByKey.set(key, newChain)
      chainOf.set(event, newChain)
    }
  }

  const rows: AuditEventRow[] = []
  for (const event of stretch) {
    const chain = chainOf.get(event) ?? [event]
    if (chain.length < GROUP_MIN_SIZE) {
      rows.push({ kind: 'event', id: event.id, event: event.event })
    } else if (chain[0] === event) {
      rows.push(toGroupRow(chain))
    }
  }
  return rows
}

/**
 * Folds 3 or more similar events of one actor into a group row placed where its first member was.
 * Keeps the page's order: it is never re-sorted, and gaps are absolute, so either order gives the same groups.
 */
export function groupAuditEvents(events: OrganizationEventResponse[]): AuditEventRow[] {
  const indexed = events.map((event, index) => ({
    id: getEventRowId(event, index),
    event,
    time: event.timestamp ? Date.parse(event.timestamp) : NaN,
  }))
  return splitIntoStretches(indexed).flatMap(groupStretch)
}

export const toUngroupedAuditEventRows = (events: OrganizationEventResponse[]): AuditEventRow[] =>
  events.map((event, index) => ({ kind: 'event', id: getEventRowId(event, index), event }))
