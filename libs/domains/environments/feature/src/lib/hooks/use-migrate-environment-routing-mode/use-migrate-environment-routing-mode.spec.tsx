import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type PropsWithChildren } from 'react'
import { mutations } from '@qovery/domains/environments/data-access'
import { act, renderHook } from '@qovery/shared/util-tests'
import { queries } from '@qovery/state/util-queries'
import { useMigrateEnvironmentRoutingMode } from './use-migrate-environment-routing-mode'

afterEach(() => jest.restoreAllMocks())

function renderMigrateHook() {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  const invalidate = jest.spyOn(queryClient, 'invalidateQueries')
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(() => useMigrateEnvironmentRoutingMode({ projectId: 'project' }), { wrapper })
  return { result, invalidate }
}

const expectEverythingRefreshed = (invalidate: jest.SpyInstance) => {
  for (const queryKey of [
    // The environment list carries `routing_capabilities`, which the migration changes.
    queries.environments.list({ projectId: 'project' }).queryKey,
    queries.environments.routingModeMigrationPlan({ environmentId: 'env' }).queryKey,
    queries.environments.listStatuses('project').queryKey,
    queries.environments.deploymentHistory({ environmentId: 'env' }).queryKey,
    [...queries.environments.deploymentHistoryV2._def, 'env'],
    queries.variables.list._def,
  ]) {
    expect(invalidate).toHaveBeenCalledWith({ queryKey })
  }
}

it('refreshes the routing state, statuses, histories and variables after a migration', async () => {
  const migrate = jest.spyOn(mutations, 'migrateEnvironmentRoutingMode').mockResolvedValue({
    dry_run: false,
    blockers: [],
    services: [],
    unrouted_services: [],
    services_with_pending_changes: [],
  })
  const { result, invalidate } = renderMigrateHook()

  await act(async () => {
    await result.current.mutateAsync({ environmentId: 'env' })
  })

  expect(migrate).toHaveBeenCalledWith({ environmentId: 'env' })
  expectEverythingRefreshed(invalidate)
})

it('refreshes the same data when the migration fails, as it may be committed', async () => {
  jest
    .spyOn(mutations, 'migrateEnvironmentRoutingMode')
    .mockRejectedValue({ message: 'Server error', response: { status: 500 } })
  const { result, invalidate } = renderMigrateHook()

  await act(async () => {
    await expect(result.current.mutateAsync({ environmentId: 'env' })).rejects.toBeDefined()
  })

  expectEverythingRefreshed(invalidate)
})

it('settles only once the refreshed data has arrived', async () => {
  jest.spyOn(mutations, 'migrateEnvironmentRoutingMode').mockResolvedValue({
    dry_run: false,
    blockers: [],
    services: [],
    unrouted_services: [],
    services_with_pending_changes: [],
  })
  const { result, invalidate } = renderMigrateHook()
  let refreshed = false
  invalidate.mockImplementation(
    () =>
      new Promise<void>((resolve) =>
        setTimeout(() => {
          refreshed = true
          resolve()
        })
      )
  )

  await act(async () => {
    await result.current.mutateAsync({ environmentId: 'env' })
  })

  expect(refreshed).toBe(true)
})
