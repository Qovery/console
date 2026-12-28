import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type PropsWithChildren } from 'react'
import { renderHook } from '@qovery/shared/util-tests'
import { useClusterMetrics } from './use-cluster-metrics'

let queryClient: QueryClient

const renderClusterMetrics = (enabled?: boolean) => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, cacheTime: 0 } } })
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return renderHook(() => useClusterMetrics({ organizationId: 'org-1', clusterId: 'cluster-1', enabled }), {
    wrapper,
  })
}

describe('useClusterMetrics', () => {
  afterEach(() => {
    queryClient.clear()
  })

  it('waits for the socket by default', () => {
    const { result } = renderClusterMetrics()

    expect(result.current.fetchStatus).toBe('fetching')
  })

  it('stays idle when disabled', () => {
    const { result } = renderClusterMetrics(false)

    expect(result.current.fetchStatus).toBe('idle')
    expect(result.current.data).toBeUndefined()
  })
})
