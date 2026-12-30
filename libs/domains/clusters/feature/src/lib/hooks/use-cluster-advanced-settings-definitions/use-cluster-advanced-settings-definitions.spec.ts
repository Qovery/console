import { useQuery } from '@tanstack/react-query'
import { type AxiosResponse } from 'axios'
import { AdvancedSettingsApi, type ClusterAdvancedSettingsDefinitionsResponse } from 'qovery-typescript-axios'
import { renderHook } from '@qovery/shared/util-tests'
import { useClusterAdvancedSettingsDefinitions } from './use-cluster-advanced-settings-definitions'

jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual('@tanstack/react-query'),
  useQuery: jest.fn(),
}))

const mockUseQuery = useQuery as jest.Mock

describe('useClusterAdvancedSettingsDefinitions', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('keeps the definitions for the whole session', () => {
    renderHook(() => useClusterAdvancedSettingsDefinitions())

    const options = mockUseQuery.mock.calls.at(-1)[0]
    expect(options.queryKey).toEqual(['clusters', 'advancedSettingsDefinitions'])
    expect(options.staleTime).toBe(Infinity)
  })

  it('fetches the definitions without ifNoneMatch', async () => {
    const definitions: ClusterAdvancedSettingsDefinitionsResponse = { categories: [], settings: [] }
    const spy = jest
      .spyOn(AdvancedSettingsApi.prototype, 'getClusterAdvancedSettingsDefinitions')
      .mockResolvedValue({ data: definitions } as AxiosResponse<ClusterAdvancedSettingsDefinitionsResponse>)
    renderHook(() => useClusterAdvancedSettingsDefinitions())

    const result = await mockUseQuery.mock.calls.at(-1)[0].queryFn()

    expect(spy).toHaveBeenCalledWith()
    expect(result).toBe(definitions)
  })
})
