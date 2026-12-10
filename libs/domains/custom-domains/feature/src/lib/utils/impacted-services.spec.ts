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
  { id: 'chart', type: 'HELM' as const },
  { id: 'db', type: 'DATABASE' as const },
]
// Applications, containers and Helm charts have custom domains; databases do not.
const domainServices = services.filter(({ type }) => type !== 'DATABASE')

beforeEach(() => jest.clearAllMocks())
afterEach(() => jest.restoreAllMocks())

it('only counts services that can have custom domains', () => {
  expect(describeServiceCount(services)).toBe('3 services')
  expect(describeServiceCount([services[0]])).toBe('1 service')
})

it('refreshes the organization domains, their DNS checks and the custom domains of each service', () => {
  invalidateCustomDomainServices(queryClient, services)
  expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: queries.customDomains.organizationList._def })
  expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: queries.customDomains.organizationCheck._def })
  for (const { id, type } of domainServices) {
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: queries.services.customDomains({ serviceId: id, serviceType: type }).queryKey,
    })
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: queries.services.listLinks({ serviceId: id, serviceType: type }).queryKey,
    })
  }
  // Two queries for the organization, two per service with custom domains: none for the database.
  expect(queryClient.invalidateQueries).toHaveBeenCalledTimes(8)
})

it('redeploys the custom domain services and announces it when asked', async () => {
  const deploy = jest.spyOn(mutations, 'deployService').mockResolvedValue({} as never)
  await redeployCustomDomainServices(queryClient, services, { announce: true })
  expect(deploy).toHaveBeenCalledTimes(3)
  for (const { id, type } of domainServices) {
    expect(deploy).toHaveBeenCalledWith({ serviceId: id, serviceType: type })
  }
  expect(toast).toHaveBeenCalledWith('success', 'Redeploying 3 services')
  // The redeployed services show their new status.
  expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: queries.services.listStatuses._def })
  for (const { id, type } of domainServices) {
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: queries.services.status({ id, serviceType: type }).queryKey,
    })
  }
  expect(queryClient.invalidateQueries).toHaveBeenCalledTimes(4)
})

it('reports failed redeploys without rejecting and retries only those', async () => {
  const deploy = jest
    .spyOn(mutations, 'deployService')
    .mockResolvedValueOnce({} as never)
    // The console's HTTP interceptor rejects with `{ message }` objects.
    .mockRejectedValueOnce({ message: 'A deployment is already running.' })
    .mockResolvedValueOnce({} as never)
    .mockResolvedValueOnce({} as never)
  await expect(redeployCustomDomainServices(queryClient, services)).resolves.toBeUndefined()
  expect(toast).toHaveBeenCalledWith(
    'error',
    '1 of 3 services could not be redeployed',
    'A deployment is already running.',
    expect.any(Function),
    'Retry'
  )
  const retry = jest.mocked(toast).mock.calls[0][3] as () => Promise<void>
  await retry()
  // Only the failed service is redeployed again.
  expect(deploy).toHaveBeenCalledTimes(4)
  expect(deploy).toHaveBeenLastCalledWith({ serviceId: 'api', serviceType: 'CONTAINER' })
  expect(toast).toHaveBeenLastCalledWith('success', 'Redeploying 1 service')
})
