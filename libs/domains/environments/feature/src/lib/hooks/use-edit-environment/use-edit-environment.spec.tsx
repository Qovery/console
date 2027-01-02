import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type AxiosResponse } from 'axios'
import { type Environment, EnvironmentMainCallsApi } from 'qovery-typescript-axios'
import { type PropsWithChildren } from 'react'
import { act, renderHook } from '@qovery/shared/util-tests'
import { queries } from '@qovery/state/util-queries'
import { useEditEnvironment } from './use-edit-environment'

afterEach(() => {
  jest.restoreAllMocks()
})

describe('useEditEnvironment', () => {
  it('invalidates the network isolation status and the allowed traffic sources after an edit', async () => {
    jest
      .spyOn(EnvironmentMainCallsApi.prototype, 'editEnvironment')
      .mockResolvedValue({ data: { id: 'env-1', project: { id: 'proj-1' } } } as AxiosResponse<Environment>)
    const queryClient = new QueryClient()
    const invalidateQueries = jest.spyOn(queryClient, 'invalidateQueries')
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useEditEnvironment(), { wrapper })

    await act(() => result.current.mutateAsync({ environmentId: 'env-1', payload: { name: 'staging' } }))

    expect(invalidateQueries.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
      queries.environments.list({ projectId: 'proj-1' }).queryKey,
      queries.environments.listByOrganization._def,
      queries.environments.details({ environmentId: 'env-1' }).queryKey,
      queries.environments.networkIsolationStatus({ environmentId: 'env-1' }).queryKey,
      queries.environments.allowedTrafficSources({ environmentId: 'env-1' }).queryKey,
    ])
  })

  it("asks the app to toast the API's refusal", async () => {
    jest.spyOn(EnvironmentMainCallsApi.prototype, 'editEnvironment').mockRejectedValue(new Error('refused'))
    const queryClient = new QueryClient({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } })
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useEditEnvironment(), { wrapper })

    await act(() =>
      result.current.mutateAsync({ environmentId: 'env-1', payload: { name: 'staging' } }).catch(() => undefined)
    )

    const [mutation] = queryClient.getMutationCache().getAll()
    expect(mutation.state.status).toBe('error')
    expect(mutation.meta).toMatchObject({ notifyOnError: true })
  })

  it('leaves the status alone when the edit is refused', async () => {
    jest.spyOn(EnvironmentMainCallsApi.prototype, 'editEnvironment').mockRejectedValue(new Error('refused'))
    const queryClient = new QueryClient({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } })
    const invalidateQueries = jest.spyOn(queryClient, 'invalidateQueries')
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useEditEnvironment(), { wrapper })

    await act(() =>
      result.current.mutateAsync({ environmentId: 'env-1', payload: { name: 'staging' } }).catch(() => undefined)
    )

    expect(invalidateQueries).not.toHaveBeenCalled()
  })
})
