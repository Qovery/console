import { AxiosHeaders, type AxiosResponse } from 'axios'
import {
  type EnvironmentAllowedTrafficSourceCandidatesResponse,
  type EnvironmentAllowedTrafficSourcesResponse,
  EnvironmentExportApi,
  EnvironmentNetworkApi,
  type OrganizationEnvironmentResponse,
  OrganizationMainCallsApi,
} from 'qovery-typescript-axios'
import { environments, mutations } from './domains-environments-data-access'

const allowedTrafficSources: EnvironmentAllowedTrafficSourcesResponse = {
  cluster_id: 'cluster-1',
  cluster_name: 'production',
  isolation: { isolated: true, state: 'PENDING_REDEPLOY', reason: 'SETTINGS_CHANGED' },
  sources: [
    {
      kind: 'PROJECT',
      id: 'project-1',
      name: 'payments',
      visible: true,
      project_id: null,
      project_name: null,
      cluster_id: null,
      cluster_name: null,
      environment_count_on_cluster: 2,
      state: 'PENDING_REDEPLOY',
      reason: 'CHANGED_SINCE_LAST_DEPLOY',
    },
  ],
  removed_since_last_deploy: [],
}

afterEach(() => {
  jest.restoreAllMocks()
})

describe('allowed traffic sources', () => {
  it('reads the list of the environment', async () => {
    const getList = jest
      .spyOn(EnvironmentNetworkApi.prototype, 'getEnvironmentAllowedTrafficSources')
      .mockResolvedValue({ data: allowedTrafficSources } as AxiosResponse<EnvironmentAllowedTrafficSourcesResponse>)

    const query = environments.allowedTrafficSources({ environmentId: 'env-1' })
    const result = await query.queryFn({} as Parameters<typeof query.queryFn>[0])

    expect(getList).toHaveBeenCalledWith('env-1')
    expect(result).toEqual(allowedTrafficSources)
  })

  it('reads the candidates of the environment', async () => {
    const candidates: EnvironmentAllowedTrafficSourceCandidatesResponse = {
      environments: [{ id: 'env-2', name: 'api', project_id: 'project-1', project_name: 'payments' }],
      projects: [{ id: 'project-1', name: 'payments', environment_count_on_cluster: 2 }],
    }
    const listCandidates = jest
      .spyOn(EnvironmentNetworkApi.prototype, 'listEnvironmentAllowedTrafficSourceCandidates')
      .mockResolvedValue({ data: candidates } as AxiosResponse<EnvironmentAllowedTrafficSourceCandidatesResponse>)

    const query = environments.allowedTrafficSourceCandidates({ environmentId: 'env-1' })
    const result = await query.queryFn({} as Parameters<typeof query.queryFn>[0])

    expect(listCandidates).toHaveBeenCalledWith('env-1')
    expect(result).toEqual(candidates)
  })

  it('replaces the whole list and returns it as saved', async () => {
    const editList = jest
      .spyOn(EnvironmentNetworkApi.prototype, 'editEnvironmentAllowedTrafficSources')
      .mockResolvedValue({ data: allowedTrafficSources } as AxiosResponse<EnvironmentAllowedTrafficSourcesResponse>)
    const payload = { sources: [{ kind: 'PROJECT' as const, id: 'project-1' }] }

    const result = await mutations.editAllowedTrafficSources({ environmentId: 'env-1', payload })

    expect(editList).toHaveBeenCalledWith('env-1', payload)
    expect(result).toEqual(allowedTrafficSources)
  })
})

describe('mutations.exportTerraform', () => {
  it.each([true, false])('should exclude secrets even if a caller supplies exportSecrets=%s', async (exportSecrets) => {
    const archive = new File(['terraform'], 'terraform.zip', { type: 'application/zip' })
    const exportConfiguration = jest
      .spyOn(EnvironmentExportApi.prototype, 'exportEnvironmentConfigurationIntoTerraform')
      .mockResolvedValue({
        data: archive,
        status: 200,
        statusText: 'OK',
        headers: {},
        config: { headers: new AxiosHeaders() },
      })
    const request = { environmentId: '111', exportSecrets }

    const result = await mutations.exportTerraform(request)

    expect(exportConfiguration).toHaveBeenCalledWith('111', { responseType: 'blob' })
    expect(result).toBe(archive)
  })
})

describe('environments.listByOrganization', () => {
  it('lists the environments of every project of the organization', async () => {
    const results = [{ id: 'env', name: 'production', project: { id: 'project' } }] as OrganizationEnvironmentResponse[]
    const list = jest
      .spyOn(OrganizationMainCallsApi.prototype, 'listEnvironmentsByOrganizationId')
      .mockResolvedValueOnce({
        data: { results },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: { headers: new AxiosHeaders() },
      })
      .mockResolvedValueOnce({
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config: { headers: new AxiosHeaders() },
      })
    const query = environments.listByOrganization({ organizationId: 'org' })

    expect(query.queryKey).toEqual(['environments', 'listByOrganization', 'org'])
    expect(await query.queryFn({} as Parameters<typeof query.queryFn>[0])).toEqual(results)
    // A response without results is an empty list.
    expect(await query.queryFn({} as Parameters<typeof query.queryFn>[0])).toEqual([])
    expect(list).toHaveBeenCalledWith('org')
  })
})
