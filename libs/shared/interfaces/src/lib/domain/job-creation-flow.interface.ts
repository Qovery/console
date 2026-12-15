import {
  type GitProviderEnum,
  type GitRepository,
  type GitTokenResponse,
  type JobLifecycleTypeEnum,
  type KedaJobScalingStrategy,
  type KedaMultipleScalersCalculation,
} from 'qovery-typescript-axios'
import { type ServiceTypeEnum } from '@qovery/shared/enums'
import { type ApplicationResourcesData } from './application-creation-flow.interface'

export interface JobGeneralData {
  name: string
  description: string
  template_type?: keyof typeof JobLifecycleTypeEnum
  // NOTE: This does NOT represent the current serviceType created, which should always be 'JOB'
  // This represents rather the source type underneath: existing docker image (CONTAINER) / custom dockerfile (APPLICATION)
  serviceType: keyof typeof ServiceTypeEnum
  auto_deploy: boolean
  labels_groups?: string[]
  annotations_groups?: string[]
  icon_uri?: string

  // container - docker registry source
  registry?: string
  image_name?: string
  image_tag?: string
  image_entry_point?: string
  cmd_arguments?: string
  cmd?: string[]

  // application - git source
  branch?: string
  git_repository?: GitRepository
  repository?: string
  is_public_repository?: boolean
  provider?: keyof typeof GitProviderEnum
  git_token_id?: GitTokenResponse['id']
  root_path?: string
  // only for cron job, lifecycle job dockerfile info are in DockerfileSettingsData
  dockerfile_path?: string
  docker_target_build_stage?: string
}

export interface JobConfigureData {
  // What starts a scheduled job: a cron expression, or the KEDA scalers (only on a cluster with KEDA)
  trigger?: 'CRON' | 'KEDA'
  timezone?: string
  schedule?: string
  // KEDA ScaledJob settings, used when the trigger is KEDA. Number inputs hold a string once edited.
  keda?: {
    max_replica_count?: number | string | null
    min_replica_count?: number | string | null
    polling_interval_seconds?: number | string | null
    successful_jobs_history_limit?: number | string | null
    failed_jobs_history_limit?: number | string | null
    // An empty string keeps KEDA's default
    scaling_strategy?: KedaJobScalingStrategy | ''
    multiple_scalers_calculation?: KedaMultipleScalersCalculation | ''
  }
  scalers?: Array<{
    id?: string
    type: string
    config: string
    configFormat?: 'yaml' | 'json'
    triggerAuthentication?: string
  }>
  event?: string
  nb_restarts?: number
  max_duration?: number
  port?: number

  on_stop?: {
    enabled?: boolean
    arguments?: string[]
    arguments_string?: string
    entrypoint?: string
  }

  on_start?: {
    enabled?: boolean
    arguments?: string[]
    arguments_string?: string
    entrypoint?: string
  }

  on_delete?: {
    enabled?: boolean
    arguments?: string[]
    arguments_string?: string
    entrypoint?: string
  }
}

export interface JobResourcesData
  extends Pick<ApplicationResourcesData, 'memory' | 'cpu' | 'gpu' | 'cpu_architecture'> {}
