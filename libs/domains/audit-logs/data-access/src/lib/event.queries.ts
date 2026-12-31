import { useQuery } from '@tanstack/react-query'
import {
  OrganizationEventApi,
  type OrganizationEventResponseList,
  type OrganizationEventTargetResponseList,
  OrganizationMainCallsApi,
  ProjectsApi,
} from 'qovery-typescript-axios'
import {
  type OrganizationEventOrigin,
  type OrganizationEventSubTargetType,
  type OrganizationEventTargetType,
  type OrganizationEventType,
} from 'qovery-typescript-axios/api'
import { match } from 'ts-pattern'
import { toastError } from '@qovery/shared/ui'

const eventsApi = new OrganizationEventApi()
const organizationApi = new OrganizationMainCallsApi()
const projectsApi = new ProjectsApi()

export interface EventQueryParams {
  pageSize?: number | null
  fromTimestamp?: string | null
  toTimestamp?: string | null
  eventType?: OrganizationEventType | null
  targetType?: OrganizationEventTargetType | null
  targetId?: string | null
  subTargetType?: OrganizationEventSubTargetType | null
  triggeredBy?: string | null
  origin?: OrganizationEventOrigin | null
  continueToken?: string | null
  stepBackToken?: string | null
  projectId?: string | null
  environmentId?: string | null
}

export type AuditLogsScope =
  | { type: 'organization' }
  | { type: 'project'; projectId: string }
  | { type: 'environment'; projectId: string; environmentId: string }
  | { type: 'service'; projectId: string; environmentId: string; serviceId: string }

export interface AuditLogsScopeQueryParams {
  projectId?: string
  environmentId?: string
  targetId?: string
  targetType?: OrganizationEventTargetType
}

/**
 * The query params that pin the events to the scope. Spread them last: they override any search param.
 * The service scope pins its target by id alone and clears any `targetType`.
 */
export function getAuditLogsScopeQueryParams(scope: AuditLogsScope): AuditLogsScopeQueryParams {
  return match(scope)
    .with({ type: 'organization' }, () => ({}))
    .with({ type: 'project' }, ({ projectId }) => ({ projectId }))
    .with({ type: 'environment' }, ({ projectId, environmentId }) => ({ projectId, environmentId }))
    .with({ type: 'service' }, ({ projectId, environmentId, serviceId }) => ({
      projectId,
      environmentId,
      targetId: serviceId,
      targetType: undefined,
    }))
    .exhaustive()
}

export interface FetchEventsOptions {
  toastOnError?: boolean
}

export const useFetchEvents = (
  organizationId: string,
  queryParams: EventQueryParams,
  { toastOnError = true }: FetchEventsOptions = {}
) => {
  queryParams.continueToken ??= undefined
  queryParams.stepBackToken ??= undefined
  queryParams.eventType ??= undefined
  queryParams.targetType ??= undefined
  queryParams.subTargetType ??= undefined
  queryParams.triggeredBy ??= undefined
  queryParams.origin ??= undefined
  queryParams.projectId ??= undefined
  queryParams.environmentId ??= undefined
  const {
    pageSize,
    eventType,
    subTargetType,
    targetId,
    targetType,
    origin,
    triggeredBy,
    toTimestamp,
    fromTimestamp,
    continueToken,
    stepBackToken,
    projectId,
    environmentId,
  } = queryParams
  return useQuery<OrganizationEventResponseList, Error>(
    ['organization', organizationId, 'events', queryParams],
    async () => {
      const response = await eventsApi.getOrganizationEvents(
        organizationId,
        pageSize,
        fromTimestamp,
        toTimestamp,
        continueToken,
        stepBackToken,
        eventType,
        targetType,
        targetId,
        subTargetType,
        triggeredBy,
        origin,
        projectId,
        environmentId
      )
      return response.data
    },
    {
      onError: (err) => {
        if (toastOnError) toastError(err)
      },
    }
  )
}

export const useFetchEventTargets = (organizationId: string, queryParams: EventQueryParams, enabled?: boolean) => {
  queryParams.eventType ??= undefined
  queryParams.targetType ??= undefined
  queryParams.triggeredBy ??= undefined
  queryParams.origin ??= undefined
  queryParams.projectId ??= undefined
  queryParams.environmentId ??= undefined
  const { eventType, targetType, origin, triggeredBy, toTimestamp, fromTimestamp, projectId, environmentId } =
    queryParams

  return useQuery<OrganizationEventTargetResponseList, Error>(
    ['organization', organizationId, 'events-targets', queryParams],
    async () => {
      const response = await eventsApi.getOrganizationEventTargets(
        organizationId,
        fromTimestamp,
        toTimestamp,
        eventType,
        targetType,
        triggeredBy,
        origin,
        projectId,
        environmentId
      )
      return response.data
    },
    {
      onError: (err) => toastError(err),
      enabled: enabled,
    }
  )
}

export interface ValidTargetIds {
  services: Set<string>
  projects: Set<string>
  environments: Set<string>
}

export const useFetchValidTargetIds = (organizationId: string) => {
  return useQuery<ValidTargetIds, Error>(
    ['organization', organizationId, 'valid-target-ids'],
    async () => {
      // Fetch all services
      const servicesResponse = await organizationApi.listServicesByOrganizationId(organizationId)
      const services = servicesResponse.data.results || []

      // Fetch all projects
      const projectsResponse = await projectsApi.listProject(organizationId)
      const projects = projectsResponse.data.results || []

      // Fetch all environments for each project
      const environmentsResponse = await organizationApi.listEnvironmentsByOrganizationId(organizationId)
      const environments = environmentsResponse.data.results || []

      const validTargetIds: ValidTargetIds = {
        services: new Set(services.map((service) => service.id).filter((id): id is string => !!id)),
        projects: new Set(projects.map((project) => project.id).filter((id): id is string => !!id)),
        environments: new Set(environments.map((env) => env.id).filter((id): id is string => !!id)),
      }

      return validTargetIds
    },
    {
      refetchInterval: 60000, // Refetch every 60 seconds
      staleTime: 60000, // Consider data stale after 60 seconds
      onError: (err) => toastError(err),
    }
  )
}
