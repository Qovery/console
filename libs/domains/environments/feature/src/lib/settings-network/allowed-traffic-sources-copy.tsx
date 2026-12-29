import {
  type AllowedTrafficSourceEnvironmentCandidateResponse,
  type AllowedTrafficSourceErrorResponse,
  type AllowedTrafficSourceKind,
  type AllowedTrafficSourceProjectCandidateResponse,
  AllowedTrafficSourceReasonEnum,
  type AllowedTrafficSourceRemovedResponse,
  type AllowedTrafficSourceResponse,
} from 'qovery-typescript-axios'
import { match } from 'ts-pattern'
import { MAX_ALLOWED_TRAFFIC_SOURCES } from './network-isolation-form-values'

export interface AllowedTrafficSourceStateCopy {
  badgeLabel: string
  badgeColor: 'neutral' | 'green' | 'yellow'
  sentence?: string
}

export const ALLOWED_TRAFFIC_SOURCES_HELP =
  "Environments and projects whose services can open connections to this environment while it's isolated. A project means its environments on this cluster, preview environments excluded; an environment added to the project later gets in at this environment's next deploy or restart. This list only adds sources: public ports and open ports stay reachable as they are."

export const NEW_SOURCE_SENTENCE = 'Applies at the next deploy or restart once saved.'
export const HIDDEN_SOURCE_SUPPORTING_TEXT = 'Kept when you save.'

export const SOURCES_EMPTY_TITLE = 'No allowed traffic sources'
export const SOURCES_EMPTY_DESCRIPTION =
  'Add the environments and projects that must still reach this one before you deploy.'
export const SOURCES_UNAVAILABLE = 'Allowed traffic sources unavailable. Reload the page to try again.'
export const SOURCES_PICKER_LABEL = 'Add an environment or a project'
export const CANDIDATES_UNAVAILABLE = "Environments and projects couldn't be loaded. Reload the page to add one."
export const NO_CANDIDATES = 'No other environment on this cluster and no project you can view.'
export const SOURCES_LIMIT = `At most ${MAX_ALLOWED_TRAFFIC_SOURCES} sources per environment.`

export const SOURCES_ROW_REFUSALS_HEADER = 'Nothing was saved. Fix the sources marked below, then save again.'
export const SOURCES_FORBIDDEN =
  "You can't edit this list: it needs the Manager permission on this environment. Nothing was saved."
export const SOURCES_IP_NOT_ALLOWED =
  "Qovery refused this request because of the IP address it comes from. Nothing was saved, and your changes stay on this page. Try again from an allowed network, or ask an admin of your organization about the token's allowed IP ranges."
export const SOURCES_UNREADABLE_REQUEST =
  "Qovery couldn't read this list. Nothing was saved. Reload the page, then try again."

export const REMOVED_SOURCES_HEADING = 'Removed, but may still connect until the next successful deploy or restart'
export const SOURCES_STATES_STALE =
  "The states below couldn't be refreshed and may be out of date. Reload the page to try again."
export const SOURCES_SAVE_UNCONFIRMED_TITLE = "Couldn't confirm the allowed traffic sources were saved"
export const SOURCES_SAVE_UNCONFIRMED_DESCRIPTION =
  'Qovery may have saved them. The list is read again and your changes stay on this page: saving again is safe.'
export const UNSAVED_LISTS_DISCARDED = 'Your unsaved changes to these lists are discarded.'

const FOLLOWS_ENVIRONMENT_STATUS = "Follows this environment's isolation status, above."
const MAX_REMOVED_NAMES = 5

const APPLIED = { badgeLabel: 'Applied', badgeColor: 'green' } as const
const REDEPLOY_NEEDED = { badgeLabel: 'Redeploy needed', badgeColor: 'yellow' } as const
const NOT_APPLIED = { badgeLabel: 'Not applied', badgeColor: 'neutral' } as const
const UNKNOWN = { badgeLabel: 'Unknown', badgeColor: 'neutral' } as const

const isKnownReason = (reason: string | null) =>
  reason === null || Object.values<string>(AllowedTrafficSourceReasonEnum).includes(reason)

export function getAllowedTrafficSourceStateCopy(source: AllowedTrafficSourceResponse): AllowedTrafficSourceStateCopy {
  const { state, reason, kind, visible } = source

  if (!isKnownReason(reason)) return UNKNOWN

  return match({ state: state as string, reason: reason as string | null })
    .returnType<AllowedTrafficSourceStateCopy>()
    .with({ state: 'APPLIED', reason: null }, () => APPLIED)
    .with({ state: 'PENDING_REDEPLOY', reason: 'CHANGED_SINCE_LAST_DEPLOY' }, () => ({
      ...REDEPLOY_NEEDED,
      sentence: 'Added or changed since the last deploy or restart. Applies at the next one.',
    }))
    .with({ state: 'PENDING_REDEPLOY', reason: 'ENVIRONMENT_STATUS' }, () => ({
      ...REDEPLOY_NEEDED,
      sentence: FOLLOWS_ENVIRONMENT_STATUS,
    }))
    .with({ state: 'NOT_APPLIED', reason: 'ENVIRONMENT_STATUS' }, () => ({
      ...NOT_APPLIED,
      sentence: FOLLOWS_ENVIRONMENT_STATUS,
    }))
    .with({ state: 'UNKNOWN', reason: 'ENVIRONMENT_STATUS' }, () => ({
      ...UNKNOWN,
      sentence: FOLLOWS_ENVIRONMENT_STATUS,
    }))
    .with({ state: 'NOT_APPLIED', reason: 'NOT_ON_CLUSTER' }, () =>
      match({ kind, visible })
        .returnType<AllowedTrafficSourceStateCopy>()
        .with({ visible: false }, () => ({
          ...NOT_APPLIED,
          sentence: "It isn't on this cluster, so it allows nothing.",
        }))
        .with({ kind: 'ENVIRONMENT' }, () => ({
          badgeLabel: 'Not applied',
          badgeColor: 'yellow',
          sentence: source.cluster_name
            ? `This environment runs on cluster ${source.cluster_name}, so it allows nothing here. Remove it.`
            : 'This environment runs on another cluster, so it allows nothing here. Remove it.',
        }))
        .otherwise(() => ({
          ...NOT_APPLIED,
          sentence:
            "This project has no environment on this cluster yet, so it allows nothing. One added later gets in at this environment's next deploy or restart.",
        }))
    )
    .with({ state: 'APPLIED' }, () => APPLIED)
    .with({ state: 'PENDING_REDEPLOY' }, () => REDEPLOY_NEEDED)
    .with({ state: 'NOT_APPLIED' }, () => NOT_APPLIED)
    .otherwise(() => UNKNOWN)
}

const hiddenSourceName = (kind: AllowedTrafficSourceKind) =>
  kind === 'PROJECT' ? "Project you can't view" : "Environment you can't view"

export const getAllowedTrafficSourceName = ({
  kind,
  name,
  visible,
}: Pick<AllowedTrafficSourceResponse, 'kind' | 'name' | 'visible'>) => (visible && name ? name : hiddenSourceName(kind))

export const getRemoveAllowedTrafficSourceLabel = (
  source: Pick<AllowedTrafficSourceResponse, 'kind' | 'name' | 'visible'>
) =>
  source.visible && source.name
    ? `Remove ${source.name}`
    : `Remove this ${source.kind === 'PROJECT' ? 'project' : 'environment'} you can't view`

const projectEnvironmentCount = (count: number) =>
  match(count)
    .with(0, () => 'Project, no environment on this cluster yet')
    .with(1, () => 'Project, 1 environment on this cluster')
    .otherwise(() => `Project, ${count} environments on this cluster`)

const OWN_PROJECT_SUPPORTING_TEXT = "Project, this environment's own: its other environments on this cluster"

export function getAllowedTrafficSourceSupportingText(
  source: AllowedTrafficSourceResponse,
  { ownProjectId }: { ownProjectId?: string }
) {
  if (!source.visible) return HIDDEN_SOURCE_SUPPORTING_TEXT
  if (source.kind === 'ENVIRONMENT') {
    return source.project_name ? `Environment in ${source.project_name}` : 'Environment'
  }
  if (source.id === ownProjectId) return OWN_PROJECT_SUPPORTING_TEXT
  return source.environment_count_on_cluster === null
    ? 'Project'
    : projectEnvironmentCount(source.environment_count_on_cluster)
}

export const getEnvironmentCandidateDescription = ({
  project_name,
}: AllowedTrafficSourceEnvironmentCandidateResponse) => `Environment in ${project_name}`

export const getProjectCandidateDescription = (
  { id, environment_count_on_cluster }: AllowedTrafficSourceProjectCandidateResponse,
  { ownProjectId }: { ownProjectId?: string }
) => (id === ownProjectId ? OWN_PROJECT_SUPPORTING_TEXT : projectEnvironmentCount(environment_count_on_cluster))

/** `message` is written for API users: it shows only for a code this page doesn't know yet. */
export function getAllowedTrafficSourceRefusal(
  { code, message }: Pick<AllowedTrafficSourceErrorResponse, 'code' | 'message'>,
  { clusterName }: { clusterName?: string }
) {
  return match(code as string)
    .with(
      'SOURCE_NOT_FOUND',
      () => "This environment or project doesn't exist, or you can't view it. Remove it and pick another."
    )
    .with('DIFFERENT_CLUSTER', () =>
      clusterName
        ? `This environment runs on another cluster. Only environments on ${clusterName} can be sources.`
        : "This environment runs on another cluster. Only environments on this environment's cluster can be sources."
    )
    .with('SELF_REFERENCE', () => 'This is this environment: its services already reach each other. Remove it.')
    .with(
      'TOO_MANY_SOURCES',
      () => `At most ${MAX_ALLOWED_TRAFFIC_SOURCES} sources per environment. Remove some, then save again.`
    )
    .with(
      'NOT_AVAILABLE_YET',
      () => "Adding sources isn't available yet. Nothing was saved. You can still remove sources."
    )
    .otherwise(() => message)
}

const removedSourceName = ({ kind, name, visible }: AllowedTrafficSourceRemovedResponse) =>
  visible && name
    ? name
    : kind === 'PROJECT'
      ? "a project you can't view or that was deleted"
      : "an environment you can't view or that was deleted"

const joinNames = (names: string[]) =>
  names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

export function getRemovedSourcesDescription(removed: AllowedTrafficSourceRemovedResponse[]) {
  const names = removed.slice(0, MAX_REMOVED_NAMES).map(removedSourceName)
  const more = removed.length - names.length
  const list = more > 0 ? `${names.join(', ')} and ${more} more` : joinNames(names)
  const isOne = removed.length === 1

  const pronoun = isOne ? 'it' : 'them'

  return `${list} ${isOne ? 'is' : 'are'} no longer on the list, but the rules of the last deployment may still let ${pronoun} in. The next successful deploy or restart removes ${pronoun}. On some clusters, connections already open stay up until they close.`
}

const pluralise = (count: number, singular: string, plural: string) => `${count} ${count === 1 ? singular : plural}`

/** The line under a draft toggle turned off. Undefined when both lists are empty. */
export function getKeptListsLine({ openPorts, sources }: { openPorts: number; sources: number }) {
  const parts = [
    openPorts > 0 ? pluralise(openPorts, 'open port', 'open ports') : undefined,
    sources > 0 ? pluralise(sources, 'allowed traffic source', 'allowed traffic sources') : undefined,
  ].filter(Boolean)
  if (parts.length === 0) return undefined
  const isOne = openPorts + sources === 1

  return `${parts.join(' and ')} ${isOne ? 'is kept and applies' : 'are kept and apply'} again when isolation is turned on.`
}
