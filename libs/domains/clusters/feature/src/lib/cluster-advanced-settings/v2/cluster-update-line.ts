import { type Cluster, type ClusterDeploymentStatusEnum, type ClusterStateEnum } from 'qovery-typescript-axios'
import { isDeleteAvailable, isDeployAvailable, isRedeployAvailable, isUpdateAvailable } from '@qovery/shared/util-js'

export type ClusterUpdateLine = 'waiting' | 'updating' | 'never-deployed' | 'stopped' | 'failed'

export type SavedToast = 'update-running' | 'applied'

export interface ClusterUpdateState {
  deploymentStatus?: ClusterDeploymentStatusEnum
  status?: ClusterStateEnum
  isDeployed?: boolean
}

export type UpdateCluster = Pick<Cluster, 'kubernetes' | 'is_catalog_managed'>

export const DEPLOY_FORBIDDEN_MESSAGE = 'Someone with the right to deploy must update the cluster.'

const IN_PROGRESS_STATUSES = new Set<ClusterStateEnum>([
  'BUILDING',
  'CANCELING',
  'DELETE_QUEUED',
  'DELETING',
  'DEPLOYING',
  'DEPLOYMENT_QUEUED',
  'DRY_RUN',
  'QUEUED',
  'RESTARTING',
  'RESTART_QUEUED',
  'STOPPING',
  'STOP_QUEUED',
])

// A queued update already holds its copy of the settings: a save after it waits for the next one.
const UPDATE_RUNNING_STATUSES = new Set<ClusterStateEnum>(['BUILDING', 'DEPLOYING', 'DEPLOYMENT_QUEUED', 'QUEUED'])

const UPDATE_FAILED_STATUSES = new Set<ClusterStateEnum>(['BUILD_ERROR', 'DEPLOYMENT_ERROR', 'INVALID_CREDENTIALS'])

export function isFinalClusterStatus(status: ClusterStateEnum): boolean {
  return !IN_PROGRESS_STATUSES.has(status)
}

export function isUpdateRunning(status: ClusterStateEnum | undefined): boolean {
  return status !== undefined && UPDATE_RUNNING_STATUSES.has(status)
}

export function clusterUpdateLine({
  deploymentStatus,
  status,
  isDeployed,
}: ClusterUpdateState): ClusterUpdateLine | undefined {
  if (status === undefined) return undefined
  if (isUpdateRunning(status)) return 'updating'
  // A dry run applies nothing: saved changes still wait for the next update.
  if (!isFinalClusterStatus(status) && status !== 'DRY_RUN') return undefined
  if (!isDeployed || deploymentStatus === 'NEVER_DEPLOYED') return 'never-deployed'
  if (status === 'STOPPED') return deploymentStatus === 'OUT_OF_DATE' ? 'stopped' : undefined
  // A failed update can still leave the cluster UP_TO_DATE.
  if (UPDATE_FAILED_STATUSES.has(status)) return 'failed'
  return deploymentStatus === 'OUT_OF_DATE' ? 'waiting' : undefined
}

// The same check as the header's Update entry in `cluster-actions.tsx`, once the cluster is deployed and settled.
export function offersClusterUpdate(cluster: UpdateCluster, { status, isDeployed }: ClusterUpdateState): boolean {
  if (status === undefined || !isDeployed || !isFinalClusterStatus(status)) return false
  if (cluster.kubernetes === 'SELF_MANAGED' && !cluster.is_catalog_managed) return false
  const headerMenuShown = isDeployAvailable(status) || isDeleteAvailable(status) || isUpdateAvailable(status)
  return headerMenuShown && isRedeployAvailable(status)
}

export function savedToast(status: ClusterStateEnum | undefined): SavedToast {
  return isUpdateRunning(status) ? 'update-running' : 'applied'
}

interface DeployFailure {
  response?: { status?: number; data?: { detail?: unknown } }
}

export function deployProblemText(error: unknown): string | undefined {
  const response = (error as DeployFailure | undefined)?.response
  if (response?.status === 403) return DEPLOY_FORBIDDEN_MESSAGE
  const detail = response?.data?.detail
  if (response?.status === 400 && typeof detail === 'string' && detail !== '') return detail
  return undefined
}
