import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { type PropsWithChildren, createElement } from 'react'
import { mutations } from '@qovery/domains/services/data-access'
import { queries } from '@qovery/state/util-queries'
import { useDeployStack } from './use-deploy-stack'

describe('useDeployStack', () => {
  let queryClient: QueryClient
  const notifiedErrors: unknown[] = []

  beforeEach(() => {
    notifiedErrors.length = 0
    queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
      logger: { log: console.log, warn: console.warn, error: jest.fn() },
      mutationCache: new MutationCache({
        onError(error, _variables, _context, mutation) {
          if (mutation.meta?.notifyOnError) notifiedErrors.push(error)
        },
      }),
    })
    jest.spyOn(queryClient, 'invalidateQueries')
  })

  afterEach(() => {
    queryClient.clear()
    jest.restoreAllMocks()
  })

  function wrapper({ children }: PropsWithChildren) {
    return createElement(QueryClientProvider, { client: queryClient }, children)
  }

  it('deploys the whole stack, then reads the services and the stacks again', async () => {
    const deploy = jest
      .spyOn(mutations, 'deployBlueprint')
      .mockResolvedValue({ deployment_id: 'deployment', execution_id: 'execution' } as never)
    const { result } = renderHook(() => useDeployStack({ environmentId: 'env' }), { wrapper })

    await act(() => result.current.mutateAsync({ blueprintId: 'stack' }))

    expect(deploy).toHaveBeenCalledWith({ blueprintId: 'stack' })
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: queries.services.list('env').queryKey })
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: queries.services.stacks('env').queryKey })
  })

  it("hands the API's refusal to the error toast and reads nothing again", async () => {
    const conflict = { code: '409', message: 'A deployment of this stack is already running' }
    jest.spyOn(mutations, 'deployBlueprint').mockRejectedValue(conflict)
    const { result } = renderHook(() => useDeployStack({ environmentId: 'env' }), { wrapper })

    await act(() => result.current.mutateAsync({ blueprintId: 'stack' }).catch(() => undefined))

    expect(notifiedErrors).toEqual([conflict])
    expect(queryClient.invalidateQueries).not.toHaveBeenCalled()
  })
})
