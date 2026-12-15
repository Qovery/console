import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type PropsWithChildren } from 'react'
import { mutations } from '@qovery/domains/services/data-access'
import { act, renderHook } from '@qovery/shared/util-tests'
import { queries } from '@qovery/state/util-queries'
import { useCreateCustomDomain } from './use-create-custom-domain/use-create-custom-domain'
import { useDeleteCustomDomain } from './use-delete-custom-domain/use-delete-custom-domain'
import { useEditCustomDomain } from './use-edit-custom-domain/use-edit-custom-domain'

jest.mock('@qovery/domains/services/feature', () => ({
  useDeployService: () => ({ mutate: jest.fn() }),
}))

const ids = { organizationId: 'org', projectId: 'project', environmentId: 'env' }
const service = { serviceId: 'web', serviceType: 'APPLICATION' as const }

afterEach(() => jest.restoreAllMocks())

// The organization Domains tab caches DNS statuses for minutes: a domain changed from a service's settings must not
// keep the status of its previous state there.
it.each([
  ['created', () => useCreateCustomDomain(ids), 'createCustomDomain'],
  ['edited', () => useEditCustomDomain(ids), 'editCustomDomain'],
  ['deleted', () => useDeleteCustomDomain(), 'deleteCustomDomain'],
] as const)('refreshes the organization domain list and DNS statuses when a domain is %s', async (_, useHook, name) => {
  jest.spyOn(mutations, name).mockResolvedValue({} as never)
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  const invalidate = jest.spyOn(queryClient, 'invalidateQueries')
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(useHook, { wrapper })

  await act(async () => {
    await (result.current.mutateAsync as (variables: unknown) => Promise<unknown>)({
      ...service,
      customDomainId: 'domain',
      payload: { domain: 'app.example.com' },
    })
  })

  expect(invalidate).toHaveBeenCalledWith({ queryKey: queries.customDomains.organizationList._def })
  expect(invalidate).toHaveBeenCalledWith({ queryKey: queries.customDomains.organizationCheck._def })
})
