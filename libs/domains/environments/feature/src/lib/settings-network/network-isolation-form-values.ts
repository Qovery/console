import {
  type AllowedTrafficSourceRequest,
  type CreateEnvironmentModeEnum,
  type Environment,
  type EnvironmentAllowedTrafficSourcesRequest,
  type EnvironmentEditRequest,
  type EnvironmentNetworkIsolationOpenPort,
  type EnvironmentNetworkIsolationPortProtocolEnum,
} from 'qovery-typescript-axios'

export const MAX_OPEN_PORTS = 10

export const MAX_ALLOWED_TRAFFIC_SOURCES = 50

export const NETWORK_ISOLATION_SUPPORTED_CLUSTERS =
  'managed AWS (EKS), Azure (AKS), Google Cloud (GKE) and Scaleway (Kapsule) clusters'

export interface OpenPortDraft {
  service_id: string
  port: string
  protocol: EnvironmentNetworkIsolationPortProtocolEnum
}

/** What the person changed on the loaded list: the list itself stays the server's, read again before each save. */
export interface AllowedTrafficSourcesDraft {
  added: AllowedTrafficSourceRequest[]
  removed: AllowedTrafficSourceRequest[]
}

export interface NetworkIsolationFormValues {
  isolated: boolean
  openPorts: OpenPortDraft[]
  sources: AllowedTrafficSourcesDraft
}

export const EMPTY_SOURCES_DRAFT: AllowedTrafficSourcesDraft = { added: [], removed: [] }

export function toNetworkIsolationFormValues(environment: Environment): NetworkIsolationFormValues {
  return {
    isolated: Boolean(environment.isolated),
    openPorts: (environment.isolation_open_ports ?? []).map(({ service_id, port, protocol }) => ({
      service_id,
      port: String(port),
      protocol,
    })),
    sources: EMPTY_SOURCES_DRAFT,
  }
}

export const allowedTrafficSourceKey = ({ kind, id }: AllowedTrafficSourceRequest) => `${kind}:${id}`

export const isSameAllowedTrafficSource = (a: AllowedTrafficSourceRequest, b: AllowedTrafficSourceRequest) =>
  a.kind === b.kind && a.id === b.id

const includesSource = (sources: AllowedTrafficSourceRequest[], source: AllowedTrafficSourceRequest) =>
  sources.some((other) => isSameAllowedTrafficSource(other, source))

export const isSourcesDraftDirty = ({ added, removed }: AllowedTrafficSourcesDraft) =>
  added.length > 0 || removed.length > 0

/**
 * `loaded` is the list on screen. Picking an entry removed earlier brings its saved row back; when a refetch dropped
 * it from the list meanwhile, it is added again instead.
 */
export function addAllowedTrafficSource(
  draft: AllowedTrafficSourcesDraft,
  source: AllowedTrafficSourceRequest,
  loaded: AllowedTrafficSourceRequest[]
): AllowedTrafficSourcesDraft {
  const removed = draft.removed.filter((other) => !isSameAllowedTrafficSource(other, source))
  if (includesSource(loaded, source) || includesSource(draft.added, source)) return { ...draft, removed }
  return { removed, added: [...draft.added, { kind: source.kind, id: source.id }] }
}

/** `loaded` is the list on screen: a refetch can bring in an entry the draft adds, which must then go too. */
export function removeAllowedTrafficSource(
  draft: AllowedTrafficSourcesDraft,
  source: AllowedTrafficSourceRequest,
  loaded: AllowedTrafficSourceRequest[]
): AllowedTrafficSourcesDraft {
  const added = draft.added.filter((other) => !isSameAllowedTrafficSource(other, source))
  const isSaved = includesSource(loaded, source) || added.length === draft.added.length
  if (!isSaved) return { ...draft, added }
  return {
    added,
    removed: includesSource(draft.removed, source)
      ? draft.removed
      : [...draft.removed, { kind: source.kind, id: source.id }],
  }
}

/**
 * The PUT replaces the whole list, so the draft's adds and removes go on `current`, a read made right before it:
 * entries another session saved meanwhile, and entries the caller can't view, stay unless the person removed them.
 * Each entry goes once: the API counts its 50 limit before it removes duplicates.
 */
export function buildAllowedTrafficSourcesPayload({
  current,
  draft,
}: {
  current: AllowedTrafficSourceRequest[]
  draft: AllowedTrafficSourcesDraft
}): EnvironmentAllowedTrafficSourcesRequest {
  const sources = [...current.filter((source) => !includesSource(draft.removed, source)), ...draft.added]
  return {
    sources: sources
      .filter((source, index) => sources.findIndex((other) => isSameAllowedTrafficSource(other, source)) === index)
      .map(({ kind, id }) => ({ kind, id })),
  }
}

const toOpenPort = ({ service_id, port, protocol }: OpenPortDraft): EnvironmentNetworkIsolationOpenPort => ({
  service_id,
  port: Number(port),
  protocol,
})

const isSameOpenPort = (a: OpenPortDraft, b: OpenPortDraft) =>
  a.service_id === b.service_id && Number(a.port) === Number(b.port) && a.protocol === b.protocol

export function areSameOpenPorts(a: OpenPortDraft[], b: OpenPortDraft[]) {
  return a.length === b.length && a.every((openPort, index) => isSameOpenPort(openPort, b[index]))
}

export function isValidPort(value: string) {
  return /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 65535
}

export function isDuplicateOpenPort(openPorts: OpenPortDraft[], index: number) {
  const openPort = openPorts[index]
  if (!openPort?.service_id || !isValidPort(openPort.port)) return false
  return openPorts.slice(0, index).some((other) => isSameOpenPort(other, openPort))
}

export function isTurningIsolationOff(loaded: NetworkIsolationFormValues, draft: NetworkIsolationFormValues) {
  return loaded.isolated && !draft.isolated
}

export function hasNetworkIsolationEditChanges(loaded: NetworkIsolationFormValues, draft: NetworkIsolationFormValues) {
  return draft.isolated !== loaded.isolated || (draft.isolated && !areSameOpenPorts(draft.openPorts, loaded.openPorts))
}

/**
 * `name` and `mode` come from `current`, a read made right before the PUT: q-core needs `name`, and reads a missing
 * `mode` as DEVELOPMENT. The isolation fields go out only when the draft changed them, so an absent field keeps
 * the stored value.
 */
export function buildNetworkIsolationEditPayload({
  current,
  loaded,
  draft,
}: {
  current: Environment
  loaded: NetworkIsolationFormValues
  draft: NetworkIsolationFormValues
}): EnvironmentEditRequest {
  const payload: EnvironmentEditRequest = {
    name: current.name,
    // q-core accepts PREVIEW here, the client's request enum lacks it
    mode: current.mode as CreateEnvironmentModeEnum,
  }

  if (draft.isolated !== loaded.isolated) {
    payload.isolated = draft.isolated
  }

  if (draft.isolated && !areSameOpenPorts(draft.openPorts, loaded.openPorts)) {
    payload.isolation_open_ports = draft.openPorts.map(toOpenPort)
  }

  return payload
}
