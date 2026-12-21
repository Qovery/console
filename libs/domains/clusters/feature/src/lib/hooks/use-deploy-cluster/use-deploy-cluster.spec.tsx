import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import axios from 'axios'
import { type PropsWithChildren } from 'react'
import { act, renderHook } from '@qovery/shared/util-tests'
import { useDeployCluster } from './use-deploy-cluster'

const setup = (options?: Parameters<typeof useDeployCluster>[0]) => {
  jest.spyOn(axios, 'request').mockResolvedValue({ data: {} })
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(() => useDeployCluster(options), { wrapper })
  return { queryClient, result }
}

const deployMeta = async (options?: Parameters<typeof useDeployCluster>[0]) => {
  const { queryClient, result } = setup(options)
  await act(async () => {
    await result.current.mutateAsync({ organizationId: 'org-1', clusterId: 'cluster-1' })
  })
  const meta = queryClient.getMutationCache().getAll()[0].options.meta
  queryClient.clear()
  return meta
}

describe('useDeployCluster', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('notifies the success and the error by default', async () => {
    const meta = await deployMeta()

    expect(meta?.['notifyOnSuccess']).toEqual({ title: 'Your cluster is being deployed' })
    expect(meta?.['notifyOnError']).toBe(true)
  })

  it('notifies nothing when silently', async () => {
    const meta = await deployMeta({ silently: true })

    expect(meta?.['notifyOnSuccess']).toBe(false)
    expect(meta?.['notifyOnError']).toBe(false)
  })
})
