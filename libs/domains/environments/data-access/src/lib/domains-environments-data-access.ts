import { createQueryKeys, type inferQueryKeys } from '@lukemorales/query-key-factory'
import {
  type CloneEnvironmentRequest,
  type CreateEnvironmentRequest,
  DatabasesApi,
  DeploymentQueueActionsApi,
  DeploymentStageMainCallsApi,
  type DeploymentStageRequest,
  type DeploymentStageWithServicesStatuses,
  type DockerfileCheckRequest,
  EnvironmentActionsApi,
  type EnvironmentAllowedTrafficSourcesRequest,
  EnvironmentApi,
  EnvironmentDeploymentHistoryApi,
  EnvironmentDeploymentRuleApi,
  type EnvironmentDeploymentRuleEditRequest,
  type EnvironmentEditRequest,
  EnvironmentExportApi,
  EnvironmentMainCallsApi,
  EnvironmentNetworkApi,
  type EnvironmentStatus,
  EnvironmentsApi,
  LifecycleTemplateMainCallsApi,
  OrganizationMainCallsApi,
} from 'qovery-typescript-axios'
import { type ServiceActionDetailsDto } from 'qovery-ws-typescript-axios'
import { type RunningState } from '@qovery/shared/enums'

const environmentsApi = new EnvironmentsApi()
const environmentApi = new EnvironmentApi()
const environmentMainCallsApi = new EnvironmentMainCallsApi()
const environmentNetworkApi = new EnvironmentNetworkApi()
const environmentDeploymentsApi = new EnvironmentDeploymentHistoryApi()
const environmentActionApi = new EnvironmentActionsApi()
const environmentExportApi = new EnvironmentExportApi()
const environmentDeploymentRulesApi = new EnvironmentDeploymentRuleApi()
const databasesApi = new DatabasesApi()
const deploymentStageMainCallApi = new DeploymentStageMainCallsApi()
const lifecycleTemplateMainCallsApi = new LifecycleTemplateMainCallsApi()
const deploymentQueueActionsApi = new DeploymentQueueActionsApi()
const organizationApi = new OrganizationMainCallsApi()

/** A read outside the query cache, which would join a read already in flight that may predate the call. */
export async function readAllowedTrafficSources({ environmentId }: { environmentId: string }) {
  const result = await environmentNetworkApi.getEnvironmentAllowedTrafficSources(environmentId)
  return result.data
}

export type EnvironmentRunningStatusScope = 'environment' | 'project'

export interface EnvironmentRunningStatusQueryParams {
  environmentId: string
  scope?: EnvironmentRunningStatusScope
  clusterId?: string
  projectId?: string
}

function getEnvironmentRunningStatusQueryKey({
  environmentId,
  scope = 'environment',
  clusterId,
  projectId,
}: EnvironmentRunningStatusQueryParams) {
  if (scope === 'project') {
    return [environmentId, scope, clusterId, projectId] as const
  }

  return [environmentId, scope] as const
}

export const environments = createQueryKeys('environments', {
  // NOTE: Value is set by WebSocket
  deploymentStatus: (environmentId: string) => ({
    queryKey: [environmentId],
    async queryFn() {
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      return new Promise<EnvironmentStatus | null>(() => {})
    },
  }),
  // NOTE: Value is set by WebSocket
  deploymentStages: (environmentId: string) => ({
    queryKey: [environmentId],
    async queryFn() {
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      return new Promise<DeploymentStageWithServicesStatuses[] | null>(() => {})
    },
  }),
  // NOTE: Value is set by WebSocket
  runningStatus: (params: EnvironmentRunningStatusQueryParams) => ({
    queryKey: getEnvironmentRunningStatusQueryKey(params),
    queryFn() {
      return new Promise<{ state: RunningState; triggered_action: ServiceActionDetailsDto | undefined } | null>(
        // eslint-disable-next-line @typescript-eslint/no-empty-function
        () => {}
      )
    },
  }),

  details: ({ environmentId }: { environmentId: string }) => ({
    queryKey: [environmentId],
    async queryFn() {
      const result = await environmentMainCallsApi.getEnvironment(environmentId)
      return result.data
    },
  }),
  networkIsolationStatus: ({ environmentId }: { environmentId: string }) => ({
    queryKey: [environmentId],
    async queryFn() {
      const result = await environmentMainCallsApi.getEnvironmentNetworkIsolationStatus(environmentId)
      return result.data
    },
  }),
  allowedTrafficSources: ({ environmentId }: { environmentId: string }) => ({
    queryKey: [environmentId],
    queryFn: () => readAllowedTrafficSources({ environmentId }),
  }),
  allowedTrafficSourceCandidates: ({ environmentId }: { environmentId: string }) => ({
    queryKey: [environmentId],
    async queryFn() {
      const result = await environmentNetworkApi.listEnvironmentAllowedTrafficSourceCandidates(environmentId)
      return result.data
    },
  }),
  listStatuses: (projectId: string) => ({
    queryKey: [projectId],
    async queryFn() {
      const result = await environmentsApi.getProjectEnvironmentsStatus(projectId)
      return result.data.results ?? []
    },
  }),
  listLinks: ({ environmentId }: { environmentId: string }) => ({
    queryKey: [environmentId],
    async queryFn() {
      const result = await environmentApi.listEnvironmentServicesLinks(environmentId)
      return result.data.results ?? []
    },
  }),
  // Every environment of the organization, across its projects.
  listByOrganization: ({ organizationId }: { organizationId: string }) => ({
    queryKey: [organizationId],
    async queryFn() {
      const result = await organizationApi.listEnvironmentsByOrganizationId(organizationId)
      return result.data.results ?? []
    },
  }),
  list: ({ projectId }: { projectId: string }) => ({
    queryKey: [projectId],
    async queryFn() {
      const result = await environmentsApi.listEnvironment(projectId)
      return result.data.results
    },
  }),
  // A dry run changes nothing: it is read like any other query.
  routingModeMigrationPlan: ({ environmentId }: { environmentId: string }) => ({
    queryKey: [environmentId],
    async queryFn() {
      const result = await environmentActionApi.migrateEnvironmentRoutingMode(environmentId, true)
      return result.data
    },
  }),
  listDeploymentStages: ({ environmentId }: { environmentId: string }) => ({
    queryKey: [environmentId],
    async queryFn() {
      const result = await deploymentStageMainCallApi.listEnvironmentDeploymentStage(environmentId)
      return result.data.results
    },
  }),
  deploymentHistory: ({ environmentId }: { environmentId: string }) => ({
    queryKey: [environmentId],
    async queryFn() {
      const result = await environmentDeploymentsApi.listEnvironmentDeploymentHistory(environmentId)
      return result.data.results
    },
  }),
  deploymentHistoryV2: ({ environmentId, pageSize }: { environmentId: string; pageSize?: number }) => ({
    queryKey: [environmentId, pageSize],
    async queryFn() {
      const result = await environmentDeploymentsApi.listEnvironmentDeploymentHistoryV2(environmentId, pageSize)
      return result.data.results
    },
  }),
  deploymentQueue: ({ environmentId }: { environmentId: string }) => ({
    queryKey: [environmentId],
    async queryFn() {
      const result = await environmentMainCallsApi.listDeploymentRequestByEnvironmentId(environmentId)
      return result.data.results
    },
  }),
  listDatabaseConfigurations: ({ environmentId }: { environmentId: string }) => ({
    queryKey: [environmentId],
    async queryFn() {
      const result = await databasesApi.listEnvironmentDatabaseConfig(environmentId)
      return result.data.results
    },
  }),
  deploymentRule: ({ environmentId }: { environmentId: string }) => ({
    queryKey: [environmentId],
    async queryFn() {
      const result = await environmentDeploymentRulesApi.getEnvironmentDeploymentRule(environmentId)
      return result.data
    },
  }),
  listLifecycleTemplates: ({ environmentId }: { environmentId: string }) => ({
    queryKey: [environmentId],
    async queryFn() {
      const result = await lifecycleTemplateMainCallsApi.listEnvironmentLifecycleTemplates(environmentId)
      return result.data.results
    },
  }),
  lifecycleTemplate: ({ environmentId, templateId }: { environmentId: string; templateId: string }) => ({
    queryKey: [environmentId, templateId],
    async queryFn() {
      const result = await lifecycleTemplateMainCallsApi.getEnvironmentLifecycleTemplate(environmentId, templateId)
      return result.data
    },
  }),
})

export const mutations = {
  async createEnvironment({ projectId, payload }: { projectId: string; payload: CreateEnvironmentRequest }) {
    const result = await environmentsApi.createEnvironment(projectId, payload)
    return result.data
  },
  async editEnvironment({ environmentId, payload }: { environmentId: string; payload: EnvironmentEditRequest }) {
    const result = await environmentMainCallsApi.editEnvironment(environmentId, payload)
    return result.data
  },
  async editAllowedTrafficSources({
    environmentId,
    payload,
  }: {
    environmentId: string
    payload: EnvironmentAllowedTrafficSourcesRequest
  }) {
    const result = await environmentNetworkApi.editEnvironmentAllowedTrafficSources(environmentId, payload)
    return result.data
  },
  async cloneEnvironment({ environmentId, payload }: { environmentId: string; payload: CloneEnvironmentRequest }) {
    const result = await environmentActionApi.cloneEnvironment(environmentId, payload)
    return result.data
  },
  async deployEnvironment({ environmentId }: { environmentId: string }) {
    const result = await environmentActionApi.deployEnvironment(environmentId)
    return result.data
  },
  async migrateEnvironmentRoutingMode({ environmentId }: { environmentId: string }) {
    const result = await environmentActionApi.migrateEnvironmentRoutingMode(environmentId, false)
    return result.data
  },
  async stopEnvironment({ environmentId }: { environmentId: string }) {
    const result = await environmentActionApi.stopEnvironment(environmentId)
    return result.data
  },
  async uninstallEnvironment({ environmentId }: { environmentId: string }) {
    const result = await environmentActionApi.uninstallEnvironment(environmentId)
    return result.data
  },
  async cancelDeploymentEnvironment({ environmentId }: { environmentId: string }) {
    const result = await environmentActionApi.cancelEnvironmentDeployment(environmentId, { force_cancel: false })
    return result.data
  },
  async cancelDeploymentQueueEnvironment({ deploymentRequestId }: { deploymentRequestId: string }) {
    const result = await deploymentQueueActionsApi.cancelDeploymentRequest(deploymentRequestId)
    return result.data
  },
  async deleteEnvironment({ environmentId }: { environmentId: string }) {
    const result = await environmentMainCallsApi.deleteEnvironment(environmentId)
    return result.data
  },
  async exportTerraform({ environmentId }: { environmentId: string }) {
    const result = await environmentExportApi.exportEnvironmentConfigurationIntoTerraform(environmentId, {
      responseType: 'blob',
    })
    return result.data
  },
  async attachServiceToDeploymentStage({
    prevStage,
    stageId,
    serviceId,
    isSkipped = false,
  }: {
    prevStage?: { serviceId: string; stageId: string; isSkipped?: boolean }
    stageId: string
    serviceId: string
    isSkipped?: boolean
  }) {
    if (isSkipped && prevStage && prevStage.stageId !== stageId) {
      await deploymentStageMainCallApi.attachServiceToDeploymentStage(stageId, serviceId)
    }
    const result = await deploymentStageMainCallApi.attachServiceToDeploymentStage(
      stageId,
      serviceId,
      isSkipped ? { is_skipped: true } : undefined
    )
    return result.data.results
  },
  async moveDeploymentStage({
    after,
    stageId,
    targetStageId,
  }: {
    after: boolean
    stageId: string
    targetStageId: string
  }) {
    let result
    if (after) {
      result = await deploymentStageMainCallApi.moveAfterDeploymentStage(stageId, targetStageId)
    } else {
      result = await deploymentStageMainCallApi.moveBeforeDeploymentStage(stageId, targetStageId)
    }
    return result.data.results
  },
  async createDeploymentStage({ environmentId, payload }: { environmentId: string; payload: DeploymentStageRequest }) {
    const result = await deploymentStageMainCallApi.createEnvironmentDeploymentStage(environmentId, payload)
    return result.data
  },
  async editDeploymentStage({ stageId, payload }: { stageId: string; payload: DeploymentStageRequest }) {
    const result = await deploymentStageMainCallApi.editDeploymentStage(stageId, payload)
    return result.data
  },
  async deleteDeploymentStage({ stageId }: { stageId: string }) {
    const result = await deploymentStageMainCallApi.deleteDeploymentStage(stageId)
    return result.data
  },
  async editDeploymentRule({
    environmentId,
    deploymentRuleId,
    payload,
  }: {
    environmentId: string
    deploymentRuleId: string
    payload: EnvironmentDeploymentRuleEditRequest
  }) {
    const result = await environmentDeploymentRulesApi.editEnvironmentDeploymentRule(
      environmentId,
      deploymentRuleId,
      payload
    )
    return result.data
  },
  async checkDockerfile({
    environmentId,
    dockerfileCheckRequest,
  }: {
    environmentId: string
    dockerfileCheckRequest: DockerfileCheckRequest
  }) {
    const result = await environmentApi.checkDockerfile(environmentId, dockerfileCheckRequest)
    return result.data
  },
}

export type EnvironmentsKeys = inferQueryKeys<typeof environments>
