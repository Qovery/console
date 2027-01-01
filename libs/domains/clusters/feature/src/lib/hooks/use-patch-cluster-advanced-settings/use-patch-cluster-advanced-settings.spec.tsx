import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { type PropsWithChildren } from 'react'
import { act, renderHook, waitFor } from '@qovery/shared/util-tests'
import { queries } from '@qovery/state/util-queries'
import { usePatchClusterAdvancedSettings } from './use-patch-cluster-advanced-settings'

const organizationId = 'org-123'
const clusterId = 'cluster-123'
const otherClusterId = 'cluster-456'

const valuesKey = queries.clusters.advancedSettings({ organizationId, clusterId }).queryKey
const otherValuesKey = queries.clusters.advancedSettings({ organizationId, clusterId: otherClusterId }).queryKey

const patchRequest = {
  changes: { 'traffic.timeout': 90 },
  expected: { 'traffic.timeout': 60 },
}

function setup(respond: () => Promise<unknown>) {
  const requestSpy = jest.spyOn(axios, 'request').mockImplementation(() => respond())
  // No mutation defaults: a retry could only come from the hook itself.
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
    logger: { log: console.log, warn: console.warn, error: () => undefined },
  })
  queryClient.setQueryData(valuesKey, { 'traffic.timeout': 60, 'traffic.retries': 3 })
  queryClient.setQueryData(otherValuesKey, { 'traffic.timeout': 60 })
  const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries')
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const { result: mutation } = renderHook(() => usePatchClusterAdvancedSettings(), { wrapper })

  return { requestSpy, queryClient, invalidateSpy, wrapper, mutation }
}

describe('usePatchClusterAdvancedSettings', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('sends the patch request to the cluster it names', async () => {
    const { requestSpy, mutation } = setup(async () => ({ data: {} }))

    await act(async () => {
      await mutation.current.mutateAsync({ organizationId, clusterId, patchRequest })
    })

    expect(requestSpy).toHaveBeenCalledTimes(1)
    const [[config]] = requestSpy.mock.calls
    expect(config?.method).toBe('PATCH')
    expect(config?.url).toContain(`/organization/${organizationId}/cluster/${clusterId}/advancedSettings`)
    expect(JSON.parse(config?.data as string)).toEqual(patchRequest)
  })

  it('puts the saved settings in the values of the cluster saved, then invalidates its context and the cluster list once', async () => {
    const saved = { 'traffic.timeout': 90, 'traffic.retries': 5 }
    const { queryClient, invalidateSpy, mutation } = setup(async () => ({ data: saved }))

    await act(async () => {
      await mutation.current.mutateAsync({ organizationId, clusterId, patchRequest })
    })

    expect(queryClient.getQueryData(valuesKey)).toEqual(saved)
    expect(queryClient.getQueryData(otherValuesKey)).toEqual({ 'traffic.timeout': 60 })
    expect(invalidateSpy.mock.calls).toEqual([
      [{ queryKey: queries.clusters.advancedSettingsContext({ organizationId, clusterId }).queryKey }],
      [{ queryKey: queries.clusters.list({ organizationId }).queryKey }],
    ])
  })

  it('sends a failed save once and leaves the values and the other queries alone', async () => {
    const { requestSpy, queryClient, invalidateSpy, mutation } = setup(() =>
      Promise.reject({ response: { status: 500 } })
    )

    await act(async () => {
      await expect(mutation.current.mutateAsync({ organizationId, clusterId, patchRequest })).rejects.toBeDefined()
    })

    expect(requestSpy).toHaveBeenCalledTimes(1)
    expect(queryClient.getQueryData(valuesKey)).toEqual({ 'traffic.timeout': 60, 'traffic.retries': 3 })
    expect(invalidateSpy).not.toHaveBeenCalled()
  })

  it('after a conflict, refetches only the values of the cluster saved, and keeps them until they come back', async () => {
    const { requestSpy, queryClient, invalidateSpy, wrapper, mutation } = setup(() =>
      Promise.reject({ response: { status: 409, data: { conflicts: [] } } })
    )
    const theirs = { 'traffic.timeout': 120, 'traffic.retries': 3 }
    let resolveValues: (values: typeof theirs) => void = () => undefined
    const fetchValues = jest.fn(() => new Promise<typeof theirs>((resolve) => (resolveValues = resolve)))
    const fetchOtherValues = jest.fn(async () => ({ 'traffic.timeout': 30 }))
    // staleTime keeps the seeded data on mount, so only the invalidation can start a fetch.
    const { result: values } = renderHook(
      () => useQuery({ queryKey: valuesKey, queryFn: fetchValues, staleTime: Infinity }),
      { wrapper }
    )
    const { result: otherValues } = renderHook(
      () => useQuery({ queryKey: otherValuesKey, queryFn: fetchOtherValues, staleTime: Infinity }),
      { wrapper }
    )
    expect(fetchValues).not.toHaveBeenCalled()

    await act(async () => {
      await expect(mutation.current.mutateAsync({ organizationId, clusterId, patchRequest })).rejects.toBeDefined()
    })

    expect(requestSpy).toHaveBeenCalledTimes(1)
    expect(invalidateSpy.mock.calls).toEqual([[{ queryKey: valuesKey }]])
    expect(fetchValues).toHaveBeenCalledTimes(1)
    expect(queryClient.getQueryState(valuesKey)?.fetchStatus).toBe('fetching')
    expect(queryClient.getQueryData(valuesKey)).toEqual({ 'traffic.timeout': 60, 'traffic.retries': 3 })

    await act(async () => {
      resolveValues(theirs)
    })

    await waitFor(() => expect(values.current.isFetching).toBe(false))
    expect(values.current.data).toEqual(theirs)
    expect(queryClient.getQueryData(valuesKey)).toEqual(theirs)
    expect(fetchOtherValues).not.toHaveBeenCalled()
    expect(otherValues.current.data).toEqual({ 'traffic.timeout': 60 })
    expect(queryClient.getQueryData(otherValuesKey)).toEqual({ 'traffic.timeout': 60 })
  })

  it('asks the shared mutation cache for no toast and sets no retry', async () => {
    const { queryClient, mutation } = setup(async () => ({ data: {} }))

    await act(async () => {
      await mutation.current.mutateAsync({ organizationId, clusterId, patchRequest })
    })

    const [{ options }] = queryClient.getMutationCache().getAll()
    expect(options.meta).toBeUndefined()
    expect(options.retry).toBeUndefined()
  })
})
