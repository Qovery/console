import { createQueryKeys, type inferQueryKeys } from '@lukemorales/query-key-factory'
import {
  type AgenticWorkflowRequest,
  AgenticWorkflowsApi,
  ApplicationActionsApi,
  type ApplicationAdvancedSettings,
  ApplicationBuildAnalysisApi,
  ApplicationConfigurationApi,
  ApplicationCustomDomainApi,
  ApplicationDeploymentHistoryApi,
  ApplicationDeploymentRestrictionApi,
  type ApplicationDeploymentRestrictionRequest,
  type ApplicationEditRequest,
  type ApplicationGitRepository,
  ApplicationMainCallsApi,
  type ApplicationRequest,
  ApplicationsApi,
  ArgoCDApi,
  BlueprintCatalogApi,
  type BlueprintConfigurationVariable,
  type BlueprintCreateRequest,
  BlueprintMainCallsApi,
  type BlueprintUpdateRequest,
  type BuildEditRequest,
  type CleanFailedJobsRequest,
  ContainerActionsApi,
  type ContainerAdvancedSettings,
  ContainerConfigurationApi,
  ContainerCustomDomainApi,
  ContainerDeploymentHistoryApi,
  ContainerMainCallsApi,
  type ContainerRequest,
  type ContainerSourceResponseOneOf,
  type ContainerSourceResponseOneOf1,
  ContainersApi,
  type CustomDomainRequest,
  DatabaseActionsApi,
  DatabaseDeploymentHistoryApi,
  type DatabaseEditRequest,
  DatabaseMainCallsApi,
  type DatabaseRequest,
  DatabasesApi,
  type DeployAllRequest,
  DeploymentQueueActionsApi,
  type Environment,
  EnvironmentActionsApi,
  EnvironmentLogsApi,
  EnvironmentMainCallsApi,
  type EnvironmentServiceIdsAllRequest,
  HelmActionsApi,
  type HelmAdvancedSettings,
  HelmConfigurationApi,
  HelmCustomDomainApi,
  type HelmDeployRequest,
  HelmDeploymentHistoryApi,
  HelmDeploymentRestrictionApi,
  type HelmDeploymentRestrictionRequest,
  HelmMainCallsApi,
  type HelmRequest,
  HelmsApi,
  type JobAdvancedSettings,
  JobBuildAnalysisApi,
  JobConfigurationApi,
  JobDeploymentHistoryApi,
  JobDeploymentRestrictionApi,
  type JobDeploymentRestrictionRequest,
  type JobForceEvent,
  JobMainCallsApi,
  type JobRequest,
  JobsApi,
  type RebootServicesRequest,
  type DeployRequest as ServiceDeployRequest,
  type ServiceDeploymentRestrictionRequest,
  ServiceMainCallsApi,
  type ServiceRequest,
  type Status,
  TerraformActionsApi,
  type TerraformAdvancedSettings,
  TerraformConfigurationApi,
  type TerraformDeployRequest,
  TerraformDeploymentHistoryApi,
  TerraformDeploymentRestrictionApi,
  type TerraformDeploymentRestrictionRequest,
  TerraformMainCallsApi,
  type TerraformRequest,
  TerraformsApi,
  type AgenticWorkflowResponse as _AgenticWorkflow,
  type Application as _Application,
  type ArgocdAppResponse as _ArgoCd,
  type CloneServiceRequest as _CloneServiceRequest,
  type ContainerResponse as _Container,
  type Database as _Database,
  type HelmResponse as _Helm,
  type JobResponse as _Job,
  type TerraformResponse as _Terraform,
} from 'qovery-typescript-axios'
import {
  type ApplicationStatusDto,
  type DatabaseStatusDto,
  type ServiceMetricsDto,
  type TerraformStatusDto,
} from 'qovery-ws-typescript-axios'
import { P, match } from 'ts-pattern'
import {
  type ServiceTypeEnum,
  isContainerGitSource,
  isContainerImageSource,
  isHelmGitSource,
} from '@qovery/shared/enums'

const environmentApi = new EnvironmentMainCallsApi()
const environmentActionApi = new EnvironmentActionsApi()

const applicationsApi = new ApplicationsApi()
const containersApi = new ContainersApi()
const databasesApi = new DatabasesApi()
const jobsApi = new JobsApi()
const helmsApi = new HelmsApi()
const terraformsApi = new TerraformsApi()
const environmentLogsApi = new EnvironmentLogsApi()
const blueprintApi = new BlueprintMainCallsApi()
const blueprintCatalogApi = new BlueprintCatalogApi()
const agenticWorkflowsApi = new AgenticWorkflowsApi()

const applicationMainCallsApi = new ApplicationMainCallsApi()
const containerMainCallsApi = new ContainerMainCallsApi()
const databaseMainCallsApi = new DatabaseMainCallsApi()
const environmentMainCallsApi = new EnvironmentMainCallsApi()
const jobMainCallsApi = new JobMainCallsApi()
const helmMainCallsApi = new HelmMainCallsApi()
const terraformMainCallsApi = new TerraformMainCallsApi()

const applicationDeploymentRestrictionApi = new ApplicationDeploymentRestrictionApi()
const jobDeploymentRestrictionApi = new JobDeploymentRestrictionApi()
const helmDeploymentRestrictionApi = new HelmDeploymentRestrictionApi()
const terraformDeploymentRestrictionApi = new TerraformDeploymentRestrictionApi()

const applicationDeploymentsApi = new ApplicationDeploymentHistoryApi()
const containerDeploymentsApi = new ContainerDeploymentHistoryApi()
const databaseDeploymentsApi = new DatabaseDeploymentHistoryApi()
const helmDeploymentsApi = new HelmDeploymentHistoryApi()
const terraformDeploymentsApi = new TerraformDeploymentHistoryApi()
const jobDeploymentsApi = new JobDeploymentHistoryApi()

const applicationActionsApi = new ApplicationActionsApi()
const containerActionsApi = new ContainerActionsApi()
const databaseActionsApi = new DatabaseActionsApi()
const helmActionsApi = new HelmActionsApi()
const terraformActionsApi = new TerraformActionsApi()

const applicationConfigurationApi = new ApplicationConfigurationApi()
const containerConfigurationApi = new ContainerConfigurationApi()
const helmConfigurationApi = new HelmConfigurationApi()
const terraformConfigurationApi = new TerraformConfigurationApi()
const jobConfigurationApi = new JobConfigurationApi()

const customDomainApplicationApi = new ApplicationCustomDomainApi()
const customDomainContainerApi = new ContainerCustomDomainApi()
const customDomainHelmApi = new HelmCustomDomainApi()

const deploymentQueueActionsApi = new DeploymentQueueActionsApi()
const argoCdApi = new ArgoCDApi()

const serviceMainCallsApi = new ServiceMainCallsApi()

const applicationBuildAnalysisApi = new ApplicationBuildAnalysisApi()
const jobBuildAnalysisApi = new JobBuildAnalysisApi()

// Prefer this type in param instead of ServiceTypeEnum
// to suppport string AND enum as param.
// ServiceTypeEnum still exist mainly for compatibility reason (to use redux and react-query fetched services in data-access).
// It should be removed when we will be 100% relying on react-query.
export type ServiceType = keyof typeof ServiceTypeEnum

export type ApplicationType = Extract<ServiceType, 'APPLICATION'>
export type ContainerType = Extract<ServiceType, 'CONTAINER'>
export type DatabaseType = Extract<ServiceType, 'DATABASE'>
export type JobType = Extract<ServiceType, 'JOB'>
export type HelmType = Extract<ServiceType, 'HELM'>
export type TerraformType = Extract<ServiceType, 'TERRAFORM'>
export type ArgoCdType = Extract<ServiceType, 'ARGOCD_APP'>
export type AgenticWorkflowType = Extract<ServiceType, 'AGENTIC_WORKFLOW'>

// Services whose latest build can be analysed to make it faster
export type BuildAnalysisServiceType = Extract<ServiceType, 'APPLICATION' | 'JOB'>

export const BUILD_SETTINGS_SERVICE_TYPES: readonly ServiceType[] = ['APPLICATION', 'JOB', 'TERRAFORM'] as const

// XXX: Need to remove `serviceType` and use only `service_type` since the the API now supports it.
// Waiting to have this implementation available in the edition interfaces.
export type Application = _Application & {
  // @deprecated Prefer use `service_type` from API instead of `serviceType`
  serviceType: ApplicationType
}
export type Database = _Database & {
  // @deprecated Prefer use `service_type` from API instead of `serviceType`
  serviceType: DatabaseType
}
export type Container = _Container & {
  // @deprecated Prefer use `service_type` from API instead of `serviceType`
  serviceType: ContainerType
}
export type Job = _Job & {
  // @deprecated Prefer use `service_type` from API instead of `serviceType`
  serviceType: JobType
}
export type Helm = _Helm & {
  // @deprecated Prefer use `service_type` from API instead of `serviceType`
  serviceType: HelmType
}
export type Terraform = _Terraform & {
  // @deprecated Prefer use `service_type` from API instead of `serviceType`
  serviceType: TerraformType
}
export type ArgoCd = _ArgoCd & {
  // @deprecated Prefer use `service_type` from API instead of `serviceType`
  serviceType: ArgoCdType
}
export type AgenticWorkflow = _AgenticWorkflow & {
  // @deprecated Prefer use `service_type` from API instead of `serviceType`
  serviceType: AgenticWorkflowType
  icon_uri: string
}
export type ApplicationWithImageSource = Application & { source: ContainerSourceResponseOneOf }
export type AnyService = Application | Database | Container | Job | Helm | Terraform | ArgoCd | AgenticWorkflow
export type BlueprintService = AnyService & {
  blueprint_id: string
  tag?: string
}
export type ReadOnlyService = ArgoCd
export type EditableService = Exclude<AnyService, ReadOnlyService | AgenticWorkflow>
export type SettingsService = Exclude<AnyService, ReadOnlyService>
export type EditableServiceType = Exclude<ServiceType, ArgoCdType>
export type DeployableServiceType = Exclude<EditableServiceType, 'CRON_JOB' | 'LIFECYCLE_JOB' | AgenticWorkflowType>
export type AdvancedSettingsServiceType = Exclude<ServiceType, DatabaseType | ArgoCdType | AgenticWorkflowType>

export type AdvancedSettings =
  | ApplicationAdvancedSettings
  | ContainerAdvancedSettings
  | JobAdvancedSettings
  | HelmAdvancedSettings
  | TerraformAdvancedSettings

export function isApplication(service: AnyService): service is Application {
  return service.service_type === 'APPLICATION'
}

export function isContainer(service: AnyService): service is Container {
  return service.service_type === 'CONTAINER'
}

export function isGitContainer(service: AnyService): service is Container & { source: ContainerSourceResponseOneOf1 } {
  return isContainer(service) && isContainerGitSource(service.source)
}

export function isApplicationWithImageSource(service: AnyService): service is ApplicationWithImageSource {
  return isApplication(service) && isContainerImageSource(service.source)
}

export function isDatabase(service: AnyService): service is Database {
  return service.service_type === 'DATABASE'
}

export function isJob(service: AnyService): service is Job {
  return service.service_type === 'JOB'
}

export function isHelm(service: AnyService): service is Helm {
  return service.service_type === 'HELM'
}

export function isTerraform(service: AnyService): service is Terraform {
  return service.service_type === 'TERRAFORM'
}

export function isServicePostgreSQL(service: AnyService): service is Database & { type: 'POSTGRESQL' } {
  return isDatabase(service) && service.type === 'POSTGRESQL'
}

export function isServiceMYSQL(service: AnyService): service is Database & { type: 'MYSQL' } {
  return isDatabase(service) && service.type === 'MYSQL'
}

export function isBlueprintService(service: AnyService): service is BlueprintService {
  return 'blueprint_id' in service && Boolean(service.blueprint_id)
}

// Helm blueprints pull their chart from the manifest's upstream repository, but come from the catalog
export const BLUEPRINT_CATALOG_GIT_REPOSITORY: ApplicationGitRepository = {
  provider: 'GITHUB',
  owner: 'Qovery',
  name: 'Qovery/service-catalog',
  url: 'https://github.com/Qovery/service-catalog.git',
}

export function getBlueprintGitRepository(service: BlueprintService): ApplicationGitRepository | undefined {
  if (service.serviceType === 'TERRAFORM') {
    return service.terraform_files_source?.git?.git_repository
  }

  if (service.serviceType === 'HELM') {
    return isHelmGitSource(service.source) ? service.source.git?.git_repository : BLUEPRINT_CATALOG_GIT_REPOSITORY
  }

  return undefined
}

export function isArgoCd(service?: AnyService): service is ArgoCd {
  return service?.service_type === 'ARGOCD_APP'
}

export function isAgenticWorkflow(service?: AnyService): service is AgenticWorkflow {
  return service?.service_type === 'AGENTIC_WORKFLOW'
}

export function isEditableService(service: AnyService): service is EditableService {
  return !isArgoCd(service) && !isAgenticWorkflow(service)
}

export function hasServiceSettings(service: AnyService): service is SettingsService {
  return !isArgoCd(service)
}

export function isEditableServiceType(serviceType?: ServiceType): serviceType is EditableServiceType {
  return serviceType !== undefined && serviceType !== 'ARGOCD_APP'
}

export function getDeployableServiceType(serviceType?: ServiceType): DeployableServiceType | undefined {
  return match(serviceType)
    .with('APPLICATION', 'CONTAINER', 'DATABASE', 'JOB', 'HELM', 'TERRAFORM', (st): DeployableServiceType => st)
    .with('CRON_JOB', 'LIFECYCLE_JOB', (): DeployableServiceType => 'JOB')
    .otherwise(() => undefined)
}

export function isManagedDatabase(service?: AnyService): service is Database {
  return service !== undefined && isDatabase(service) && service.mode === 'MANAGED'
}

export async function getBlueprint(blueprintId: string) {
  const response = await blueprintApi.getBlueprint(blueprintId)
  return response.data
}

export const services = createQueryKeys('services', {
  blueprintCatalog: ({ organizationId }: { organizationId: string }) => ({
    queryKey: [organizationId],
    async queryFn() {
      const response = await blueprintApi.getBlueprintCatalog(organizationId)
      return response.data
    },
  }),
  blueprintCatalogServiceReadme: ({
    organizationId,
    provider,
    serviceFamily,
    serviceVersion,
  }: {
    organizationId: string
    provider: string
    serviceFamily: string
    serviceVersion: string
  }) => ({
    queryKey: [organizationId, provider, serviceFamily, serviceVersion],
    async queryFn() {
      const response = await blueprintCatalogApi.getBlueprintCatalogServiceReadme(
        organizationId,
        provider,
        serviceFamily,
        serviceVersion
      )
      return response.data
    },
  }),
  blueprintCatalogServiceManifest: ({
    organizationId,
    provider,
    serviceFamily,
    serviceVersion,
    environmentId,
  }: {
    organizationId: string
    provider: string
    serviceFamily: string
    serviceVersion: string
    environmentId: string
  }) => ({
    queryKey: [organizationId, provider, serviceFamily, serviceVersion, environmentId],
    async queryFn() {
      const response = await blueprintCatalogApi.getBlueprintCatalogServiceManifest(
        organizationId,
        provider,
        serviceFamily,
        serviceVersion,
        environmentId
      )
      return response.data.results
    },
  }),
  bucketCreationDenied: (environmentId: string, executionId: string, serviceId: string) => ({
    queryKey: [environmentId, executionId, serviceId],
    async queryFn() {
      const { data } = await environmentLogsApi.listEnvironmentLogs(environmentId, executionId)
      // Cache only the diagnosis, never the raw log stream.
      return data.some((log) => {
        const message = log.error?.user_log_message || log.message?.safe_message || ''
        return (
          log.details.transmitter?.id === serviceId && /AccessDenied/i.test(message) && /s3:CreateBucket/i.test(message)
        )
      })
    },
  }),
  blueprint: ({ blueprintId, deploymentId }: { blueprintId: string; deploymentId?: string }) => ({
    // Each retry has its own status, but invalidating the blueprint covers every run.
    queryKey: deploymentId ? [blueprintId, deploymentId] : [blueprintId],
    queryFn: () => getBlueprint(blueprintId),
  }),
  blueprintVariables: ({ blueprintId }: { blueprintId: string }) => ({
    queryKey: [blueprintId],
    async queryFn(): Promise<BlueprintConfigurationVariable[]> {
      const response = await blueprintApi.getBlueprintVariables(blueprintId)
      return response.data
    },
  }),
  blueprintDatabase: ({ blueprintId }: { blueprintId: string }) => ({
    queryKey: [blueprintId],
    async queryFn() {
      const response = await blueprintApi.getBlueprintDatabase(blueprintId)
      return response.data
    },
  }),
  blueprintDatabaseMasterCredentials: ({ blueprintId }: { blueprintId: string }) => ({
    queryKey: [blueprintId],
    async queryFn() {
      const response = await blueprintApi.getBlueprintDatabaseMasterCredentials(blueprintId)
      return response.data
    },
  }),
  blueprintUpdate: ({ blueprintId }: { blueprintId: string }) => ({
    queryKey: [blueprintId],
    async queryFn() {
      const response = await blueprintApi.checkBlueprintUpdate(blueprintId)
      return response.data
    },
  }),
  deploymentStatus: (environmentId: string, serviceId: string) => ({
    queryKey: [environmentId, serviceId],
    // NOTE: Value is set by WebSocket
    queryFn() {
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      return new Promise<Status | null>(() => {})
    },
  }),
  runningStatus: (environmentId: string, serviceId: string) => ({
    queryKey: [environmentId, serviceId],
    // NOTE: Value is set by WebSocket
    queryFn() {
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      return new Promise<ApplicationStatusDto | DatabaseStatusDto | TerraformStatusDto | null>(() => {})
    },
  }),

  metrics: (environmentId: string, serviceId: string) => ({
    queryKey: [environmentId, serviceId],
    // NOTE: Value is set by WebSocket
    queryFn() {
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      return new Promise<Array<ServiceMetricsDto> | null>(() => {})
    },
  }),
  listStatuses: (environmentId: string) => ({
    queryKey: [environmentId],
    async queryFn() {
      const result = await environmentMainCallsApi.getEnvironmentStatuses(environmentId)
      return result.data
    },
  }),
  listArgoCdServices: (environmentId: string) => ({
    queryKey: [environmentId],
    async queryFn() {
      const response = await environmentApi.listServicesByEnvironmentId(environmentId)
      return (response.data.results ?? [])
        .filter((service) => service.service_type === 'ARGOCD_APP')
        .map(
          (service) =>
            ({
              ...service,
              serviceType: service.service_type,
            }) as ArgoCd
        )
    },
  }),
  argocdManifest: (serviceId: string) => ({
    queryKey: [serviceId],
    async queryFn() {
      const response = await argoCdApi.getArgoCdAppManifest(serviceId)
      return response.data
    },
  }),
  list: (environmentId: string) => ({
    queryKey: [environmentId],
    async queryFn() {
      const response = await environmentApi.listServicesByEnvironmentId(environmentId)
      return (response.data.results || []).map(
        (service) => ({ ...service, serviceType: service.service_type }) as AnyService
      )
    },
  }),
  stacks: (environmentId: string) => ({
    queryKey: [environmentId],
    async queryFn() {
      const response = await blueprintApi.listBlueprintStacks(environmentId)
      return response.data.results
    },
  }),
  status: ({ id: serviceId, serviceType }: { id: string; serviceType: EditableServiceType }) => ({
    queryKey: [serviceId, serviceType],
    async queryFn() {
      const fn = match(serviceType)
        .with('APPLICATION', 'CONTAINER', 'JOB', 'CRON_JOB', 'LIFECYCLE_JOB', () =>
          serviceMainCallsApi.getServiceStatus.bind(serviceMainCallsApi)
        )
        .with('DATABASE', () => databaseMainCallsApi.getDatabaseStatus.bind(databaseMainCallsApi))
        .with('HELM', () => helmMainCallsApi.getHelmStatus.bind(helmMainCallsApi))
        .with('TERRAFORM', () => terraformMainCallsApi.getTerraform.bind(terraformMainCallsApi)) // TODO [QOV-821] should it be replaced with `getTerraformStatus` ?
        .with(
          'AGENTIC_WORKFLOW',
          () => () =>
            new Promise<never>(() => {
              // TODO: Add the Agentic Workflow status request when supported.
            })
        )
        .exhaustive()
      const response = await fn(serviceId)
      return response.data
    },
  }),
  deploymentRestrictions: ({ serviceId, serviceType }: { serviceId: string; serviceType: EditableServiceType }) => ({
    queryKey: [serviceId, serviceType],
    async queryFn() {
      const fn = match(serviceType)
        .with('APPLICATION', () =>
          applicationDeploymentRestrictionApi.getApplicationDeploymentRestrictions.bind(
            applicationDeploymentRestrictionApi
          )
        )
        .with('CONTAINER', () => serviceMainCallsApi.listServiceDeploymentRestrictions.bind(serviceMainCallsApi))
        .with('JOB', 'CRON_JOB', 'LIFECYCLE_JOB', () =>
          jobDeploymentRestrictionApi.getJobDeploymentRestrictions.bind(jobDeploymentRestrictionApi)
        )
        .with('HELM', () =>
          helmDeploymentRestrictionApi.getHelmDeploymentRestrictions.bind(helmDeploymentRestrictionApi)
        )
        .with('TERRAFORM', () =>
          terraformDeploymentRestrictionApi.getTerraformDeploymentRestrictions.bind(terraformDeploymentRestrictionApi)
        )
        .with('DATABASE', () => null)
        .with(
          'AGENTIC_WORKFLOW',
          () => () =>
            new Promise<never>(() => {
              // TODO: Add the Agentic Workflow deployment restrictions request when supported.
            })
        )
        .exhaustive()
      if (!fn) {
        throw new Error(`deploymentRestrictions unsupported for serviceType: ${serviceType}`)
      }
      const response = await fn(serviceId)
      return response.data.results
    },
  }),
  details: ({ serviceId, serviceType }: { serviceId: string; serviceType: ServiceType }) => ({
    queryKey: [serviceId, serviceType],
    async queryFn() {
      const service = await match(serviceType)
        .with('APPLICATION', async () => ({
          ...(await applicationMainCallsApi.getApplication(serviceId)).data,
          serviceType: 'APPLICATION' as const,
        }))
        .with('CONTAINER', async () => ({
          ...(await containerMainCallsApi.getContainer(serviceId)).data,
          serviceType: 'CONTAINER' as const,
        }))
        .with('DATABASE', async () => ({
          ...(await databaseMainCallsApi.getDatabase(serviceId)).data,
          serviceType: 'DATABASE' as const,
        }))
        .with('JOB', 'CRON_JOB', 'LIFECYCLE_JOB', async () => ({
          ...(await jobMainCallsApi.getJob(serviceId)).data,
          serviceType: 'JOB' as const,
        }))
        .with('HELM', async () => ({
          ...(await helmMainCallsApi.getHelm(serviceId)).data,
          serviceType: 'HELM' as const,
        }))
        .with('TERRAFORM', async () => ({
          ...(await terraformMainCallsApi.getTerraform(serviceId)).data,
          serviceType: 'TERRAFORM' as const,
        }))
        .with('ARGOCD_APP', async () => {
          return {
            ...(await argoCdApi.getArgoCdApp(serviceId)).data,
            serviceType: 'ARGOCD_APP' as const,
          }
        })
        .with('AGENTIC_WORKFLOW', async () => ({
          ...(await agenticWorkflowsApi.getAgenticWorkflow(serviceId)).data,
          serviceType: 'AGENTIC_WORKFLOW' as const,
        }))
        .exhaustive()
      return service
    },
  }),
  listCommits: (
    props:
      | {
          serviceId: string
          serviceType: Extract<
            ServiceType,
            'APPLICATION' | 'CONTAINER' | 'JOB' | 'CRON_JOB' | 'LIFECYCLE_JOB' | 'TERRAFORM'
          >
        }
      | {
          serviceId: string
          serviceType: Extract<ServiceType, 'HELM'>
          of?: 'values' | 'chart'
        }
  ) => {
    const { serviceId, serviceType } = props
    const of = props.serviceType === 'HELM' ? props.of ?? 'chart' : undefined

    return {
      queryKey: [serviceId, serviceType, of],
      async queryFn() {
        const commits = await match(serviceType)
          .with(
            'APPLICATION',
            async () => (await applicationMainCallsApi.listApplicationCommit(serviceId)).data.results
          )
          .with('CONTAINER', async () => (await containerMainCallsApi.listContainerCommit(serviceId)).data.results)
          .with(
            'JOB',
            'CRON_JOB',
            'LIFECYCLE_JOB',
            async () => (await jobMainCallsApi.listJobCommit(serviceId)).data.results
          )
          .with('HELM', async () => (await helmMainCallsApi.listHelmCommit(serviceId, of)).data.results)
          .with('TERRAFORM', async () => (await terraformMainCallsApi.listTerraformCommit(serviceId)).data.results)
          .exhaustive()
        return commits
      },
    }
  },
  deploymentHistory: ({
    serviceId,
    serviceType,
    pageSize,
  }: {
    serviceId: string
    serviceType: EditableServiceType
    pageSize?: number
  }) => ({
    queryKey: [serviceId, serviceType, pageSize],
    async queryFn() {
      return await match(serviceType)
        .with(
          'APPLICATION',
          async () =>
            (await applicationDeploymentsApi.listApplicationDeploymentHistoryV2(serviceId, pageSize)).data.results
        )
        .with(
          'CONTAINER',
          async () => (await containerDeploymentsApi.listContainerDeploymentHistoryV2(serviceId, pageSize)).data.results
        )
        .with(
          'DATABASE',
          async () => (await databaseDeploymentsApi.listDatabaseDeploymentHistoryV2(serviceId, pageSize)).data.results
        )
        .with(
          'JOB',
          'CRON_JOB',
          'LIFECYCLE_JOB',
          async () => (await jobDeploymentsApi.listJobDeploymentHistoryV2(serviceId, pageSize)).data.results
        )
        .with(
          'HELM',
          async () => (await helmDeploymentsApi.listHelmDeploymentHistoryV2(serviceId, pageSize)).data.results
        )
        .with(
          'TERRAFORM',
          async () => (await terraformDeploymentsApi.listTerraformDeploymentHistoryV2(serviceId, pageSize)).data.results
        )
        .with(
          'AGENTIC_WORKFLOW',
          async () =>
            (await agenticWorkflowsApi.listAgenticWorkflowDeploymentHistoryV2(serviceId, pageSize)).data.results
        )
        .exhaustive()
    },
  }),
  agenticWorkflowRunHistory: ({ serviceId, pageSize }: { serviceId: string; pageSize: number }) => ({
    queryKey: [serviceId, pageSize],
    async queryFn() {
      return (await agenticWorkflowsApi.listAgenticWorkflowRunHistory(serviceId, 1, pageSize)).data.results ?? []
    },
  }),
  deploymentQueue: ({ serviceId }: { serviceId: string }) => ({
    queryKey: [serviceId],
    async queryFn() {
      const response = await environmentMainCallsApi.listDeploymentRequestByServiceId(serviceId)
      return response.data.results
    },
  }),
  listLinks: ({
    serviceId,
    serviceType,
  }: {
    serviceId: string
    serviceType: Extract<ServiceType, 'APPLICATION' | 'CONTAINER' | 'HELM'>
  }) => ({
    queryKey: [serviceId, serviceType],
    async queryFn() {
      const { query } = match(serviceType)
        .with('APPLICATION', (serviceType) => ({
          query: applicationMainCallsApi.listApplicationLinks.bind(applicationMainCallsApi),
          serviceType,
        }))
        .with('CONTAINER', (serviceType) => ({
          query: containerMainCallsApi.listContainerLinks.bind(containerMainCallsApi),
          serviceType,
        }))
        .with('HELM', (serviceType) => ({ query: helmMainCallsApi.listHelmLinks.bind(helmMainCallsApi), serviceType }))
        .exhaustive()
      const response = await query(serviceId)
      return response.data.results
    },
  }),
  masterCredentials: ({
    serviceId,
    serviceType,
  }: {
    serviceId: string
    serviceType: Extract<ServiceType, 'DATABASE'>
  }) => ({
    queryKey: [serviceId, serviceType],
    async queryFn() {
      return match(serviceType)
        .with('DATABASE', async () => {
          return (await databaseMainCallsApi.getDatabaseMasterCredentials(serviceId)).data
        })
        .exhaustive()
    },
  }),
  buildAnalysis: ({
    serviceId,
    serviceType,
    executionId,
  }: {
    serviceId: string
    serviceType: BuildAnalysisServiceType
    // The deployment the state is read for: the API answers for the service, but its latest build changes with
    // each deployment, so a newer deployment page doesn't reuse the state cached for an older one
    executionId: string
  }) => ({
    queryKey: [serviceId, serviceType, executionId],
    async queryFn() {
      const response = await match(serviceType)
        .with('APPLICATION', () => applicationBuildAnalysisApi.getApplicationBuildAnalysis(serviceId))
        .with('JOB', () => jobBuildAnalysisApi.getJobBuildAnalysis(serviceId))
        .exhaustive()
      return response.data
    },
  }),
  defaultAdvancedSettings: ({ serviceType }: { serviceType: AdvancedSettingsServiceType }) => ({
    queryKey: [serviceType],
    async queryFn() {
      const { query } = match(serviceType)
        .with('APPLICATION', (serviceType) => ({
          query: applicationsApi.getDefaultApplicationAdvancedSettings.bind(applicationsApi),
          serviceType,
        }))
        .with('CONTAINER', (serviceType) => ({
          query: containersApi.getDefaultContainerAdvancedSettings.bind(containersApi),
          serviceType,
        }))
        .with('JOB', 'CRON_JOB', 'LIFECYCLE_JOB', (serviceType) => ({
          query: jobsApi.getDefaultJobAdvancedSettings.bind(jobsApi),
          serviceType,
        }))
        .with('HELM', (serviceType) => ({ query: helmsApi.getDefaultHelmAdvancedSettings.bind(helmsApi), serviceType }))
        .with('TERRAFORM', (serviceType) => ({
          query: terraformsApi.getDefaultTerraformAdvancedSettings.bind(terraformConfigurationApi),
          serviceType,
        }))
        .exhaustive()
      const response = await query()
      return response.data
    },
  }),
  advancedSettings: ({ serviceId, serviceType }: { serviceId: string; serviceType: AdvancedSettingsServiceType }) => ({
    queryKey: [serviceId, serviceType],
    async queryFn() {
      const { query } = match(serviceType)
        .with('APPLICATION', (serviceType) => ({
          query: applicationConfigurationApi.getAdvancedSettings.bind(applicationConfigurationApi),
          serviceType,
        }))
        .with('CONTAINER', (serviceType) => ({
          query: containerConfigurationApi.getContainerAdvancedSettings.bind(containerConfigurationApi),
          serviceType,
        }))
        .with('JOB', 'CRON_JOB', 'LIFECYCLE_JOB', (serviceType) => ({
          query: jobConfigurationApi.getJobAdvancedSettings.bind(jobConfigurationApi),
          serviceType,
        }))
        .with('HELM', (serviceType) => ({
          query: helmConfigurationApi.getHelmAdvancedSettings.bind(helmConfigurationApi),
          serviceType,
        }))
        .with('TERRAFORM', (serviceType) => ({
          query: terraformConfigurationApi.getTerraformAdvancedSettings.bind(terraformConfigurationApi),
          serviceType,
        }))
        .exhaustive()
      const response = await query(serviceId)
      return response.data
    },
  }),
  customDomains: ({
    serviceId,
    serviceType,
  }: {
    serviceId: string
    serviceType: Extract<ServiceType, 'APPLICATION' | 'CONTAINER' | 'HELM'>
  }) => ({
    queryKey: [serviceId, serviceType],
    async queryFn() {
      const { query } = match(serviceType)
        .with('APPLICATION', (serviceType) => ({
          query: customDomainApplicationApi.listApplicationCustomDomain.bind(customDomainApplicationApi),
          serviceType,
        }))
        .with('CONTAINER', (serviceType) => ({
          query: customDomainContainerApi.listContainerCustomDomain.bind(customDomainContainerApi),
          serviceType,
        }))
        .with('HELM', (serviceType) => ({
          query: customDomainHelmApi.listHelmCustomDomain.bind(customDomainHelmApi),
          serviceType,
        }))
        .exhaustive()
      const response = await query(serviceId)
      return response.data.results
    },
  }),
  checkCustomDomains: ({
    serviceId,
    serviceType,
  }: {
    serviceId: string
    serviceType: Extract<ServiceType, 'APPLICATION' | 'CONTAINER' | 'HELM'>
  }) => ({
    queryKey: [serviceId, serviceType],
    async queryFn() {
      const { query } = match(serviceType)
        .with('APPLICATION', (serviceType) => ({
          query: customDomainApplicationApi.checkApplicationCustomDomain.bind(customDomainApplicationApi),
          serviceType,
        }))
        .with('CONTAINER', (serviceType) => ({
          query: customDomainContainerApi.checkContainerCustomDomain.bind(customDomainContainerApi),
          serviceType,
        }))
        .with('HELM', (serviceType) => ({
          query: customDomainHelmApi.checkHelmCustomDomain.bind(customDomainHelmApi),
          serviceType,
        }))
        .exhaustive()
      const response = await query(serviceId)
      return response.data.results
    },
  }),
  gitWebhookStatus: (serviceId: string) => ({
    queryKey: [serviceId],
    async queryFn() {
      const response = await serviceMainCallsApi.getServiceGitWebhookStatus(serviceId)
      return response.data
    },
  }),
})

type CloneServiceRequest = {
  serviceId: string
  serviceType: EditableServiceType
  payload: _CloneServiceRequest
}

type DeploymentRestrictionRequest =
  | {
      serviceId: string
      serviceType: ApplicationType
      deploymentRestrictionId: string
      payload: ApplicationDeploymentRestrictionRequest
    }
  | {
      serviceId: string
      serviceType: ContainerType
      deploymentRestrictionId: string
      payload: ServiceDeploymentRestrictionRequest
    }
  | {
      serviceId: string
      serviceType: JobType
      deploymentRestrictionId: string
      payload: JobDeploymentRestrictionRequest
    }
  | {
      serviceId: string
      serviceType: HelmType
      deploymentRestrictionId: string
      payload: HelmDeploymentRestrictionRequest
    }
  | {
      serviceId: string
      serviceType: TerraformType
      deploymentRestrictionId: string
      payload: TerraformDeploymentRestrictionRequest
    }

type CreateServiceRequest = {
  environmentId: string
  payload:
    | ({
        serviceType: ApplicationType
      } & ApplicationRequest)
    | ({
        serviceType: ContainerType
      } & ContainerRequest)
    | ({
        serviceType: DatabaseType
      } & DatabaseRequest)
    | ({
        serviceType: JobType
      } & JobRequest)
    | ({
        serviceType: HelmType
      } & HelmRequest)
    | ({
        serviceType: TerraformType
      } & TerraformRequest)
    | ({
        serviceType: AgenticWorkflowType
      } & AgenticWorkflowRequest)
}

type CreateBlueprintRequest = {
  environmentId: string
  payload: BlueprintCreateRequest
  deploy?: boolean
}

type PreviewBlueprintUpdateRequest = {
  blueprintId: string
  payload: BlueprintUpdateRequest
}

type UpdateBlueprintRequest = {
  blueprintId: string
  payload: BlueprintUpdateRequest
}

type DeployBlueprintRequest = {
  blueprintId: string
}

type EditServiceRequest = {
  serviceId: string
  payload:
    | ({
        serviceType: ApplicationType
      } & ApplicationEditRequest)
    | ({
        serviceType: ContainerType
      } & ContainerRequest)
    | ({
        serviceType: DatabaseType
      } & DatabaseEditRequest)
    | ({
        serviceType: JobType
      } & JobRequest)
    | ({
        serviceType: HelmType
      } & HelmRequest)
    | ({
        serviceType: TerraformType
      } & TerraformRequest)
    | ({
        serviceType: AgenticWorkflowType
      } & AgenticWorkflowRequest)
}

type DeployRequest =
  | {
      serviceId: string
      serviceType: ApplicationType | ContainerType
      request?: ServiceDeployRequest
    }
  | {
      serviceId: string
      serviceType: JobType
      forceEvent?: JobForceEvent
      request?: ServiceDeployRequest
    }
  | {
      serviceId: string
      serviceType: HelmType
      request?: HelmDeployRequest
    }
  | {
      serviceId: string
      serviceType: DatabaseType
    }
  | {
      serviceId: string
      serviceType: TerraformType
      request?: TerraformDeployRequest
    }

type EditAdvancedSettingsRequest = {
  serviceId: string
  payload:
    | ({
        serviceType: ApplicationType
      } & ApplicationAdvancedSettings)
    | ({
        serviceType: ContainerType
      } & ContainerAdvancedSettings)
    | ({
        serviceType: JobType
      } & JobAdvancedSettings)
    | ({
        serviceType: HelmType
      } & HelmAdvancedSettings)
    | ({
        serviceType: TerraformType
      } & TerraformAdvancedSettings)
}

function isJson(value: string) {
  try {
    JSON.parse(value)
    return true
  } catch {
    return false
  }
}

export const mutations = {
  async startBuildAnalysis({
    serviceId,
    serviceType,
    executionId,
  }: {
    serviceId: string
    serviceType: BuildAnalysisServiceType
    executionId: string
  }) {
    const request = { execution_id: executionId }
    const response = await match(serviceType)
      .with('APPLICATION', () => applicationBuildAnalysisApi.startApplicationBuildAnalysis(serviceId, request))
      .with('JOB', () => jobBuildAnalysisApi.startJobBuildAnalysis(serviceId, request))
      .exhaustive()
    return response.data
  },
  async deployAgenticWorkflow({ agenticWorkflowId }: { agenticWorkflowId: string }) {
    const response = await agenticWorkflowsApi.deployAgenticWorkflow(agenticWorkflowId)
    return response.data
  },
  // Sent straight from the browser to the agent webhook, so the webhook must allow CORS for the Console origin.
  // Run history does not store request headers, so the content type is inferred from the stored body.
  // Runs without a stored payload (manual, scheduled) are replayed with an empty body.
  async replayAgenticWorkflowRun({ webhookUrl, payload }: { webhookUrl: string; payload?: string | null }) {
    let response: Response
    try {
      response = await fetch(webhookUrl, {
        method: 'POST',
        headers:
          typeof payload === 'string' ? { 'Content-Type': isJson(payload) ? 'application/json' : 'text/plain' } : {},
        body: typeof payload === 'string' ? payload : undefined,
        credentials: 'omit',
      })
    } catch {
      // The browser also rejects when the response lacks CORS headers, even if the webhook accepted the request.
      throw new Error(
        'Delivery could not be confirmed. The webhook may have received the request despite the browser error. Check the run history before replaying again.'
      )
    }
    if (!response.ok) {
      throw new Error(`The webhook responded with status ${response.status}.`)
    }
    return response
  },
  async cloneService({ serviceId, serviceType, payload }: CloneServiceRequest) {
    const { mutation } = match(serviceType)
      .with('APPLICATION', (serviceType) => ({
        mutation: applicationsApi.cloneApplication.bind(applicationsApi),
        serviceType,
      }))
      .with('CONTAINER', (serviceType) => ({ mutation: containersApi.cloneContainer.bind(containersApi), serviceType }))
      .with('DATABASE', (serviceType) => ({ mutation: databasesApi.cloneDatabase.bind(databasesApi), serviceType }))
      .with('JOB', 'CRON_JOB', 'LIFECYCLE_JOB', (serviceType) => ({
        mutation: jobsApi.cloneJob.bind(jobsApi),
        serviceType,
      }))
      .with('HELM', (serviceType) => ({ mutation: helmsApi.cloneHelm.bind(helmsApi), serviceType }))
      .with('TERRAFORM', (serviceType) => ({
        mutation: terraformsApi.cloneTerraform.bind(terraformsApi),
        serviceType,
      }))
      .with('AGENTIC_WORKFLOW', (serviceType) => ({
        mutation: () =>
          new Promise<never>(() => {
            // TODO: Add the Agentic Workflow clone request when supported.
          }),
        serviceType,
      }))
      .exhaustive()
    const response = await mutation(serviceId, payload)
    return response.data
  },
  async editDeploymentRestriction({
    serviceId,
    serviceType,
    deploymentRestrictionId,
    payload,
  }: DeploymentRestrictionRequest) {
    const { mutation } = match(serviceType)
      .with('APPLICATION', (serviceType) => ({
        mutation: applicationDeploymentRestrictionApi.editApplicationDeploymentRestriction.bind(
          applicationDeploymentRestrictionApi
        ),
        serviceType,
      }))
      .with('CONTAINER', (serviceType) => ({
        mutation: serviceMainCallsApi.editServiceDeploymentRestriction.bind(serviceMainCallsApi),
        serviceType,
      }))
      .with('JOB', (serviceType) => ({
        mutation: jobDeploymentRestrictionApi.editJobDeploymentRestriction.bind(jobDeploymentRestrictionApi),
        serviceType,
      }))
      .with('HELM', (serviceType) => ({
        mutation: helmDeploymentRestrictionApi.editHelmDeploymentRestriction.bind(helmDeploymentRestrictionApi),
        serviceType,
      }))
      .with('TERRAFORM', (serviceType) => ({
        mutation: terraformDeploymentRestrictionApi.editTerraformDeploymentRestriction.bind(
          terraformDeploymentRestrictionApi
        ),
        serviceType,
      }))
      .exhaustive()
    const response = await mutation(serviceId, deploymentRestrictionId, payload)
    return response.data
  },
  async createDeploymentRestriction({
    serviceId,
    serviceType,
    payload,
  }: Omit<DeploymentRestrictionRequest, 'deploymentRestrictionId'>) {
    const { mutation } = match(serviceType)
      .with('APPLICATION', (serviceType) => ({
        mutation: applicationDeploymentRestrictionApi.createApplicationDeploymentRestriction.bind(
          applicationDeploymentRestrictionApi
        ),
        serviceType,
      }))
      .with('CONTAINER', (serviceType) => ({
        mutation: serviceMainCallsApi.createServiceDeploymentRestriction.bind(serviceMainCallsApi),
        serviceType,
      }))
      .with('JOB', (serviceType) => ({
        mutation: jobDeploymentRestrictionApi.createJobDeploymentRestriction.bind(jobDeploymentRestrictionApi),
        serviceType,
      }))
      .with('HELM', (serviceType) => ({
        mutation: helmDeploymentRestrictionApi.createHelmDeploymentRestriction.bind(helmDeploymentRestrictionApi),
        serviceType,
      }))
      .with('TERRAFORM', (serviceType) => ({
        mutation: terraformDeploymentRestrictionApi.createTerraformDeploymentRestriction.bind(
          terraformDeploymentRestrictionApi
        ),
        serviceType,
      }))
      .exhaustive()
    const response = await mutation(serviceId, payload)
    return response.data
  },
  async deleteDeploymentRestriction({
    serviceId,
    serviceType,
    deploymentRestrictionId,
  }: Omit<DeploymentRestrictionRequest, 'payload'>) {
    const { mutation } = match(serviceType)
      .with('APPLICATION', (serviceType) => ({
        mutation: applicationDeploymentRestrictionApi.deleteApplicationDeploymentRestriction.bind(
          applicationDeploymentRestrictionApi
        ),
        serviceType,
      }))
      .with('CONTAINER', (serviceType) => ({
        mutation: serviceMainCallsApi.deleteServiceDeploymentRestriction.bind(serviceMainCallsApi),
        serviceType,
      }))
      .with('JOB', (serviceType) => ({
        mutation: jobDeploymentRestrictionApi.deleteJobDeploymentRestriction.bind(jobDeploymentRestrictionApi),
        serviceType,
      }))
      .with('HELM', (serviceType) => ({
        mutation: helmDeploymentRestrictionApi.deleteHelmDeploymentRestriction.bind(helmDeploymentRestrictionApi),
        serviceType,
      }))
      .with('TERRAFORM', (serviceType) => ({
        mutation: terraformDeploymentRestrictionApi.deleteTerraformDeploymentRestriction.bind(
          terraformDeploymentRestrictionApi
        ),
        serviceType,
      }))
      .exhaustive()
    const response = await mutation(serviceId, deploymentRestrictionId)
    return response.data
  },
  async deleteAllServices({
    environment,
    payload,
  }: {
    environment: Environment
    payload: EnvironmentServiceIdsAllRequest
  }) {
    const response = await environmentActionApi.deleteSelectedServices(environment.id, undefined, payload)
    return response.data
  },
  async deleteService({
    serviceId,
    serviceType,
    skipDestroy,
  }: {
    serviceId: string
    serviceType: EditableServiceType
    skipDestroy?: boolean
  }) {
    const { mutation } = match(serviceType)
      .with('APPLICATION', (serviceType) => ({
        mutation: applicationMainCallsApi.deleteApplication.bind(applicationMainCallsApi),
        serviceType,
      }))
      .with('CONTAINER', (serviceType) => ({
        mutation: containerMainCallsApi.deleteContainer.bind(containerMainCallsApi),
        serviceType,
      }))
      .with('DATABASE', (serviceType) => ({
        mutation: databaseMainCallsApi.deleteDatabase.bind(databaseMainCallsApi),
        serviceType,
      }))
      .with('JOB', 'CRON_JOB', 'LIFECYCLE_JOB', (serviceType) => ({
        mutation: jobMainCallsApi.deleteJob.bind(jobMainCallsApi),
        serviceType,
      }))
      .with('HELM', (serviceType) => ({ mutation: helmMainCallsApi.deleteHelm.bind(helmMainCallsApi), serviceType }))
      .with('TERRAFORM', (serviceType) => ({
        mutation: (serviceId: string) =>
          terraformMainCallsApi.deleteTerraform.bind(terraformMainCallsApi)(
            serviceId,
            undefined,
            undefined,
            skipDestroy ? 'SKIP_DESTROY' : undefined
          ),
        serviceType,
      }))
      .with('AGENTIC_WORKFLOW', (serviceType) => ({
        mutation: agenticWorkflowsApi.deleteAgenticWorkflow.bind(agenticWorkflowsApi),
        serviceType,
      }))
      .exhaustive()
    const response = await mutation(serviceId)
    return response.data
  },
  async createService({ environmentId, payload }: CreateServiceRequest) {
    const { mutation } = match(payload)
      .with({ serviceType: 'APPLICATION' }, (payload) => ({
        mutation: applicationsApi.createApplication.bind(applicationsApi, environmentId, payload),
        serviceType: 'APPLICATION' as const,
      }))
      .with({ serviceType: 'CONTAINER' }, (payload) => ({
        mutation: containersApi.createContainer.bind(containersApi, environmentId, payload),
        serviceType: 'CONTAINER' as const,
      }))
      .with({ serviceType: 'DATABASE' }, (payload) => ({
        mutation: databasesApi.createDatabase.bind(databasesApi, environmentId, payload),
        serviceType: 'DATABASE' as const,
      }))
      .with({ serviceType: 'JOB' }, (payload) => ({
        mutation: jobsApi.createJob.bind(jobsApi, environmentId, payload),
        serviceType: 'JOB' as const,
      }))
      .with({ serviceType: 'HELM' }, (payload) => ({
        mutation: helmsApi.createHelm.bind(helmsApi, environmentId, payload),
        serviceType: 'HELM' as const,
      }))
      .with({ serviceType: 'TERRAFORM' }, (payload) => ({
        mutation: terraformsApi.createTerraform.bind(terraformsApi, environmentId, payload),
        serviceType: 'TERRAFORM' as const,
      }))
      .with({ serviceType: 'AGENTIC_WORKFLOW' }, ({ serviceType, ...payload }) => ({
        mutation: agenticWorkflowsApi.createAgenticWorkflow.bind(agenticWorkflowsApi, environmentId, payload),
        serviceType,
      }))
      .exhaustive()
    const response = await mutation()
    return response.data
  },
  async createProjectBuild(projectId: string, payload: ServiceRequest) {
    const response = await serviceMainCallsApi.createService(projectId, payload)
    return response.data
  },
  async editProjectBuild(buildId: string, payload: BuildEditRequest) {
    await serviceMainCallsApi.editService(buildId, payload)
  },
  async deleteProjectBuild(buildId: string) {
    await serviceMainCallsApi.deleteService(buildId)
  },
  async createBlueprintDeployment({ environmentId, payload, deploy }: CreateBlueprintRequest) {
    const response = await blueprintApi.createBlueprintDeployment(environmentId, payload, deploy)
    return response.data
  },
  async previewBlueprintUpdate({ blueprintId, payload }: PreviewBlueprintUpdateRequest) {
    const response = await blueprintApi.previewBlueprintUpdate(blueprintId, payload)
    return response.data
  },
  async updateBlueprint({ blueprintId, payload }: UpdateBlueprintRequest) {
    const response = await blueprintApi.updateBlueprint(blueprintId, payload)
    return response.data
  },
  async deleteBlueprint({ blueprintId }: { blueprintId: string }) {
    await blueprintApi.deleteBlueprint(blueprintId)
  },
  async deployBlueprint({ blueprintId }: DeployBlueprintRequest) {
    const response = await blueprintApi.deployBlueprint(blueprintId)
    return response.data
  },
  async editService({ serviceId, payload }: EditServiceRequest) {
    const { mutation } = match(payload)
      .with({ serviceType: 'APPLICATION' }, ({ serviceType, ...payload }) => ({
        mutation: applicationMainCallsApi.editApplication.bind(applicationMainCallsApi, serviceId, payload),
        serviceType,
      }))
      .with({ serviceType: 'CONTAINER' }, ({ serviceType, ...payload }) => ({
        mutation: containerMainCallsApi.editContainer.bind(containerMainCallsApi, serviceId, payload),
        serviceType,
      }))
      .with({ serviceType: 'DATABASE' }, ({ serviceType, ...payload }) => ({
        mutation: databaseMainCallsApi.editDatabase.bind(databaseMainCallsApi, serviceId, payload),
        serviceType,
      }))
      .with({ serviceType: 'JOB' }, ({ serviceType, ...payload }) => ({
        mutation: jobMainCallsApi.editJob.bind(jobMainCallsApi, serviceId, payload),
        serviceType,
      }))
      .with({ serviceType: 'HELM' }, ({ serviceType, ...payload }) => ({
        mutation: helmMainCallsApi.editHelm.bind(helmMainCallsApi, serviceId, payload),
        serviceType,
      }))
      .with({ serviceType: 'TERRAFORM' }, ({ serviceType, ...payload }) => ({
        mutation: terraformMainCallsApi.editTerraform.bind(terraformMainCallsApi, serviceId, payload),
        serviceType,
      }))
      .with({ serviceType: 'AGENTIC_WORKFLOW' }, ({ serviceType, ...payload }) => ({
        mutation: agenticWorkflowsApi.editAgenticWorkflow.bind(agenticWorkflowsApi, serviceId, payload),
        serviceType,
      }))
      .exhaustive()
    const response = await mutation()
    return response.data
  },
  async restartAllServices({ environment, payload }: { environment: Environment; payload: RebootServicesRequest }) {
    const response = await environmentActionApi.rebootServices(environment.id, payload)
    return response.data
  },
  async restartService({ serviceId, serviceType }: { serviceId: string; serviceType: EditableServiceType }) {
    const { mutation } = match(serviceType)
      .with('APPLICATION', (serviceType) => ({
        mutation: applicationActionsApi.rebootApplication.bind(applicationActionsApi),
        serviceType,
      }))
      .with('CONTAINER', (serviceType) => ({
        mutation: containerActionsApi.rebootContainer.bind(containerActionsApi),
        serviceType,
      }))
      .with('DATABASE', (serviceType) => ({
        mutation: databaseActionsApi.rebootDatabase.bind(databaseActionsApi),
        serviceType,
      }))
      .with('JOB', 'CRON_JOB', 'LIFECYCLE_JOB', (serviceType) => ({
        mutation: serviceMainCallsApi.redeployService.bind(serviceMainCallsApi),
        serviceType,
      }))
      .with('HELM', (serviceType) => ({
        mutation: helmActionsApi.redeployHelm.bind(helmActionsApi),
        serviceType,
      }))
      .with('TERRAFORM', (serviceType) => ({
        mutation: terraformActionsApi.redeployTerraform.bind(terraformActionsApi),
        serviceType,
      }))
      .with('AGENTIC_WORKFLOW', (serviceType) => ({
        mutation: () =>
          new Promise<never>(() => {
            // TODO: Add the Agentic Workflow restart request when supported.
          }),
        serviceType,
      }))
      .exhaustive()
    const response = await mutation(serviceId)
    return response.data
  },
  async deployAllServices({ environment, payload }: { environment: Environment; payload: DeployAllRequest }) {
    const result = await environmentActionApi.deployAllServices(environment.id, payload)
    return result.data
  },
  async deployService(props: DeployRequest) {
    const { mutation } = match(props)
      .with({ serviceType: P.union('APPLICATION', 'CONTAINER') }, ({ serviceId, serviceType, request }) => ({
        mutation: serviceMainCallsApi.deployService.bind(serviceMainCallsApi, serviceId, undefined, request),
        serviceType,
      }))
      .with({ serviceType: 'DATABASE' }, ({ serviceId, serviceType }) => ({
        mutation: databaseActionsApi.deployDatabase.bind(databaseActionsApi, serviceId),
        serviceType,
      }))
      .with({ serviceType: 'JOB' }, ({ serviceId, serviceType, forceEvent, request }) => ({
        mutation: serviceMainCallsApi.deployService.bind(serviceMainCallsApi, serviceId, forceEvent, request),
        serviceType,
      }))
      .with({ serviceType: 'HELM' }, ({ serviceId, serviceType, request }) => ({
        mutation: helmActionsApi.deployHelm.bind(helmActionsApi, serviceId, undefined, request),
        serviceType,
      }))
      .with({ serviceType: 'TERRAFORM' }, ({ serviceId, serviceType, request }) => ({
        mutation: terraformActionsApi.deployTerraform.bind(terraformActionsApi, serviceId, request),
        serviceType,
      }))
      .exhaustive()
    const response = await mutation()
    return response.data
  },
  async stopAllServices({
    environment,
    payload,
  }: {
    environment: Environment
    payload: EnvironmentServiceIdsAllRequest
  }) {
    const response = await environmentActionApi.stopSelectedServices(environment.id, payload)
    return response.data
  },
  async uninstallAllServices({
    environment,
    payload,
  }: {
    environment: Environment
    payload: EnvironmentServiceIdsAllRequest
  }) {
    const response = await environmentActionApi.uninstallSelectedServices(environment.id, payload)
    return response.data
  },
  async stopService({ serviceId, serviceType }: { serviceId: string; serviceType: EditableServiceType }) {
    const { mutation } = match(serviceType)
      .with('APPLICATION', 'CONTAINER', 'JOB', 'CRON_JOB', 'LIFECYCLE_JOB', (serviceType) => ({
        mutation: serviceMainCallsApi.stopService.bind(serviceMainCallsApi),
        serviceType,
      }))
      .with('DATABASE', (serviceType) => ({
        mutation: databaseActionsApi.stopDatabase.bind(databaseActionsApi),
        serviceType,
      }))
      .with('HELM', (serviceType) => ({ mutation: helmActionsApi.stopHelm.bind(helmActionsApi), serviceType }))
      .with('TERRAFORM', (serviceType) => ({
        mutation: () => ({ data: { deployment_request_id: 'id', id: 'id' } }),
        serviceType,
      }))
      .with('AGENTIC_WORKFLOW', (serviceType) => ({
        mutation: () =>
          new Promise<never>(() => {
            // TODO: Add the Agentic Workflow stop request when supported.
          }),
        serviceType,
      }))
      .exhaustive()
    const response = await mutation(serviceId)
    return response.data
  },
  async uninstallService({
    serviceId,
    serviceType,
    skipDestroy,
  }: {
    serviceId: string
    serviceType: EditableServiceType
    skipDestroy?: boolean
  }) {
    const { mutation } = match(serviceType)
      .with('APPLICATION', 'CONTAINER', 'JOB', 'CRON_JOB', 'LIFECYCLE_JOB', (serviceType) => ({
        mutation: serviceMainCallsApi.uninstallService.bind(serviceMainCallsApi),
        serviceType,
      }))
      .with('DATABASE', (serviceType) => ({
        mutation: databaseActionsApi.uninstallDatabase.bind(databaseActionsApi),
        serviceType,
      }))
      .with('HELM', (serviceType) => ({ mutation: helmActionsApi.uninstallHelm.bind(helmActionsApi), serviceType }))
      .with('TERRAFORM', (serviceType) => ({
        mutation: (serviceId: string) =>
          terraformActionsApi.uninstallTerraform.bind(terraformActionsApi)(
            serviceId,
            skipDestroy ? 'SKIP_DESTROY' : undefined
          ),
        serviceType,
      }))
      .with('AGENTIC_WORKFLOW', (serviceType) => ({
        mutation: () =>
          new Promise<never>(() => {
            // TODO: Add the Agentic Workflow uninstall request when supported.
          }),
        serviceType,
      }))
      .exhaustive()
    const response = await mutation(serviceId)
    return response.data
  },
  async cancelDeploymentService({ environmentId, force = false }: { environmentId: string; force?: boolean }) {
    const result = await environmentActionApi.cancelEnvironmentDeployment(environmentId, { force_cancel: force })
    return result.data
  },
  async cancelDeploymentQueueService({ deploymentRequestId }: { deploymentRequestId: string }) {
    const result = await deploymentQueueActionsApi.cancelDeploymentRequest(deploymentRequestId)
    return result.data
  },
  async editAdvancedSettings({ serviceId, payload }: EditAdvancedSettingsRequest) {
    const { mutation } = match(payload)
      .with({ serviceType: 'APPLICATION' }, ({ serviceType, ...payload }) => ({
        mutation: applicationConfigurationApi.editAdvancedSettings.bind(
          applicationConfigurationApi,
          serviceId,
          payload
        ),
        serviceType,
      }))
      .with({ serviceType: 'CONTAINER' }, ({ serviceType, ...payload }) => ({
        mutation: containerConfigurationApi.editContainerAdvancedSettings.bind(
          containerConfigurationApi,
          serviceId,
          payload
        ),
        serviceType,
      }))
      .with({ serviceType: 'JOB' }, ({ serviceType, ...payload }) => ({
        mutation: jobConfigurationApi.editJobAdvancedSettings.bind(jobConfigurationApi, serviceId, payload),
        serviceType,
      }))
      .with({ serviceType: 'HELM' }, ({ serviceType, ...payload }) => ({
        mutation: helmConfigurationApi.editHelmAdvancedSettings.bind(helmConfigurationApi, serviceId, payload),
        serviceType,
      }))
      .with({ serviceType: 'TERRAFORM' }, ({ serviceType, ...payload }) => ({
        mutation: terraformConfigurationApi.editTerraformAdvancedSettings.bind(
          terraformConfigurationApi,
          serviceId,
          payload
        ),
        serviceType,
      }))
      .exhaustive()
    const response = await mutation()
    return response.data
  },
  async createCustomDomain({
    serviceId,
    serviceType,
    payload,
  }: {
    serviceId: string
    serviceType: Extract<ServiceType, 'APPLICATION' | 'CONTAINER' | 'HELM'>
    payload: CustomDomainRequest
  }) {
    const { mutation } = match(serviceType)
      .with('APPLICATION', () => ({
        mutation: customDomainApplicationApi.createApplicationCustomDomain.bind(customDomainApplicationApi),
        serviceType,
      }))
      .with('CONTAINER', () => ({
        mutation: customDomainContainerApi.createContainerCustomDomain.bind(customDomainContainerApi),
        serviceType,
      }))
      .with('HELM', () => ({
        mutation: customDomainHelmApi.createHelmCustomDomain.bind(customDomainHelmApi),
        serviceType,
      }))
      .exhaustive()
    const response = await mutation(serviceId, payload)
    return response.data
  },
  async editCustomDomain({
    serviceId,
    serviceType,
    customDomainId,
    payload,
  }: {
    serviceId: string
    serviceType: Extract<ServiceType, 'APPLICATION' | 'CONTAINER' | 'HELM'>
    customDomainId: string
    payload: CustomDomainRequest
  }) {
    const { mutation } = match(serviceType)
      .with('APPLICATION', () => ({
        mutation: customDomainApplicationApi.editCustomDomain.bind(customDomainApplicationApi),
        serviceType,
      }))
      .with('CONTAINER', () => ({
        mutation: customDomainContainerApi.editContainerCustomDomain.bind(customDomainContainerApi),
        serviceType,
      }))
      .with('HELM', () => ({
        mutation: customDomainHelmApi.editHelmCustomDomain.bind(customDomainHelmApi),
        serviceType,
      }))
      .exhaustive()
    const response = await mutation(serviceId, customDomainId, payload)
    return response.data
  },
  async deleteCustomDomain({
    serviceId,
    serviceType,
    customDomainId,
  }: {
    serviceId: string
    serviceType: Extract<ServiceType, 'APPLICATION' | 'CONTAINER' | 'HELM'>
    customDomainId: string
  }) {
    const { mutation } = match(serviceType)
      .with('APPLICATION', (serviceType) => ({
        mutation: customDomainApplicationApi.deleteCustomDomain.bind(customDomainApplicationApi),
        serviceType,
      }))
      .with('CONTAINER', (serviceType) => ({
        mutation: customDomainContainerApi.deleteContainerCustomDomain.bind(customDomainContainerApi),
        serviceType,
      }))
      .with('HELM', (serviceType) => ({
        mutation: customDomainHelmApi.deleteHelmCustomDomain.bind(customDomainHelmApi),
        serviceType,
      }))
      .exhaustive()
    const response = await mutation(serviceId, customDomainId)
    return response.data
  },
  async cleanFailedJobs({ environmentId, payload }: { environmentId: string; payload: CleanFailedJobsRequest }) {
    const response = await environmentActionApi.cleanFailedJobs(environmentId, payload)
    return response.data
  },
  async syncGitWebhook({ serviceId }: { serviceId: string }) {
    const response = await serviceMainCallsApi.syncServiceGitWebhook(serviceId)
    return response.data
  },
}

export type ServicesKeys = inferQueryKeys<typeof services>
