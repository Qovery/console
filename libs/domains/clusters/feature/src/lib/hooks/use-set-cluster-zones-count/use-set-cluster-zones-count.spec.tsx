import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { type PropsWithChildren } from 'react'
import { mutations } from '@qovery/domains/clusters/data-access'
import { useSetClusterZonesCount } from './use-set-cluster-zones-count'

jest.mock('@qovery/domains/clusters/data-access', () => ({
  mutations: { editAdvancedSettings: jest.fn() },
}))

jest.mock('@qovery/state/util-queries', () => ({
  queries: {
    clusters: {
      advancedSettings: () => ({
        queryKey: ['advancedSettings'],
        queryFn: () => Promise.resolve({ 'aws.vpc.flow_logs_retention_days': 30 }),
      }),
    },
  },
}))

const mockEditAdvancedSettings = mutations.editAdvancedSettings as jest.Mock

function renderUseSetClusterZonesCount() {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return renderHook(() => useSetClusterZonesCount(), { wrapper })
}

const variables = { organizationId: 'org-1', clusterId: 'cluster-1', zonesCount: 1 }

describe('useSetClusterZonesCount', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('writes the zones count over the stored advanced settings', async () => {
    mockEditAdvancedSettings.mockResolvedValue({ 'cluster.zones_count': 1 })
    const { result } = renderUseSetClusterZonesCount()

    await act(() => result.current.mutateAsync(variables))

    expect(mockEditAdvancedSettings).toHaveBeenCalledWith({
      organizationId: 'org-1',
      clusterId: 'cluster-1',
      clusterAdvancedSettings: { 'aws.vpc.flow_logs_retention_days': 30, 'cluster.zones_count': 1 },
    })
  })

  it.each([
    ['ignores the field', {}],
    ['returns another value', { 'cluster.zones_count': 3 }],
  ])('fails when the API %s, so the creation flow does not deploy', async (_, response) => {
    mockEditAdvancedSettings.mockResolvedValue(response)
    const { result } = renderUseSetClusterZonesCount()

    let error: Error | undefined
    await act(async () => {
      await result.current.mutateAsync(variables).catch((e: Error) => {
        error = e
      })
    })

    expect(error?.message).toContain('The number of availability zones was not saved')
  })
})
