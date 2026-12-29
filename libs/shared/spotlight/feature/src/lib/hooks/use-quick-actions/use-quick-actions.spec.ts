import { renderHook } from '@qovery/shared/util-tests'
import { useQuickActions } from './use-quick-actions'

const ORGANIZATION_ID = '2b4d6f8a-0c2e-4a6c-8e0a-2c4e6a8c0e2a'
const PROJECT_ID = '3f8c5e2a-1b4d-4c6e-9a7f-0d2e4b6c8a1f'
const ENVIRONMENT_ID = '7a1d9c3e-5f2b-4e8a-b6c4-2e9f1a3d5b7c'
const SERVICE_ID = 'c4e6a8b0-2d4f-4a6c-8e0b-4f6a8c0e2b4d'
const CLUSTER_ID = '8d0f2b4d-6f8b-4d0f-a2b4-0f2b4d6f8b0d'

let mockMatches: Record<string, Record<string, string>> = {}
let mockServiceType: string | undefined

jest.mock('../use-service-type/use-service-type', () => ({
  useServiceType: () => ({ data: mockServiceType }),
}))

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useMatchRoute:
    () =>
    ({ to }: { to: string }) =>
      mockMatches[to] ?? false,
}))

const serviceRoute = '/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId'
const environmentRoute = '/organization/$organizationId/project/$projectId/environment/$environmentId'
const projectRoute = '/organization/$organizationId/project/$projectId'
const clusterRoute = '/organization/$organizationId/cluster/$clusterId'

const auditLogsAction = () => {
  const { result } = renderHook(() => useQuickActions())
  return result.current.find(({ label }) => label === 'See audit logs')
}

describe('useQuickActions audit logs', () => {
  const projectParams = { organizationId: ORGANIZATION_ID, projectId: PROJECT_ID }
  const environmentParams = { ...projectParams, environmentId: ENVIRONMENT_ID }

  const serviceMatches = () => ({
    [serviceRoute]: { ...environmentParams, serviceId: SERVICE_ID },
    [environmentRoute]: environmentParams,
    [projectRoute]: projectParams,
  })

  beforeEach(() => {
    mockServiceType = undefined
  })

  it.each(['APPLICATION', 'DATABASE', 'AGENTIC_WORKFLOW'])('should open the Audit Logs tab of a %s service', (type) => {
    mockServiceType = type
    mockMatches = serviceMatches()

    expect(auditLogsAction()).toEqual({
      label: 'See audit logs',
      iconName: 'clock-rotate-left',
      link: `/organization/${ORGANIZATION_ID}/project/${PROJECT_ID}/environment/${ENVIRONMENT_ID}/service/${SERVICE_ID}/audit-logs`,
    })
  })

  it.each([
    ['an ArgoCD app, which has no audit rows', 'ARGOCD_APP'],
    ['a service whose type is not known yet', undefined],
  ])('should offer no audit logs on %s', (_, type) => {
    mockServiceType = type
    mockMatches = serviceMatches()

    const { result } = renderHook(() => useQuickActions())

    expect(result.current.map(({ label }) => label)).toEqual(['See deployment logs', 'See live logs'])
  })

  it('should open the Audit Logs tab of the environment', () => {
    mockMatches = { [environmentRoute]: environmentParams, [projectRoute]: projectParams }

    expect(auditLogsAction()).toEqual({
      label: 'See audit logs',
      iconName: 'clock-rotate-left',
      link: `/organization/${ORGANIZATION_ID}/project/${PROJECT_ID}/environment/${ENVIRONMENT_ID}/audit-logs`,
    })
  })

  it('should open the Audit Logs tab of the project', () => {
    mockMatches = { [projectRoute]: projectParams }

    expect(auditLogsAction()).toEqual({
      label: 'See audit logs',
      iconName: 'clock-rotate-left',
      link: `/organization/${ORGANIZATION_ID}/project/${PROJECT_ID}/audit-logs`,
    })
  })

  it('should keep the cluster on the organization audit logs, filtered on it', () => {
    mockMatches = { [clusterRoute]: { organizationId: ORGANIZATION_ID, clusterId: CLUSTER_ID } }

    expect(auditLogsAction()?.link).toBe(
      `/organization/${ORGANIZATION_ID}/audit-logs/general?targetType=CLUSTER&targetId=${CLUSTER_ID}`
    )
  })
})
