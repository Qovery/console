import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { type BlueprintStackListItem } from 'qovery-typescript-axios'
import { type PropsWithChildren } from 'react'
import { getStacksRefetchInterval, useStacks } from './use-stacks'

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

function renderUseStacks(props: Parameters<typeof useStacks>[0]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return renderHook(() => useStacks(props), { wrapper })
}

describe('useStacks', () => {
  afterEach(() => jest.useRealTimers())

  it('makes no call while the flag is off', () => {
    const { result } = renderUseStacks({ environmentId: 'env', enabled: false })

    expect(result.current.data).toEqual([])
    expect(mockListStacks).not.toHaveBeenCalled()
  })

  it('gives the stacks of the environment', async () => {
    mockListStacks.mockResolvedValue([stack('RUNNING')])
    const { result } = renderUseStacks({ environmentId: 'env' })

    await waitFor(() => expect(result.current.data).toEqual([stack('RUNNING')]))
  })

  it('gives no stack when the API has no such route', async () => {
    mockListStacks.mockRejectedValue({ code: '404', message: 'Not Found' })
    const { result } = renderUseStacks({ environmentId: 'env' })

    await waitFor(() => expect(mockListStacks).toHaveBeenCalledTimes(1))
    expect(result.current.data).toEqual([])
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
