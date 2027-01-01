import { createQueryKeys } from '@lukemorales/query-key-factory'
import {
  AdvancedSettingsApi,
  type AdvancedSettingsPatchRequest,
  ArgoCDApi,
  type ArgoCdCredentialsRequest,
  CloudVendorEnum,
  type Cluster,
  type ClusterAdvancedSettings,
  type ClusterCloudProviderInfoRequest,
  type ClusterDeleteMode,
  ClusterDeploymentHistoryApi,
  type ClusterDnsProviderRequest,
  ClusterOperatorApi,
  type ClusterOperatorUpdateRequest,
  type ClusterRequest,
  type ClusterRoutingTableRequest,
  ClustersApi,
  KubernetesEnum,
  OrganizationMainCallsApi,
  SecretManagerAccessApi,
  type SelfManagedClusterRequest,
} from 'qovery-typescript-axios'
import { type ClusterMetricsDto, type ClusterStatusDto } from 'qovery-ws-typescript-axios'
import { isHttpStatus } from '@qovery/shared/utils'

const clusterApi = new ClustersApi()
const advancedSettingsApi = new AdvancedSettingsApi()
const clusterDeploymentHistoryApi = new ClusterDeploymentHistoryApi()
const clusterOperatorApi = new ClusterOperatorApi()
const argoCdApi = new ArgoCDApi()
const secretManagerApi = new SecretManagerAccessApi()
const organizationApi = new OrganizationMainCallsApi()

export function isClusterEksManaged(cluster: Cluster): boolean {
  return cluster.cloud_provider === CloudVendorEnum.AWS && cluster.kubernetes === KubernetesEnum.MANAGED
}

export const clusters = createQueryKeys('clusters', {
  list: ({ organizationId }: { organizationId: string }) => ({
    queryKey: [organizationId],
    async queryFn() {
      const response = await clusterApi.listOrganizationCluster(organizationId)
      return response.data.results
    },
  }),
  listStatuses: ({ organizationId }: { organizationId: string }) => ({
    queryKey: [organizationId],
    async queryFn() {
      const response = await clusterApi.getOrganizationClusterStatus(organizationId)
      return response.data.results
    },
  }),
  status: ({ organizationId, clusterId }: { organizationId: string; clusterId: string }) => ({
    queryKey: [organizationId, clusterId],
    async queryFn() {
      const response = await clusterApi.getClusterStatus(organizationId, clusterId)
      return response.data
    },
  }),
  operatorStatus: ({ organizationId, clusterId }: { organizationId: string; clusterId: string }) => ({
    queryKey: [organizationId, clusterId],
    async queryFn() {
      try {
        const response = await clusterOperatorApi.getClusterOperatorStatus(organizationId, clusterId)
        return response.data
      } catch (error) {
        // No Operator state: the cluster is not enrolled in the Engine v2 Operator path.
        if (isHttpStatus(error, 404)) return null
        throw error
      }
    },
  }),
  operatorBootstrap: ({ organizationId, clusterId }: { organizationId: string; clusterId: string }) => ({
    queryKey: [organizationId, clusterId],
    async queryFn() {
      const response = await clusterOperatorApi.getClusterOperatorBootstrap(organizationId, clusterId)
      return response.data
    },
  }),
  eksAnywhereCommits: ({ organizationId, clusterId }: { organizationId: string; clusterId: string }) => ({
    queryKey: [organizationId, clusterId],
    async queryFn() {
      const response = await clusterApi.listEksAnywhereCommits(organizationId, clusterId)
      return response.data.results ?? []
    },
  }),
  routingTable: ({ organizationId, clusterId }: { organizationId: string; clusterId: string }) => ({
    queryKey: [organizationId, clusterId],
    async queryFn() {
      const response = await clusterApi.getRoutingTable(organizationId, clusterId)
      return response.data.results
    },
  }),
  cloudProviderInfo: ({ organizationId, clusterId }: { organizationId: string; clusterId: string }) => ({
    queryKey: [organizationId, clusterId],
    async queryFn() {
      const response = await clusterApi.getOrganizationCloudProviderInfo(organizationId, clusterId)
      return response.data
    },
  }),
  dnsProvider: ({ clusterId }: { clusterId: string }) => ({
    queryKey: [clusterId],
    async queryFn() {
      const response = await clusterApi.getClusterDnsProvider(clusterId)
      return response.data
    },
  }),
  advancedSettings: ({ organizationId, clusterId }: { organizationId: string; clusterId: string }) => ({
    queryKey: [organizationId, clusterId],
    async queryFn() {
      const response = await clusterApi.getClusterAdvancedSettings(organizationId, clusterId)
      return response.data
    },
  }),
  defaultAdvancedSettings: {
    queryKey: null,
    async queryFn() {
      const response = await clusterApi.getDefaultClusterAdvancedSettings()
      return response.data
    },
  },
  advancedSettingsDefinitions: {
    queryKey: null,
    async queryFn() {
      // No ifNoneMatch: axios rejects the 304 it would bring back.
      const response = await advancedSettingsApi.getClusterAdvancedSettingsDefinitions()
      return response.data
    },
  },
  advancedSettingsContext: ({ organizationId, clusterId }: { organizationId: string; clusterId: string }) => ({
    queryKey: [organizationId, clusterId],
    async queryFn() {
      const response = await clusterApi.getClusterAdvancedSettingsContext(organizationId, clusterId)
      return response.data
    },
  }),
  logs: ({ organizationId, clusterId }: { organizationId: string; clusterId: string }) => ({
    queryKey: [organizationId, clusterId],
    async queryFn() {
      const response = await clusterApi.listClusterLogs(organizationId, clusterId)
      return response.data.results
    },
  }),
  deploymentHistory: ({
    organizationId,
    clusterId,
    pageSize,
  }: {
    organizationId: string
    clusterId: string
    pageSize?: number
  }) => ({
    queryKey: [organizationId, clusterId, pageSize],
    async queryFn() {
      const response = await clusterDeploymentHistoryApi.listClusterDeploymentHistoryV2(
        organizationId,
        clusterId,
        pageSize
      )
      return response.data.results ?? []
    },
  }),
  deploymentLogs: ({
    organizationId,
    clusterId,
    deploymentId,
  }: {
    organizationId: string
    clusterId: string
    deploymentId: string
  }) => ({
    queryKey: [organizationId, clusterId, deploymentId],
    async queryFn() {
      const response = await clusterDeploymentHistoryApi.listClusterDeploymentLogs(
        organizationId,
        clusterId,
        deploymentId
      )
      return response.data.results
    },
  }),
  kubeconfig: ({ organizationId, clusterId }: { organizationId: string; clusterId: string }) => ({
    queryKey: [organizationId, clusterId],
    async queryFn() {
      const response = await clusterApi.getClusterKubeconfig(organizationId, clusterId)
      return response.data
    },
  }),
  argoCdCredentials: ({ clusterId }: { clusterId: string }) => ({
    queryKey: [clusterId],
    async queryFn() {
      const response = await argoCdApi.getArgoCdCredentials(clusterId)
      return response.data
    },
  }),

  listSecretManagerSecretsFromProvider: ({
    secretManagerAccessId,
    namePrefix,
  }: {
    secretManagerAccessId: string
    namePrefix?: string
  }) => ({
    queryKey: [secretManagerAccessId, namePrefix],
    async queryFn() {
      const response = await secretManagerApi.listUpstreamSecretsFromSecretProvider(secretManagerAccessId, namePrefix)
      return response.data
    },
  }),
  listSecretManagerAssociatedServices: ({ secretManagerAccessId }: { secretManagerAccessId: string }) => ({
    queryKey: [secretManagerAccessId],
    async queryFn() {
      const response = await secretManagerApi.listSecretManagerAccessExternalSecrets(secretManagerAccessId)
      return response.data.results
    },
  }),
  listServices: ({ organizationId, clusterId }: { organizationId: string; clusterId: string }) => ({
    queryKey: [organizationId, clusterId],
    async queryFn() {
      const response = await organizationApi.listServicesByOrganizationId(
        organizationId,
        undefined,
        undefined,
        clusterId
      )
      return response.data.results
    },
  }),
  runningStatus: ({ organizationId, clusterId }: { organizationId: string; clusterId: string }) => ({
    queryKey: [organizationId, clusterId],
    // NOTE: Value is set by WebSocket
    queryFn() {
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      return new Promise<ClusterStatusDto | null>(() => {})
    },
  }),
  metrics: ({ organizationId, clusterId }: { organizationId: string; clusterId: string }) => ({
    queryKey: [organizationId, clusterId],
    // NOTE: Value is set by WebSocket
    queryFn() {
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      return new Promise<ClusterMetricsDto | null>(() => {})
    },
  }),
})

export const mutations = {
  async updateClusterOperator({
    organizationId,
    clusterId,
    chartVersion,
    imageVersion,
  }: {
    organizationId: string
    clusterId: string
    chartVersion: ClusterOperatorUpdateRequest['chart_version']
    imageVersion?: ClusterOperatorUpdateRequest['image_version']
  }) {
    const response = await clusterOperatorApi.updateClusterOperator(organizationId, clusterId, {
      chart_version: chartVersion,
      image_version: imageVersion,
    })
    return response.data
  },
  async createSelfManagedCluster({
    organizationId,
    clusterRequest,
  }: {
    organizationId: string
    clusterRequest: SelfManagedClusterRequest
  }) {
    const response = await clusterApi.createSelfManagedCluster(organizationId, clusterRequest)
    return response.data
  },
  async createCluster({ organizationId, clusterRequest }: { organizationId: string; clusterRequest: ClusterRequest }) {
    const response = await clusterApi.createCluster(organizationId, clusterRequest)
    return response.data
  },
  async editCluster({
    organizationId,
    clusterId,
    clusterRequest,
  }: {
    organizationId: string
    clusterId: string
    clusterRequest: ClusterRequest
  }) {
    const response = await clusterApi.editCluster(organizationId, clusterId, clusterRequest)
    return response.data
  },
  async deleteCluster({
    organizationId,
    clusterId,
    clusterDeleteMode,
  }: {
    organizationId: string
    clusterId: string
    clusterDeleteMode: ClusterDeleteMode
  }) {
    const response = await clusterApi.deleteCluster(organizationId, clusterId, clusterDeleteMode)
    return response.data
  },
  async deployCluster({
    organizationId,
    clusterId,
    dryRun,
  }: {
    organizationId: string
    clusterId: string
    dryRun?: boolean
  }) {
    const response = await clusterApi.deployCluster(organizationId, clusterId, dryRun)
    return response.data
  },
  async updateEksAnywhereCommit({
    organizationId,
    clusterId,
    commitId,
  }: {
    organizationId: string
    clusterId: string
    commitId: string
  }) {
    const response = await clusterApi.updateEksAnywhereCommit(organizationId, clusterId, {
      commit_id: commitId,
    })
    return response.data
  },
  async eksAnywhereClusterJwt({ organizationId, clusterId }: { organizationId: string; clusterId: string }) {
    const response = await clusterApi.getEksAnywhereClusterJwt(organizationId, clusterId)
    return response.data.jwt
  },
  async stopCluster({ organizationId, clusterId }: { organizationId: string; clusterId: string }) {
    const response = await clusterApi.stopCluster(organizationId, clusterId)
    return response.data
  },
  async editAdvancedSettings({
    organizationId,
    clusterId,
    clusterAdvancedSettings,
  }: {
    organizationId: string
    clusterId: string
    clusterAdvancedSettings: ClusterAdvancedSettings
  }) {
    const response = await clusterApi.editClusterAdvancedSettings(organizationId, clusterId, clusterAdvancedSettings)
    return response.data
  },
  async patchAdvancedSettings({
    organizationId,
    clusterId,
    patchRequest,
  }: {
    organizationId: string
    clusterId: string
    patchRequest: AdvancedSettingsPatchRequest
  }) {
    const response = await clusterApi.patchClusterAdvancedSettings(organizationId, clusterId, patchRequest)
    return response.data
  },
  async editCloudProviderInfo({
    organizationId,
    clusterId,
    cloudProviderInfoRequest,
  }: {
    organizationId: string
    clusterId: string
    cloudProviderInfoRequest: ClusterCloudProviderInfoRequest
  }) {
    const response = await clusterApi.specifyClusterCloudProviderInfo(
      organizationId,
      clusterId,
      cloudProviderInfoRequest
    )
    return response.data
  },
  async editDnsProvider({
    clusterId,
    clusterDnsProviderRequest,
  }: {
    clusterId: string
    clusterDnsProviderRequest: ClusterDnsProviderRequest
  }) {
    const response = await clusterApi.editClusterDnsProvider(clusterId, clusterDnsProviderRequest)
    return response.data
  },
  async editRoutingTable({
    organizationId,
    clusterId,
    routingTableRequest,
  }: {
    organizationId: string
    clusterId: string
    routingTableRequest: ClusterRoutingTableRequest
  }) {
    const response = await clusterApi.editRoutingTable(organizationId, clusterId, routingTableRequest)
    return response.data
  },
  async kubeconfig({ organizationId, clusterId }: { organizationId: string; clusterId: string }) {
    const response = await clusterApi.getClusterKubeconfig(organizationId, clusterId)
    return response.data
  },
  async editKubeconfig({
    organizationId,
    clusterId,
    payload,
  }: {
    organizationId: string
    clusterId: string
    payload: string
  }) {
    const response = await clusterApi.editClusterKubeconfig(organizationId, clusterId, payload)
    return response.data
  },
  async installationHelmValues({ organizationId, clusterId }: { organizationId: string; clusterId: string }) {
    const response = await clusterApi.getInstallationHelmValues(organizationId, clusterId)
    return response.data
  },
  async upgradeCluster({ clusterId }: { clusterId: string }) {
    const response = await clusterApi.upgradeCluster(clusterId)
    return response.data
  },
  async checkArgoCdConnection({
    clusterId,
    argoCdCredentialsRequest,
  }: {
    clusterId: string
    argoCdCredentialsRequest: ArgoCdCredentialsRequest
  }) {
    const response = await argoCdApi.checkArgoCdConnection(clusterId, argoCdCredentialsRequest)
    return response.data
  },
  async saveArgoCdCredentials({
    clusterId,
    argoCdCredentialsRequest,
  }: {
    clusterId: string
    argoCdCredentialsRequest: ArgoCdCredentialsRequest
  }) {
    const response = await argoCdApi.saveArgoCdCredentials(clusterId, argoCdCredentialsRequest)
    return response.data
  },
  async deleteArgoCdCredentials({ clusterId }: { clusterId: string }) {
    await argoCdApi.deleteArgoCdCredentials(clusterId)
  },
}
