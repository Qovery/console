import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type PropsWithChildren } from 'react'
import { mutations } from '@qovery/domains/environments/data-access'
import { act, renderHook } from '@qovery/shared/util-tests'
import { queries } from '@qovery/state/util-queries'
import { useMigrateEnvironmentRoutingMode } from './use-migrate-environment-routing-mode'

afterEach(() => jest.restoreAllMocks())

it('refreshes the environment list so the routing capabilities follow the migration', async () => {
  const migrate = jest.spyOn(mutations, 'migrateEnvironmentRoutingMode').mockResolvedValue({
    dry_run: false,
    blockers: [],
    services: [],
    unrouted_services: [],
    services_with_pending_changes: [],
  })
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  const invalidate = jest.spyOn(queryClient, 'invalidateQueries')
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(() => useMigrateEnvironmentRoutingMode({ projectId: 'project' }), { wrapper })

  await act(async () => {
    await result.current.mutateAsync({ environmentId: 'env' })
  })

  expect(migrate).toHaveBeenCalledWith({ environmentId: 'env' })
  expect(invalidate).toHaveBeenCalledWith({ queryKey: queries.environments.list({ projectId: 'project' }).queryKey })
  expect(invalidate).toHaveBeenCalledWith({
    queryKey: queries.environments.routingModeMigrationPlan({ environmentId: 'env' }).queryKey,
  })
  expect(invalidate).toHaveBeenCalledWith({ queryKey: queries.variables.list._def })
  expect(invalidate).toHaveBeenCalledWith({
    queryKey: queries.environments.listStatuses('project').queryKey,
  })
  expect(invalidate).toHaveBeenCalledWith({
    queryKey: queries.environments.deploymentHistory({ environmentId: 'env' }).queryKey,
  })
  expect(invalidate).toHaveBeenCalledWith({
    queryKey: [...queries.environments.deploymentHistoryV2._def, 'env'],
  })
})

it('reads the routing state again when the migration fails, as it may be committed', async () => {
  jest
    .spyOn(mutations, 'migrateEnvironmentRoutingMode')
    .mockRejectedValue({ message: 'Server error', response: { status: 500 } })
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  const invalidate = jest.spyOn(queryClient, 'invalidateQueries')
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(() => useMigrateEnvironmentRoutingMode({ projectId: 'project' }), { wrapper })

  await act(async () => {
    await expect(result.current.mutateAsync({ environmentId: 'env' })).rejects.toBeDefined()
  })

  expect(invalidate).toHaveBeenCalledWith({ queryKey: queries.environments.list({ projectId: 'project' }).queryKey })
  expect(invalidate).toHaveBeenCalledWith({
    queryKey: queries.environments.routingModeMigrationPlan({ environmentId: 'env' }).queryKey,
  })
})
