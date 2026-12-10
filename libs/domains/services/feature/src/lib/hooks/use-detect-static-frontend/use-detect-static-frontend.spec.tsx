import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type PropsWithChildren } from 'react'
import { renderHook, waitFor } from '@qovery/shared/util-tests'
import { useDetectStaticFrontend } from './use-detect-static-frontend'

// The global test setup stubs @uidotdev/usehooks; this hook needs a debounce that actually waits.
jest.mock('@qovery/shared/util-hooks', () => {
  const { useEffect, useState } = jest.requireActual('react')
  return {
    useDebounce: <T,>(value: T, delay: number) => {
      const [debouncedValue, setDebouncedValue] = useState(value)
      useEffect(() => {
        const timeoutId = setTimeout(() => setDebouncedValue(value), delay)
        return () => clearTimeout(timeoutId)
      }, [value, delay])
      return debouncedValue
    },
  }
})

// Covers the 500 ms root path debounce plus the 700 ms mock latency.
const DETECTION_TIMEOUT = { timeout: 3000 }

describe('useDetectStaticFrontend', () => {
  let queryClient: QueryClient
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )

  beforeEach(() => {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  })

  it('does not detect anything without a repository and a branch', () => {
    const { result } = renderHook(
      () => useDetectStaticFrontend({ repositoryFullName: 'acme/portfolio', rootPath: '/' }),
      {
        wrapper,
      }
    )

    expect(result.current).toEqual({ data: undefined, isFetching: false })
  })

  it('detects the repository once the request resolves', async () => {
    const { result } = renderHook(
      () => useDetectStaticFrontend({ repositoryFullName: 'acme/portfolio', branch: 'main', rootPath: '/' }),
      { wrapper }
    )

    expect(result.current.isFetching).toBe(true)
    await waitFor(() => expect(result.current.isFetching).toBe(false), DETECTION_TIMEOUT)
    expect(result.current.data).toMatchObject({ framework: 'nextjs', outputDirectory: 'out' })
  })

  it('hides the previous result until the new root path settles', async () => {
    const { result, rerender } = renderHook(
      ({ rootPath }) => useDetectStaticFrontend({ repositoryFullName: 'Qovery/console', branch: 'main', rootPath }),
      { wrapper, initialProps: { rootPath: '/' } }
    )
    await waitFor(() => expect(result.current.data?.outputDirectory).toBe('dist/apps/console'), DETECTION_TIMEOUT)

    rerender({ rootPath: '/apps/console' })

    expect(result.current).toEqual({ data: undefined, isFetching: true })
    await waitFor(() => expect(result.current.data?.outputDirectory).toBe('dist'), DETECTION_TIMEOUT)
  })
})
