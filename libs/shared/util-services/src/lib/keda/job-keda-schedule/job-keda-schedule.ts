import {
  type JobKedaScheduleRequest,
  type JobKedaScheduleResponse,
  type JobRequest,
  type KedaJobScalingStrategy,
  type KedaMultipleScalersCalculation,
  type KedaScalerRequest,
  type KedaScalerResponse,
  type KedaTriggerAuthenticationRequest,
} from 'qovery-typescript-axios'
import { match } from 'ts-pattern'
import { type Job } from '@qovery/domains/services/data-access'
import { type ScalerFormData, toScalerConfigPayload } from '../autoscaling-payload/autoscaling-payload'

// Number inputs hold a string once edited, and an empty string once cleared
type NumberField = number | string | null | undefined

/**
 * Form fields of the KEDA settings of a job run by KEDA (a ScaledJob).
 * Optional settings left empty keep KEDA's default.
 */
export interface JobKedaScheduleFields {
  max_replica_count?: NumberField
  min_replica_count?: NumberField
  polling_interval_seconds?: NumberField
  successful_jobs_history_limit?: NumberField
  failed_jobs_history_limit?: NumberField
  // An empty string keeps KEDA's default
  scaling_strategy?: KedaJobScalingStrategy | ''
  multiple_scalers_calculation?: KedaMultipleScalersCalculation | ''
}

// Same bounds and defaults as the API
export const JOB_KEDA_DEFAULT_POLLING_INTERVAL_SECONDS = 30
export const JOB_KEDA_DEFAULT_MAX_REPLICA_COUNT = 1
const MIN_POLLING_INTERVAL_SECONDS = 1
const MAX_POLLING_INTERVAL_SECONDS = 3600

const isEmpty = (value: NumberField): value is null | undefined | '' =>
  value === undefined || value === null || value === ''

const toOptionalNumber = (value: NumberField) => (isEmpty(value) ? null : Number(value))

/**
 * Form rule: the polling interval is whole seconds between 1 and 3600.
 */
export function validateJobKedaPollingInterval(value: NumberField) {
  const seconds = Number(value)
  return (
    (!isEmpty(value) &&
      Number.isInteger(seconds) &&
      seconds >= MIN_POLLING_INTERVAL_SECONDS &&
      seconds <= MAX_POLLING_INTERVAL_SECONDS) ||
    `Must be a whole number of seconds between ${MIN_POLLING_INTERVAL_SECONDS} and ${MAX_POLLING_INTERVAL_SECONDS}`
  )
}

/**
 * Form rule: at most this many jobs run at the same time, so at least 1.
 */
export function validateJobKedaMaxReplicaCount(value: NumberField) {
  const count = Number(value)
  return (!isEmpty(value) && Number.isInteger(count) && count >= 1) || 'Must be a whole number of at least 1'
}

/**
 * Form rule: the jobs kept running without events are empty, or between 0 and the maximum.
 */
export function validateJobKedaMinReplicaCount(value: NumberField, maxReplicaCount: NumberField) {
  if (isEmpty(value)) return true

  const count = Number(value)
  const max = Number(maxReplicaCount)
  if (!Number.isInteger(count) || count < 0) return 'Must be a whole number of 0 or more'
  return isEmpty(maxReplicaCount) || count <= max || 'Must not exceed the maximum number of jobs'
}

/**
 * Form rule: a history limit is empty, or a whole number of 0 or more.
 */
export function validateJobKedaHistoryLimit(value: NumberField) {
  if (isEmpty(value)) return true

  const count = Number(value)
  return (Number.isInteger(count) && count >= 0) || 'Must be a whole number of 0 or more'
}

/**
 * Converts the scalers of a KEDA policy to the scaler form rows.
 */
export function toScalerFormData(scalers: KedaScalerResponse[]): ScalerFormData[] {
  return scalers.map((scaler) => ({
    id: scaler.id,
    type: scaler.scaler_type,
    // Scalers created via the Terraform provider may only have `config_json` set
    ...(!scaler.config_yaml && scaler.config_json
      ? { config: JSON.stringify(scaler.config_json, null, 2), configFormat: 'json' as const }
      : { config: scaler.config_yaml || '', configFormat: 'yaml' as const }),
    triggerAuthentication: scaler.trigger_authentication?.config_yaml || '',
    enabled: scaler.enabled,
    role: scaler.role,
  }))
}

/**
 * Whether a scaler row has a type and a configuration.
 */
export function isCompleteScaler(scaler: Pick<ScalerFormData, 'type' | 'config'>) {
  return Boolean(scaler.type?.trim() && scaler.config?.trim())
}

/**
 * Whether the scalers can be saved: at least one, and every row with a type and a configuration. An incomplete row
 * must be filled in or removed, never dropped silently.
 */
export function hasValidScalers(scalers: ScalerFormData[] | undefined) {
  return Boolean(scalers?.length) && (scalers ?? []).every(isCompleteScaler)
}

/**
 * Converts the scaler form rows to API scalers. An existing scaler keeps its `enabled` and `role`. A new one is
 * enabled, and is the primary scaler when no other scaler is, as for application and container autoscaling.
 */
export function toKedaScalerRequests(scalers: ScalerFormData[] | undefined): KedaScalerRequest[] {
  let hasPrimary = (scalers ?? []).some((scaler) => scaler.role === 'PRIMARY')
  return (scalers ?? []).map((scaler) => {
    let role = scaler.role
    if (!role) {
      role = hasPrimary ? 'SAFETY' : 'PRIMARY'
      hasPrimary = true
    }
    return {
      id: scaler.id,
      scaler_type: scaler.type,
      enabled: scaler.enabled ?? true,
      role,
      ...toScalerConfigPayload(scaler),
      // An inline trigger authentication has no name: the API generates it
      trigger_authentication: scaler.triggerAuthentication?.trim()
        ? ({ config_yaml: scaler.triggerAuthentication } as KedaTriggerAuthenticationRequest)
        : undefined,
    }
  })
}

/**
 * Converts the KEDA settings of a job to form fields. Without settings, the form starts with the API defaults.
 */
export function toJobKedaScheduleFields(keda: JobKedaScheduleResponse | undefined): Required<JobKedaScheduleFields> {
  return {
    max_replica_count: keda?.max_replica_count ?? JOB_KEDA_DEFAULT_MAX_REPLICA_COUNT,
    min_replica_count: keda?.min_replica_count ?? null,
    polling_interval_seconds: keda?.polling_interval_seconds ?? JOB_KEDA_DEFAULT_POLLING_INTERVAL_SECONDS,
    successful_jobs_history_limit: keda?.successful_jobs_history_limit ?? null,
    failed_jobs_history_limit: keda?.failed_jobs_history_limit ?? null,
    scaling_strategy: keda?.scaling_strategy ?? '',
    multiple_scalers_calculation: keda?.multiple_scalers_calculation ?? '',
  }
}

/**
 * Builds the `keda` schedule of a job from its form fields, its scalers and the command it runs.
 */
export function toJobKedaScheduleRequest({
  fields,
  scalers,
  entrypoint,
  args,
}: {
  fields: JobKedaScheduleFields | undefined
  scalers: ScalerFormData[] | undefined
  entrypoint?: string | null
  args?: string[]
}): JobKedaScheduleRequest {
  return {
    entrypoint: entrypoint || undefined,
    arguments: args,
    max_replica_count: isEmpty(fields?.max_replica_count)
      ? JOB_KEDA_DEFAULT_MAX_REPLICA_COUNT
      : Number(fields?.max_replica_count),
    min_replica_count: toOptionalNumber(fields?.min_replica_count),
    polling_interval_seconds: isEmpty(fields?.polling_interval_seconds)
      ? JOB_KEDA_DEFAULT_POLLING_INTERVAL_SECONDS
      : Number(fields?.polling_interval_seconds),
    successful_jobs_history_limit: toOptionalNumber(fields?.successful_jobs_history_limit),
    failed_jobs_history_limit: toOptionalNumber(fields?.failed_jobs_history_limit),
    scaling_strategy: fields?.scaling_strategy || null,
    multiple_scalers_calculation: fields?.multiple_scalers_calculation || null,
    scalers: toKedaScalerRequests(scalers),
  }
}

/**
 * Converts the KEDA settings of a job back to a request, keeping scaler ids so that scalers are updated in place.
 */
export function toJobKedaScheduleRequestFromResponse(keda: JobKedaScheduleResponse): JobKedaScheduleRequest {
  return {
    entrypoint: keda.entrypoint,
    arguments: keda.arguments,
    polling_interval_seconds: keda.polling_interval_seconds,
    max_replica_count: keda.max_replica_count,
    min_replica_count: keda.min_replica_count,
    successful_jobs_history_limit: keda.successful_jobs_history_limit,
    failed_jobs_history_limit: keda.failed_jobs_history_limit,
    scaling_strategy: keda.scaling_strategy,
    multiple_scalers_calculation: keda.multiple_scalers_calculation,
    scalers: keda.scalers.map((scaler) => ({
      id: scaler.id,
      scaler_type: scaler.scaler_type,
      enabled: scaler.enabled,
      role: scaler.role,
      config_json: scaler.config_json ?? undefined,
      config_yaml: scaler.config_yaml ?? undefined,
      trigger_authentication: scaler.trigger_authentication
        ? ({
            // Only an existing trigger authentication is referenced by name
            ...(scaler.trigger_authentication.name ? { name: scaler.trigger_authentication.name } : {}),
            config_yaml: scaler.trigger_authentication.config_yaml ?? '',
          } as KedaTriggerAuthenticationRequest)
        : undefined,
    })),
  }
}

/**
 * The schedule of a job, as a request: an edit must send it back, or the API removes the KEDA settings of a KEDA job.
 */
export function toJobScheduleRequest(job: Job): JobRequest['schedule'] {
  return match(job)
    .with({ job_type: 'CRON' }, ({ schedule }) => schedule)
    .with({ job_type: 'LIFECYCLE' }, ({ schedule }) => schedule)
    .with({ job_type: 'KEDA' }, ({ schedule }) =>
      schedule.keda ? { keda: toJobKedaScheduleRequestFromResponse(schedule.keda) } : {}
    )
    .exhaustive()
}

/**
 * The command a scheduled job runs: cron and KEDA jobs keep it in their schedule.
 */
export function getScheduledJobCommand(job: Job): { entrypoint?: string | null; arguments?: string[] } {
  return match(job)
    .with({ job_type: 'CRON' }, ({ schedule }) => ({
      entrypoint: schedule.cronjob?.entrypoint,
      arguments: schedule.cronjob?.arguments,
    }))
    .with({ job_type: 'KEDA' }, ({ schedule }) => ({
      entrypoint: schedule.keda?.entrypoint,
      arguments: schedule.keda?.arguments,
    }))
    .with({ job_type: 'LIFECYCLE' }, () => ({}))
    .exhaustive()
}
