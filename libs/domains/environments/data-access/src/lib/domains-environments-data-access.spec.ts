import { AxiosHeaders } from 'axios'
import {
  EnvironmentExportApi,
  type OrganizationEnvironmentResponse,
  OrganizationMainCallsApi,
} from 'qovery-typescript-axios'
import { environments, mutations } from './domains-environments-data-access'

describe('mutations.exportTerraform', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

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
  afterEach(() => {
    jest.restoreAllMocks()
  })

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
