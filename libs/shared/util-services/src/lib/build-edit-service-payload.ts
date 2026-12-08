import {
  type ApplicationEditRequest,
  type ApplicationGitRepositoryRequest,
  type ContainerRequest,
  type DatabaseEditRequest,
  DatabaseModeEnum,
  type HelmRequest,
  type JobRequest,
  type ServiceStorageStorageInner,
  TerraformAutoDeployConfigTerraformActionEnum,
  type TerraformRequest,
} from 'qovery-typescript-axios'
import { P, match } from 'ts-pattern'
import {
  type Application,
  type ApplicationType,
  type Container,
  type ContainerType,
  type Database,
  type DatabaseType,
  type Helm,
  type HelmType,
  type Job,
  type JobType,
  type Terraform,
  type TerraformType,
} from '@qovery/domains/services/data-access'
import { isContainerGitSource, isHelmGitSource, isHelmRepositorySource, isJobGitSource } from '@qovery/shared/enums'
import { extractAndProcessAutoscaling } from './keda/autoscaling-payload/autoscaling-payload'
import { toJobScheduleRequest } from './keda/job-keda-schedule/job-keda-schedule'

type applicationProps = {
  service: Application
  request?: Partial<ApplicationEditRequest>
}

type containerProps = {
  service: Container
  request?: Partial<ContainerRequest>
}

type databaseProps = {
  service: Database
  request?: Partial<DatabaseEditRequest>
}

type jobProps = {
  service: Job
  request?: Partial<JobRequest>
}

type helmProps = {
  service: Helm
  request?: Partial<HelmRequest>
}

type terraformProps = {
  service: Terraform
  request?: Partial<TerraformRequest>
}

export type responseToRequestProps =
  | applicationProps
  | containerProps
  | databaseProps
  | jobProps
  | helmProps
  | terraformProps

export function buildEditServicePayload(
  props: applicationProps
): ApplicationEditRequest & { serviceType: ApplicationType }
export function buildEditServicePayload(props: containerProps): ContainerRequest & { serviceType: ContainerType }
export function buildEditServicePayload(props: databaseProps): DatabaseEditRequest & { serviceType: DatabaseType }
export function buildEditServicePayload(props: jobProps): JobRequest & { serviceType: JobType }
export function buildEditServicePayload(props: helmProps): HelmRequest & { serviceType: HelmType }
export function buildEditServicePayload(props: terraformProps): TerraformRequest & { serviceType: TerraformType }

export function buildEditServicePayload(props: responseToRequestProps) {
  return {
    serviceType: props.service.serviceType,
    ...match(props)
      .with({ service: { serviceType: 'APPLICATION' } }, (props) => refactoApplication(props))
      .with({ service: { serviceType: 'CONTAINER' } }, (props) => refactoContainer(props))
      .with({ service: { serviceType: 'DATABASE' } }, (props) => refactoDatabase(props))
      .with({ service: { serviceType: 'JOB' } }, (props) => refactoJob(props))
      .with({ service: { serviceType: 'HELM' } }, (props) => refactoHelm(props))
      .with({ service: { serviceType: 'TERRAFORM' } }, (props) => refactoTerraform(props))
      .exhaustive(),
  }
}

/*
TODO: all this following functions should be removed after the API refactoring and we need to clean it after the Services migration to React Query
https://www.notion.so/qovery/API-improvements-b54ba305c2ee4e549eb002278c532c7f?pvs=4#7d71ea23b5fa44ca80c15a0c32ebd8da
*/
function refactoTerraform({ service, request = {} }: terraformProps): TerraformRequest {
  return {
    ...service,
    ...request,
    description: request.description ?? service.description ?? '',
    auto_deploy_config: request.auto_deploy_config ??
      service.auto_deploy_config ?? {
        auto_deploy: service.auto_deploy ?? false,
        terraform_action: TerraformAutoDeployConfigTerraformActionEnum.DEFAULT,
      },
    terraform_files_source: {
      git_repository: {
        url: service.terraform_files_source?.git?.git_repository?.url ?? '',
        branch: service.terraform_files_source?.git?.git_repository?.branch ?? '',
        git_token_id: service.terraform_files_source?.git?.git_repository?.git_token_id ?? '',
        root_path: service.terraform_files_source?.git?.git_repository?.root_path ?? '',
      },
    },
    timeout_sec: Number(request.timeout_sec ?? service.timeout_sec),
    terraform_variables_source: {
      tf_vars: request.terraform_variables_source?.tf_vars ?? service.terraform_variables_source?.tf_vars ?? [],
      tf_var_file_paths:
        request.terraform_variables_source?.tf_var_file_paths ??
        service.terraform_variables_source?.tf_var_file_paths ??
        [],
    },
  }
}

function refactoApplication({ service: application, request = {} }: applicationProps): ApplicationEditRequest {
  // Clean git repository data
  if (application.git_repository) {
    application.git_repository = {
      name: application.git_repository.name,
      provider: application.git_repository.provider,
      owner: application.git_repository.owner,
      url: application.git_repository.url,
      branch: application.git_repository.branch,
      root_path: application.git_repository.root_path,
      git_token_id: application.git_repository.git_token_id,
    }
  }

  // Clean storage data
  if (application.storage) {
    application.storage =
      application.storage.length > 0
        ? application.storage.map((storage: ServiceStorageStorageInner) => ({
            mount_point: storage.mount_point,
            size: storage.size,
            type: storage.type,
            id: storage.id,
          }))
        : []
  }

  const { autoscaling, cleanedRequest } = extractAndProcessAutoscaling(request, application.autoscaling)

  return {
    name: application.name,
    icon_uri: application.icon_uri,
    storage: application.storage,
    cpu: application.cpu,
    gpu: application.gpu,
    git_repository: application.git_repository as ApplicationGitRepositoryRequest,
    build_mode: application.build_mode,
    description: application.description || undefined,
    memory: application.memory,
    auto_preview: application.auto_preview,
    auto_deploy: application.auto_deploy,
    ports: application.ports,
    dockerfile_path: application.dockerfile_path || undefined,
    docker_target_build_stage: application.docker_target_build_stage || undefined,
    healthchecks: application.healthchecks ?? {},
    max_running_instances: application.max_running_instances,
    min_running_instances: application.min_running_instances,
    entrypoint: application.entrypoint,
    arguments: application.arguments,
    autoscaling,
    ...('cpu_architecture' in application ? { cpu_architecture: application.cpu_architecture } : {}),
    ...cleanedRequest,
  }
}

// Without `source` and `build_settings` the API keeps the stored ones; a Git container rejects changed image fields
function omitStoredContainerFields(container: Pick<Container, 'source'>) {
  return {
    source: undefined,
    build_settings: undefined,
    ...(isContainerGitSource(container.source) && {
      registry_id: undefined,
      image_name: undefined,
      tag: undefined,
    }),
  }
}

function refactoContainer({ service: container, request = {} }: containerProps): ContainerRequest {
  const { autoscaling, cleanedRequest } = extractAndProcessAutoscaling(request, container.autoscaling)

  return {
    name: container.name || '',
    icon_uri: container.icon_uri,
    description: container.description || '',
    storage: container.storage,
    ports: container.ports,
    cpu: container.cpu,
    gpu: container.gpu,
    memory: container.memory,
    ephemeral_storage_in_gib: container.ephemeral_storage_in_gib,
    max_running_instances: container.max_running_instances,
    min_running_instances: container.min_running_instances,
    registry_id: container.registry?.id || '',
    image_name: container.image_name || '',
    tag: container.tag || '',
    arguments: container.arguments,
    entrypoint: container.entrypoint,
    auto_preview: container.auto_preview,
    auto_deploy: container.auto_deploy,
    healthchecks: container.healthchecks,
    autoscaling,
    ...('cpu_architecture' in container ? { cpu_architecture: container.cpu_architecture } : {}),
    ...cleanedRequest,
    ...omitStoredContainerFields(container),
  }
}

function refactoJob({ service: job, request = {} }: jobProps): JobRequest {
  const jobRequest = {
    name: job.name,
    icon_uri: job.icon_uri,
    description: job.description,
    cpu: job.cpu,
    gpu: job.gpu,
    memory: job.memory,
    auto_preview: job.auto_preview,
    auto_deploy: job.auto_deploy,
    max_duration_seconds: job.max_duration_seconds,
    port: job.port,
    max_nb_restart: job.max_nb_restart,
    schedule: toJobScheduleRequest(job),
    healthchecks: job.healthchecks ?? {},
    ...('cpu_architecture' in job ? { cpu_architecture: job.cpu_architecture } : {}),
    source: {},
  }

  if (isJobGitSource(job.source)) {
    jobRequest.source = {
      docker: {
        dockerfile_path: job.source.docker?.dockerfile_path,
        docker_target_build_stage: job.source.docker?.docker_target_build_stage || undefined,
        dockerfile_raw: job.source.docker?.dockerfile_raw,
        git_repository: {
          provider: job.source.docker?.git_repository?.provider,
          owner: job.source.docker?.git_repository?.owner,
          name: job.source.docker?.git_repository?.name,
          url: job.source.docker?.git_repository?.url || '',
          branch: job.source.docker?.git_repository?.branch,
          root_path: job.source.docker?.git_repository?.root_path,
          git_token_id: job.source.docker?.git_repository?.git_token_id,
        },
      },
    }
  } else {
    jobRequest.source = {
      image: {
        registry_id: job.source?.image?.registry.id,
        image_name: job.source?.image?.image_name,
        tag: job.source?.image?.tag,
      },
    }
  }

  return { ...jobRequest, ...request }
}

function refactoDatabase({ service: database, request = {} }: databaseProps): DatabaseEditRequest {
  const databaseRequestPayload = {
    name: database.name,
    icon_uri: database.icon_uri,
    description: database.description,
    version: database.version,
    accessibility: database.accessibility,
    cpu: database.cpu,
    memory: database.memory,
    storage: database.storage,
    instance_type: database.instance_type,
    type: database.type,
    mode: database.mode,
  }

  if (database.mode === DatabaseModeEnum.MANAGED) databaseRequestPayload.version = database.version

  return { ...databaseRequestPayload, ...request }
}

function refactoHelm({ service: helm, request = {} }: helmProps): HelmRequest {
  const source = match(helm.source)
    .with(P.when(isHelmGitSource), ({ git }) => {
      return {
        git_repository: {
          url: git?.git_repository?.url ?? '',
          branch: git?.git_repository?.branch,
          root_path: git?.git_repository?.root_path,
          git_token_id: git?.git_repository?.git_token_id,
        },
      }
    })
    .with(P.when(isHelmRepositorySource), ({ repository }) => {
      return {
        helm_repository: {
          repository: repository?.repository?.id,
          chart_name: repository?.chart_name,
          chart_version: repository?.chart_version,
        },
      }
    })
    .exhaustive()

  const helmRequestPayload: HelmRequest = {
    name: helm.name,
    icon_uri: helm.icon_uri,
    description: helm.description,
    auto_preview: helm.auto_preview,
    auto_deploy: helm.auto_deploy,
    ports: helm.ports,
    allow_cluster_wide_resources: helm.allow_cluster_wide_resources,
    arguments: helm.arguments,
    values_override: helm.values_override,
    timeout_sec: helm.timeout_sec,
    source,
  }

  return { ...helmRequestPayload, ...request }
}
