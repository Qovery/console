import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { ClustersApi } from 'qovery-typescript-axios'
import { type PropsWithChildren } from 'react'
import { useServiceHistoryLogs } from './use-service-history-logs'

const mockSearch = { startDate: '2026-12-31T08:00:00.000Z', endDate: '2026-12-31T09:00:00.000Z' }

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useSearch: () => mockSearch,
}))

const getClusterLogs = jest.spyOn(ClustersApi.prototype, 'getClusterLogs')

const lokiResponse = { data: { response: JSON.stringify({ data: { result: [] } }) } }

const renderHistoryLogs = (enabled: boolean) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return renderHook(() => useServiceHistoryLogs({ clusterId: 'cluster-1', serviceId: 'service-1', enabled }), {
    wrapper,
  })
}

describe('useServiceHistoryLogs', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    getClusterLogs.mockResolvedValue(lokiResponse as never)
  })

  afterAll(() => {
    getClusterLogs.mockRestore()
  })

  it('should send no query on refetch or loadPreviousLogs while disabled', async () => {
    const { result } = renderHistoryLogs(false)

    await act(async () => {
      result.current.refetch()
      await result.current.loadPreviousLogs()
      await new Promise((resolve) => setTimeout(resolve, 200))
    })

    expect(getClusterLogs).not.toHaveBeenCalled()
    expect(result.current.isLoading).toBe(false)
  })
})
