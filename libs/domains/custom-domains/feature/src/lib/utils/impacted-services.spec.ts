import { type QueryClient } from '@tanstack/react-query'
import { mutations } from '@qovery/domains/services/data-access'
import { toast } from '@qovery/shared/ui'
import { queries } from '@qovery/state/util-queries'
import { describeServiceCount, invalidateCustomDomainServices, redeployCustomDomainServices } from './impacted-services'

jest.mock('@qovery/shared/ui', () => ({ toast: jest.fn() }))

const queryClient = { invalidateQueries: jest.fn() } as unknown as QueryClient
const services = [
  { id: 'web', type: 'APPLICATION' as const },
  { id: 'api', type: 'CONTAINER' as const },
  { id: 'db', type: 'DATABASE' as const },
]

beforeEach(() => jest.clearAllMocks())
afterEach(() => jest.restoreAllMocks())

it('only counts services that can have custom domains', () => {
  expect(describeServiceCount(services)).toBe('2 services')
  expect(describeServiceCount([services[0]])).toBe('1 service')
})

it('refreshes the organization domains, their DNS checks and the custom domains of each service', () => {
  invalidateCustomDomainServices(queryClient, services)
  expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: queries.customDomains.organizationList._def })
  expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: queries.customDomains.organizationCheck._def })
  for (const { id, type } of services.slice(0, 2)) {
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: queries.services.customDomains({ serviceId: id, serviceType: type }).queryKey,
    })
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: queries.services.listLinks({ serviceId: id, serviceType: type }).queryKey,
    })
  }
  // Two queries for the organization, two per service with custom domains: none for the database.
  expect(queryClient.invalidateQueries).toHaveBeenCalledTimes(6)
})

it('redeploys the custom domain services and announces it when asked', async () => {
  const deploy = jest.spyOn(mutations, 'deployService').mockResolvedValue({} as never)
  await redeployCustomDomainServices(queryClient, services, { announce: true })
  expect(deploy).toHaveBeenCalledTimes(2)
  expect(deploy).toHaveBeenCalledWith({ serviceId: 'web', serviceType: 'APPLICATION' })
  expect(deploy).toHaveBeenCalledWith({ serviceId: 'api', serviceType: 'CONTAINER' })
  expect(toast).toHaveBeenCalledWith('success', 'Redeploying 2 services')
  // The redeployed services show their new status.
  expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: queries.services.listStatuses._def })
  expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
    queryKey: queries.services.status({ id: 'web', serviceType: 'APPLICATION' }).queryKey,
  })
  expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
    queryKey: queries.services.status({ id: 'api', serviceType: 'CONTAINER' }).queryKey,
  })
  expect(queryClient.invalidateQueries).toHaveBeenCalledTimes(3)
})

it('reports failed redeploys without rejecting and retries only those', async () => {
  const deploy = jest
    .spyOn(mutations, 'deployService')
    .mockResolvedValueOnce({} as never)
    // The console's HTTP interceptor rejects with `{ message }` objects.
    .mockRejectedValueOnce({ message: 'A deployment is already running.' })
    .mockResolvedValueOnce({} as never)
  await expect(redeployCustomDomainServices(queryClient, services)).resolves.toBeUndefined()
  expect(toast).toHaveBeenCalledWith(
    'error',
    '1 of 2 services could not be redeployed',
    'A deployment is already running.',
    expect.any(Function),
    'Retry'
  )
  const retry = jest.mocked(toast).mock.calls[0][3] as () => Promise<void>
  await retry()
  // Only the failed service is redeployed again.
  expect(deploy).toHaveBeenCalledTimes(3)
  expect(deploy).toHaveBeenLastCalledWith({ serviceId: 'api', serviceType: 'CONTAINER' })
  expect(toast).toHaveBeenLastCalledWith('success', 'Redeploying 1 service')
})
