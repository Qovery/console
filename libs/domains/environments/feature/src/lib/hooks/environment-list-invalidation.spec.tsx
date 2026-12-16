import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type Environment } from 'qovery-typescript-axios'
import { type PropsWithChildren } from 'react'
import { mutations } from '@qovery/domains/environments/data-access'
import { act, renderHook } from '@qovery/shared/util-tests'
import { queries } from '@qovery/state/util-queries'
import { useCloneEnvironment } from './use-clone-environment/use-clone-environment'
import { useCreateEnvironment } from './use-create-environment/use-create-environment'
import { useDeleteEnvironment } from './use-delete-environment/use-delete-environment'
import { useEditEnvironment } from './use-edit-environment/use-edit-environment'

jest.mock('@qovery/shared/mcp-suggestion/feature', () => ({ showMcpSuggestionToast: jest.fn() }))

afterEach(() => jest.restoreAllMocks())

const environment = { id: 'env', name: 'production', mode: 'PRODUCTION', project: { id: 'project' } } as Environment

function renderMutationHook<T>(useHook: () => T) {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  const invalidate = jest.spyOn(queryClient, 'invalidateQueries')
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(useHook, { wrapper })
  return { result, invalidate }
}

// The organization Domains page filters on these names, so a created, cloned, renamed or deleted environment must
// show there without waiting for the list to go stale.
it.each([
  {
    name: 'creating',
    mock: () => jest.spyOn(mutations, 'createEnvironment').mockResolvedValue(environment),
    useHook: useCreateEnvironment,
    variables: { projectId: 'project', payload: { name: 'production' } },
  },
  {
    name: 'cloning',
    mock: () => jest.spyOn(mutations, 'cloneEnvironment').mockResolvedValue(environment),
    useHook: useCloneEnvironment,
    variables: { environmentId: 'env', payload: { name: 'production' } },
  },
  {
    name: 'editing',
    mock: () => jest.spyOn(mutations, 'editEnvironment').mockResolvedValue(environment),
    useHook: useEditEnvironment,
    variables: { environmentId: 'env', payload: { name: 'production' } },
  },
  {
    name: 'deleting',
    mock: () => jest.spyOn(mutations, 'deleteEnvironment').mockResolvedValue(undefined as never),
    useHook: () => useDeleteEnvironment({ projectId: 'project' }),
    variables: { environmentId: 'env' },
  },
])('refreshes the organization environment lists after $name an environment', async ({ mock, useHook, variables }) => {
  mock()
  const { result, invalidate } = renderMutationHook(useHook)

  await act(async () => {
    await (result.current as { mutateAsync: (variables: unknown) => Promise<unknown> }).mutateAsync(variables)
  })

  expect(invalidate).toHaveBeenCalledWith({ queryKey: queries.environments.listByOrganization._def })
})
