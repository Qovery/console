import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type AxiosResponse } from 'axios'
import { EnvironmentMainCallsApi, type EnvironmentNetworkIsolationStatusResponse } from 'qovery-typescript-axios'
import { type PropsWithChildren } from 'react'
import { renderHook, waitFor } from '@qovery/shared/util-tests'
import { useNetworkIsolationStatus } from './use-network-isolation-status'

afterEach(() => {
  jest.restoreAllMocks()
})

describe('useNetworkIsolationStatus', () => {
  it('reads the status of the environment', async () => {
    const getStatus = jest
      .spyOn(EnvironmentMainCallsApi.prototype, 'getEnvironmentNetworkIsolationStatus')
      .mockResolvedValue({
        data: { isolated: true, state: 'APPLIED', reason: null },
      } as AxiosResponse<EnvironmentNetworkIsolationStatusResponse>)
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )

    const { result } = renderHook(() => useNetworkIsolationStatus({ environmentId: 'environment-id' }), { wrapper })

    await waitFor(() => expect(result.current.data).toEqual({ isolated: true, state: 'APPLIED', reason: null }))
    expect(getStatus).toHaveBeenCalledWith('environment-id')
  })
})
