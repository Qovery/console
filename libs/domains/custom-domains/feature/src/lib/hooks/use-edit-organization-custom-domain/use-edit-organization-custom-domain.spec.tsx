import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type PropsWithChildren } from 'react'
import { mutations } from '@qovery/domains/custom-domains/data-access'
import { act, renderHook } from '@qovery/shared/util-tests'
import { queries } from '@qovery/state/util-queries'
import { useEditOrganizationCustomDomain } from './use-edit-organization-custom-domain'

const variables = {
  environmentId: 'env',
  domainName: 'app.example.com',
  payload: { domain: 'app.example.com', generate_certificate: true, use_cdn: false, services: [] },
  redeploy: false,
}

function renderEditHook() {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  const invalidate = jest.spyOn(queryClient, 'invalidateQueries')
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(() => useEditOrganizationCustomDomain(), { wrapper })
  return { result, invalidate }
}

afterEach(() => jest.restoreAllMocks())

it('treats a domain deleted in the meantime as deleted and refreshes the list', async () => {
  // The console's HTTP interceptor rejects with `{ message, response }` objects.
  jest
    .spyOn(mutations, 'deleteEnvironmentCustomDomain')
    .mockRejectedValue({ message: 'Not found', response: { status: 404 } })
  const { result, invalidate } = renderEditHook()

  await act(async () => {
    await expect(result.current.mutateAsync(variables)).resolves.toEqual([])
  })
  expect(invalidate).toHaveBeenCalledWith({ queryKey: queries.customDomains.organizationList._def })
})

it('reports other errors of the deletion', async () => {
  jest
    .spyOn(mutations, 'deleteEnvironmentCustomDomain')
    .mockRejectedValue({ message: 'Server error', response: { status: 500 } })
  const { result } = renderEditHook()

  await act(async () => {
    await expect(result.current.mutateAsync(variables)).rejects.toEqual(
      expect.objectContaining({ message: 'Server error' })
    )
  })
})
