import { useQuery } from '@tanstack/react-query'
import { type AxiosResponse } from 'axios'
import { type AdvancedSettingsContextResponse, ClustersApi } from 'qovery-typescript-axios'
import { renderHook } from '@qovery/shared/util-tests'
import { useClusterAdvancedSettingsContext } from './use-cluster-advanced-settings-context'

jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual('@tanstack/react-query'),
  useQuery: jest.fn(),
}))

const mockUseQuery = useQuery as jest.Mock

describe('useClusterAdvancedSettingsContext', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('reads the context of the given cluster', async () => {
    const context: AdvancedSettingsContextResponse = { settings: [{ key: 'loki.log_retention_in_week' }] }
    const spy = jest
      .spyOn(ClustersApi.prototype, 'getClusterAdvancedSettingsContext')
      .mockResolvedValue({ data: context } as AxiosResponse<AdvancedSettingsContextResponse>)
    renderHook(() => useClusterAdvancedSettingsContext({ organizationId: 'org-1', clusterId: 'cluster-1' }))

    const options = mockUseQuery.mock.calls.at(-1)[0]
    const result = await options.queryFn()

    expect(options.queryKey).toEqual(['clusters', 'advancedSettingsContext', 'org-1', 'cluster-1'])
    expect(spy).toHaveBeenCalledWith('org-1', 'cluster-1')
    expect(result).toBe(context)
  })
})
