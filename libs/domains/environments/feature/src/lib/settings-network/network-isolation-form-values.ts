import {
  type CreateEnvironmentModeEnum,
  type Environment,
  type EnvironmentEditRequest,
  type EnvironmentNetworkIsolationOpenPort,
  type EnvironmentNetworkIsolationPortProtocolEnum,
} from 'qovery-typescript-axios'

export const MAX_OPEN_PORTS = 10

export const NETWORK_ISOLATION_SUPPORTED_CLUSTERS =
  'managed AWS (EKS), Azure (AKS), Google Cloud (GKE) and Scaleway (Kapsule) clusters'

export interface OpenPortDraft {
  service_id: string
  port: string
  protocol: EnvironmentNetworkIsolationPortProtocolEnum
}

export interface NetworkIsolationFormValues {
  isolated: boolean
  openPorts: OpenPortDraft[]
}

export function toNetworkIsolationFormValues(environment: Environment): NetworkIsolationFormValues {
  return {
    isolated: Boolean(environment.isolated),
    openPorts: (environment.isolation_open_ports ?? []).map(({ service_id, port, protocol }) => ({
      service_id,
      port: String(port),
      protocol,
    })),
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
