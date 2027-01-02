import { type ClusterDeploymentStatusEnum, type ClusterStateEnum } from 'qovery-typescript-axios'
import {
  DEPLOY_FORBIDDEN_MESSAGE,
  type UpdateCluster,
  clusterUpdateLine,
  deployProblemText,
  isFinalClusterStatus,
  offersClusterUpdate,
  savedToast,
} from './cluster-update-line'

const MANAGED: UpdateCluster = { kubernetes: 'MANAGED', is_catalog_managed: false }

describe('clusterUpdateLine', () => {
  it.each<[string, ClusterDeploymentStatusEnum | undefined, ClusterStateEnum | undefined, boolean, string | undefined]>(
    [
      ['OUT_OF_DATE and final: waiting', 'OUT_OF_DATE', 'DEPLOYED', true, 'waiting'],
      ['OUT_OF_DATE after a failed stop: waiting', 'OUT_OF_DATE', 'STOP_ERROR', true, 'waiting'],
      ['UP_TO_DATE and final: no line', 'UP_TO_DATE', 'DEPLOYED', true, undefined],
      ['no deployment status yet: no line', undefined, 'DEPLOYED', true, undefined],
      ['no live status yet: no line', 'OUT_OF_DATE', undefined, true, undefined],
      ['an update running: updating', 'OUT_OF_DATE', 'DEPLOYING', true, 'updating'],
      ['an update running on an UP_TO_DATE cluster: updating', 'UP_TO_DATE', 'DEPLOYING', true, 'updating'],
      ['an update queued: updating', 'OUT_OF_DATE', 'DEPLOYMENT_QUEUED', true, 'updating'],
      ['an update queued before its build: updating', 'OUT_OF_DATE', 'QUEUED', true, 'updating'],
      ['an update building: updating', 'OUT_OF_DATE', 'BUILDING', true, 'updating'],
      ['a dry run on an OUT_OF_DATE cluster: waiting', 'OUT_OF_DATE', 'DRY_RUN', true, 'waiting'],
      ['a dry run on an UP_TO_DATE cluster: no line', 'UP_TO_DATE', 'DRY_RUN', true, undefined],
      ['a stop running: no line', 'OUT_OF_DATE', 'STOPPING', true, undefined],
      ['a delete running: no line', 'OUT_OF_DATE', 'DELETING', true, undefined],
      ['never deployed: never-deployed', 'NEVER_DEPLOYED', 'READY', false, 'never-deployed'],
      ['a first install that failed: never-deployed', 'NEVER_DEPLOYED', 'DEPLOYMENT_ERROR', false, 'never-deployed'],
      ['a first install running: updating', 'NEVER_DEPLOYED', 'DEPLOYING', false, 'updating'],
      ['stopped with saved changes: stopped', 'OUT_OF_DATE', 'STOPPED', true, 'stopped'],
      ['stopped and UP_TO_DATE: no line', 'UP_TO_DATE', 'STOPPED', true, undefined],
      ['last update failed: failed', 'OUT_OF_DATE', 'DEPLOYMENT_ERROR', true, 'failed'],
      ['last update failed on an UP_TO_DATE cluster: failed', 'UP_TO_DATE', 'DEPLOYMENT_ERROR', true, 'failed'],
      ['invalid credentials: failed', 'OUT_OF_DATE', 'INVALID_CREDENTIALS', true, 'failed'],
      ['last update failed at its build: failed', 'OUT_OF_DATE', 'BUILD_ERROR', true, 'failed'],
    ]
  )('%s', (_, deploymentStatus, status, isDeployed, expected) => {
    expect(clusterUpdateLine({ deploymentStatus, status, isDeployed })).toBe(expected)
  })
})

describe('isFinalClusterStatus', () => {
  it.each<[ClusterStateEnum, boolean]>([
    ['DEPLOYED', true],
    ['DEPLOYMENT_ERROR', true],
    ['STOPPED', true],
    ['READY', true],
    ['BUILD_ERROR', true],
    ['DEPLOYING', false],
    ['DEPLOYMENT_QUEUED', false],
    ['BUILDING', false],
    ['QUEUED', false],
    ['DRY_RUN', false],
    ['STOPPING', false],
    ['CANCELING', false],
  ])('%s: %s', (status, expected) => {
    expect(isFinalClusterStatus(status)).toBe(expected)
  })
})

describe('offersClusterUpdate', () => {
  it.each<[string, UpdateCluster, ClusterStateEnum | undefined, boolean, boolean]>([
    ['deployed', MANAGED, 'DEPLOYED', true, true],
    ['last update failed', MANAGED, 'DEPLOYMENT_ERROR', true, true],
    [
      'EKS Anywhere, as the header',
      { kubernetes: 'PARTIALLY_MANAGED', is_catalog_managed: false },
      'DEPLOYED',
      true,
      true,
    ],
    ['self-managed from the catalog', { kubernetes: 'SELF_MANAGED', is_catalog_managed: true }, 'DEPLOYED', true, true],
    [
      'self-managed: the header has no Update',
      { kubernetes: 'SELF_MANAGED', is_catalog_managed: false },
      'DEPLOYED',
      true,
      false,
    ],
    ['stopped', MANAGED, 'STOPPED', true, false],
    ['never deployed', MANAGED, 'READY', false, false],
    ['deployed status on a cluster never deployed', MANAGED, 'DEPLOYMENT_ERROR', false, false],
    ['last update failed at its build', MANAGED, 'BUILD_ERROR', true, true],
    ['an update running', MANAGED, 'DEPLOYING', true, false],
    ['an update building', MANAGED, 'BUILDING', true, false],
    ['a dry run running, as the header', MANAGED, 'DRY_RUN', true, false],
    ['queued: the header shows no menu', MANAGED, 'QUEUED', true, false],
    ['no live status yet', MANAGED, undefined, true, false],
  ])('%s: %s', (_, cluster, status, isDeployed, expected) => {
    expect(offersClusterUpdate(cluster, { status, isDeployed })).toBe(expected)
  })
})

describe('savedToast', () => {
  it.each<[ClusterStateEnum | undefined, string]>([
    ['DEPLOYED', 'applied'],
    ['STOPPED', 'applied'],
    [undefined, 'applied'],
    ['DEPLOYING', 'update-running'],
    ['DEPLOYMENT_QUEUED', 'update-running'],
    ['QUEUED', 'update-running'],
    ['BUILDING', 'update-running'],
    ['BUILD_ERROR', 'applied'],
    ['DRY_RUN', 'applied'],
  ])('%s: %s', (status, expected) => {
    expect(savedToast(status)).toBe(expected)
  })
})

describe('deployProblemText', () => {
  it.each<[string, unknown, string | undefined]>([
    ['a 403', { response: { status: 403, data: { detail: 'Forbidden' } } }, DEPLOY_FORBIDDEN_MESSAGE],
    [
      'a 400 with its message',
      { response: { status: 400, data: { detail: 'Cluster <b>is</b> locked' } } },
      'Cluster <b>is</b> locked',
    ],
    ['a 400 without a message', { response: { status: 400, data: {} } }, undefined],
    [
      'a 400 with a message that is not text',
      { response: { status: 400, data: { detail: { text: 'x' } } } },
      undefined,
    ],
    ['a 500', { response: { status: 500, data: { detail: 'Boom' } } }, undefined],
    ['a network failure', { message: 'Network Error' }, undefined],
    ['nothing', undefined, undefined],
  ])('%s', (_, error, expected) => {
    expect(deployProblemText(error)).toBe(expected)
  })
})
