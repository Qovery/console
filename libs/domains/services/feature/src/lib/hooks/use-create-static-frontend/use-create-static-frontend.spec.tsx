import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { type PropsWithChildren } from 'react'
import { deployStaticFrontend } from '../../utils/deploy-static-frontend/deploy-static-frontend'
import { useCreateStaticFrontend } from './use-create-static-frontend'

jest.mock('../../utils/deploy-static-frontend/deploy-static-frontend', () => ({ deployStaticFrontend: jest.fn() }))
jest.mock('@qovery/state/util-queries', () => ({
  queries: {
    services: {
      blueprint: ({ blueprintId }: { blueprintId: string }) => ({ queryKey: ['blueprint', blueprintId] }),
      list: (id: string) => ({ queryKey: ['services', id] }),
      stacks: (id: string) => ({ queryKey: ['stacks', id] }),
    },
    variables: { list: { _def: ['variables'] } },
  },
}))

it('marks the services and their stacks for a reload once the stack is accepted', async () => {
  jest
    .mocked(deployStaticFrontend)
    .mockResolvedValue({ id: 'stack', deployment_id: 'dispatch' } as Awaited<ReturnType<typeof deployStaticFrontend>>)
  const client = new QueryClient()
  client.setQueryData(['services', 'env'], [])
  client.setQueryData(['stacks', 'env'], [])
  client.setQueryData(['unrelated'], [])
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(() => useCreateStaticFrontend(), { wrapper })

  await result.current.mutateAsync({ environmentId: 'env' } as Parameters<typeof deployStaticFrontend>[0])

  expect(client.getQueryState(['services', 'env'])?.isInvalidated).toBe(true)
  expect(client.getQueryState(['stacks', 'env'])?.isInvalidated).toBe(true)
  expect(client.getQueryState(['unrelated'])?.isInvalidated).toBe(false)
})
