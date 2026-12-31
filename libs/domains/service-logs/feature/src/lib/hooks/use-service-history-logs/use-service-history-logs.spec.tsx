import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { ClustersApi } from 'qovery-typescript-axios'
import { type PropsWithChildren } from 'react'
import { useServiceHistoryLogs } from './use-service-history-logs'

const historyDates = { startDate: '2026-12-31T08:00:00.000Z', endDate: '2026-12-31T09:00:00.000Z' }
const mockSearch: Record<string, unknown> = { ...historyDates }

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useSearch: () => mockSearch,
}))

const getClusterLogs = jest.spyOn(ClustersApi.prototype, 'getClusterLogs')

const lokiResponse = (values: [string, string][] = []) => ({
  data: { response: JSON.stringify({ data: { result: values.length ? [{ stream: { app: 'app' }, values }] : [] } }) },
})

const renderHistoryLogs = (initialEnabled: boolean) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return renderHook(
    ({ enabled }: { enabled: boolean }) =>
      useServiceHistoryLogs({ clusterId: 'cluster-1', serviceId: 'service-1', enabled }),
    { wrapper, initialProps: { enabled: initialEnabled } }
  )
}

describe('useServiceHistoryLogs', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    getClusterLogs.mockResolvedValue(lokiResponse() as never)
    Object.keys(mockSearch).forEach((key) => delete mockSearch[key])
    Object.assign(mockSearch, historyDates)
  })

  afterAll(() => {
    getClusterLogs.mockRestore()
  })

  it('should send no query on refetch while disabled', async () => {
    const { result } = renderHistoryLogs(false)

    await act(async () => {
      result.current.refetch()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(getClusterLogs).not.toHaveBeenCalled()
  })

  it('should query again on refetch while enabled', async () => {
    const { result } = renderHistoryLogs(true)

    await waitFor(() => expect(getClusterLogs).toHaveBeenCalled())
    await waitFor(() => expect(result.current.isFetched).toBe(true))
    getClusterLogs.mockClear()

    act(() => {
      result.current.refetch()
    })

    await waitFor(() => expect(getClusterLogs).toHaveBeenCalled())
  })

  it('should send no query on loadPreviousLogs once disabled, and not stay loading', async () => {
    // nginx and envoy on: with their queries idle, the hook's `[]` defaults make the log merge re-render endlessly
    Object.assign(mockSearch, { nginx: true, envoy: true })
    getClusterLogs.mockResolvedValue(lokiResponse([['1767171600000000000', 'GET /health 200 1ms']]) as never)
    const { result, rerender } = renderHistoryLogs(true)

    await waitFor(() => expect(result.current.data).toHaveLength(1))
    rerender({ enabled: false })
    getClusterLogs.mockClear()

    await act(async () => {
      await result.current.loadPreviousLogs()
      await new Promise((resolve) => setTimeout(resolve, 200))
    })

    expect(getClusterLogs).not.toHaveBeenCalled()
    expect(result.current.isLoading).toBe(false)
  })

  it('should send no query when disabled while loadPreviousLogs waits to refetch', async () => {
    Object.assign(mockSearch, { nginx: true, envoy: true })
    getClusterLogs.mockResolvedValue(lokiResponse([['1767171600000000000', 'GET /health 200 1ms']]) as never)
    const { result, rerender } = renderHistoryLogs(true)

    await waitFor(() => expect(result.current.data).toHaveLength(1))

    act(() => {
      void result.current.loadPreviousLogs()
    })
    rerender({ enabled: false })
    getClusterLogs.mockClear()

    await act(() => new Promise((resolve) => setTimeout(resolve, 200)))

    expect(getClusterLogs).not.toHaveBeenCalled()
    expect(result.current.isLoading).toBe(false)
  })
})
