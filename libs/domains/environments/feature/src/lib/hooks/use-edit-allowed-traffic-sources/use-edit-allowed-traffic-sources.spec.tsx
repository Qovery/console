import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type AxiosResponse } from 'axios'
import { type EnvironmentAllowedTrafficSourcesResponse, EnvironmentNetworkApi } from 'qovery-typescript-axios'
import { type PropsWithChildren } from 'react'
import { act, renderHook } from '@qovery/shared/util-tests'
import { queries } from '@qovery/state/util-queries'
import { useEditAllowedTrafficSources } from './use-edit-allowed-traffic-sources'

const saved: EnvironmentAllowedTrafficSourcesResponse = {
  cluster_id: 'cluster-1',
  cluster_name: 'production',
  isolation: { isolated: true, state: 'PENDING_REDEPLOY', reason: 'SETTINGS_CHANGED' },
  sources: [],
  removed_since_last_deploy: [],
}

const savedSource = {
  kind: 'PROJECT' as const,
  id: 'proj-2',
  name: 'payments',
  visible: true,
  project_id: null,
  project_name: null,
  cluster_id: null,
  cluster_name: null,
  environment_count_on_cluster: 2,
  state: 'PENDING_REDEPLOY' as const,
  reason: 'CHANGED_SINCE_LAST_DEPLOY' as const,
}

function renderEditHook() {
  const queryClient = new QueryClient({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } })
  const invalidateQueries = jest.spyOn(queryClient, 'invalidateQueries')
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return { ...renderHook(() => useEditAllowedTrafficSources(), { wrapper }), queryClient, invalidateQueries }
}

afterEach(() => {
  jest.restoreAllMocks()
})

describe('useEditAllowedTrafficSources', () => {
  it('keeps the saved list as the cached one and reads the status again', async () => {
    jest
      .spyOn(EnvironmentNetworkApi.prototype, 'editEnvironmentAllowedTrafficSources')
      .mockResolvedValue({ data: saved } as AxiosResponse<EnvironmentAllowedTrafficSourcesResponse>)
    const { result, queryClient, invalidateQueries } = renderEditHook()

    await act(() => result.current.mutateAsync({ environmentId: 'env-1', payload: { sources: [] } }))

    expect(
      queryClient.getQueryData(queries.environments.allowedTrafficSources({ environmentId: 'env-1' }).queryKey)
    ).toEqual(saved)
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: queries.environments.networkIsolationStatus({ environmentId: 'env-1' }).queryKey,
    })
  })

  it('keeps the saved list when a read started before the PUT answers after it', async () => {
    const before = { ...saved, sources: [] }
    let answerRead: (response: AxiosResponse<EnvironmentAllowedTrafficSourcesResponse>) => void = () => undefined
    jest
      .spyOn(EnvironmentNetworkApi.prototype, 'getEnvironmentAllowedTrafficSources')
      .mockReturnValue(new Promise((resolve) => (answerRead = resolve)))
    jest.spyOn(EnvironmentNetworkApi.prototype, 'editEnvironmentAllowedTrafficSources').mockResolvedValue({
      data: { ...saved, sources: [{ ...savedSource }] },
    } as AxiosResponse<EnvironmentAllowedTrafficSourcesResponse>)
    const { result, queryClient } = renderEditHook()
    const { queryKey } = queries.environments.allowedTrafficSources({ environmentId: 'env-1' })
    const readInFlight = queryClient.fetchQuery(queries.environments.allowedTrafficSources({ environmentId: 'env-1' }))

    await act(() =>
      result.current.mutateAsync({ environmentId: 'env-1', payload: { sources: [{ kind: 'PROJECT', id: 'proj-2' }] } })
    )
    await act(async () => {
      answerRead({ data: before } as AxiosResponse<EnvironmentAllowedTrafficSourcesResponse>)
      await readInFlight.catch(() => undefined)
    })

    expect(queryClient.getQueryData(queryKey)).toEqual({ ...saved, sources: [savedSource] })
  })

  it('leaves the refusal to the form, without a toast, and changes no cached data', async () => {
    jest.spyOn(EnvironmentNetworkApi.prototype, 'editEnvironmentAllowedTrafficSources').mockRejectedValue({
      response: { status: 400, data: { errors: [] } },
    })
    const { result, queryClient, invalidateQueries } = renderEditHook()
    const { queryKey } = queries.environments.allowedTrafficSources({ environmentId: 'env-1' })
    queryClient.setQueryData(queryKey, saved)

    await act(() =>
      result.current.mutateAsync({ environmentId: 'env-1', payload: { sources: [] } }).catch(() => undefined)
    )

    const [mutation] = queryClient.getMutationCache().getAll()
    expect(mutation.state.status).toBe('error')
    expect(mutation.meta?.['notifyOnError']).toBeUndefined()
    expect(invalidateQueries).not.toHaveBeenCalled()
    expect(queryClient.getQueryData(queryKey)).toBe(saved)
  })
})
