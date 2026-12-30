import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type BlueprintStackListItem } from 'qovery-typescript-axios'
import { type PropsWithChildren, Suspense } from 'react'
import { ErrorBoundary } from 'react-error-boundary'
import { type AnyService } from '@qovery/domains/services/data-access'
import { act, render, renderHook, screen, waitFor } from '@qovery/shared/util-tests'
import { getStacksRefetchInterval, mayBeInUnreadStack, useStacks } from './use-stacks'

const mockListStacks = jest.fn()
jest.mock('@qovery/state/util-queries', () => ({
  queries: {
    services: {
      stacks: (environmentId: string) => ({ queryKey: ['stacks', environmentId], queryFn: mockListStacks }),
    },
  },
}))

const stack = (status?: 'DEPLOYING' | 'RUNNING' | 'FAILED'): BlueprintStackListItem => ({
  id: 'stack',
  name: 'site',
  icon_uri: 'app://qovery-console/cloudfront',
  tag: 'AWS/static-frontend/default/1.0.0',
  members: [],
  latest_deployment: status
    ? { id: 'd', execution_id: 'e', status, phase: 'DEPLOYING_STAGES', started_at: '2026-12-01T10:00:00Z' }
    : null,
  site: null,
})

const notFound = { code: '404', message: 'Not Found', response: { status: 404 } }

function renderUseStacks(props: Parameters<typeof useStacks>[0]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return renderHook(() => useStacks(props), { wrapper })
}

function StackCount() {
  const { data } = useStacks({ environmentId: 'env', suspense: true })
  return <p>{data.length} stacks</p>
}

describe('useStacks', () => {
  afterEach(() => jest.useRealTimers())

  it('makes no call while the flag is off', () => {
    const { result } = renderUseStacks({ environmentId: 'env', enabled: false })

    expect(result.current).toEqual({ data: [], isLoading: false, isError: false })
    expect(mockListStacks).not.toHaveBeenCalled()
  })

  it('is loading until the first stacks arrive', () => {
    mockListStacks.mockReturnValue(new Promise(() => undefined))
    const { result } = renderUseStacks({ environmentId: 'env' })

    expect(result.current.isLoading).toBe(true)
  })

  it('gives the stacks of the environment', async () => {
    mockListStacks.mockResolvedValue([stack('RUNNING')])
    const { result } = renderUseStacks({ environmentId: 'env' })

    await waitFor(() => expect(result.current.data).toEqual([stack('RUNNING')]))
  })

  it('gives no stack when the API has no such route', async () => {
    mockListStacks.mockRejectedValue(notFound)
    const { result } = renderUseStacks({ environmentId: 'env' })

    await waitFor(() => expect(mockListStacks).toHaveBeenCalledTimes(1))
    expect(result.current.data).toEqual([])
  })

  it.each([{ code: '404', message: 'Not Found' }, { response: { status: 404 } }])(
    'gives no stack and no failure when the API has no such route (%j)',
    async (missingRoute) => {
      mockListStacks.mockRejectedValue(missingRoute)
      const { result } = renderUseStacks({ environmentId: 'env' })

      await waitFor(() => expect(result.current.isLoading).toBe(false))
      expect(result.current).toEqual({ data: [], isLoading: false, isError: false })
    }
  )

  it('reports a failure that leaves the stacks unknown', async () => {
    mockListStacks.mockRejectedValue({ code: '500', message: 'Internal Server Error' })
    const { result } = renderUseStacks({ environmentId: 'env' })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.data).toEqual([])
  })

  it('renders under suspense when the API has no such route, without reaching the error boundary', async () => {
    mockListStacks.mockRejectedValue(notFound)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <ErrorBoundary fallback={<p>Error boundary</p>}>
          <Suspense fallback={<p>Loading</p>}>
            <StackCount />
          </Suspense>
        </ErrorBoundary>
      </QueryClientProvider>
    )

    expect(await screen.findByText('0 stacks')).toBeInTheDocument()
    expect(screen.queryByText('Error boundary')).not.toBeInTheDocument()
  })

  it('keeps the stacks it read when a later read fails', async () => {
    jest.useFakeTimers()
    mockListStacks.mockResolvedValue([stack('DEPLOYING')])
    const { result } = renderUseStacks({ environmentId: 'env' })
    await waitFor(() => expect(result.current.data).toEqual([stack('DEPLOYING')]))

    mockListStacks.mockRejectedValue({ code: '500', message: 'Internal Server Error' })
    await act(() => jest.advanceTimersByTimeAsync(5_000))

    expect(mockListStacks).toHaveBeenCalledTimes(2)
    expect(result.current).toEqual({ data: [stack('DEPLOYING')], isLoading: false, isError: false })
  })

  it('reads the stacks again every 5 seconds only while one deploys', async () => {
    jest.useFakeTimers()
    mockListStacks.mockResolvedValue([stack('DEPLOYING')])
    renderUseStacks({ environmentId: 'env' })
    await waitFor(() => expect(mockListStacks).toHaveBeenCalledTimes(1))

    mockListStacks.mockResolvedValue([stack('RUNNING')])
    await act(() => jest.advanceTimersByTimeAsync(5_000))
    expect(mockListStacks).toHaveBeenCalledTimes(2)

    await act(() => jest.advanceTimersByTimeAsync(30_000))
    expect(mockListStacks).toHaveBeenCalledTimes(2)
  })
})

describe('getStacksRefetchInterval', () => {
  it.each([
    [[stack('DEPLOYING'), stack('RUNNING')], 5_000],
    [[stack('RUNNING'), stack('FAILED'), stack()], false],
    [[], false],
    [undefined, false],
  ])('for %j is %s', (stacks, interval) => {
    expect(getStacksRefetchInterval(stacks)).toBe(interval)
  })
})

describe('mayBeInUnreadStack', () => {
  const blueprintService = { id: 'bucket-id', serviceType: 'TERRAFORM', blueprint_id: 'bucket-blueprint' } as AnyService
  const plainService = { id: 'module-id', serviceType: 'TERRAFORM' } as AnyService

  it.each([
    [blueprintService, true, true],
    [blueprintService, false, false],
    [plainService, true, false],
    [plainService, false, false],
  ])('for %j with a failed stack list %s is %s', (service, isStackListFailed, expected) => {
    expect(mayBeInUnreadStack(service, isStackListFailed)).toBe(expected)
  })
})
