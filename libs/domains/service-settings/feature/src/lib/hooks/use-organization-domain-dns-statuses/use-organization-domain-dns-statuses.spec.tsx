import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type PropsWithChildren } from 'react'
import { act, renderHook, waitFor } from '@qovery/shared/util-tests'
import { useOrganizationDomainDnsStatuses } from './use-organization-domain-dns-statuses'

const mockCheckPage = jest.fn()
const mockCheckApplication = jest.fn()
const mockCheckContainer = jest.fn()
jest.mock('qovery-typescript-axios', () => {
  const actual = jest.requireActual('qovery-typescript-axios')
  class OrganizationCustomDomainApi extends actual.OrganizationCustomDomainApi {
    checkOrganizationCustomDomains(...args: unknown[]) {
      return mockCheckPage(...args)
    }
  }
  class ApplicationCustomDomainApi extends actual.ApplicationCustomDomainApi {
    checkApplicationCustomDomain(...args: unknown[]) {
      return mockCheckApplication(...args)
    }
  }
  class ContainerCustomDomainApi extends actual.ContainerCustomDomainApi {
    checkContainerCustomDomain(...args: unknown[]) {
      return mockCheckContainer(...args)
    }
  }
  return { ...actual, OrganizationCustomDomainApi, ApplicationCustomDomainApi, ContainerCustomDomainApi }
})

const filters = { organizationId: 'org', page: 1, pageSize: 30 }
const app = { environment_id: 'env', domain: 'app.example.com' }
const failingApp = {
  ...app,
  checks: [{ service_id: 'web', service_type: 'APPLICATION', status: 'DOMAIN_NOT_CONFIGURED', error_details: null }],
}

function renderStatuses(options?: { enabled?: boolean }) {
  const queryClient = new QueryClient()
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return renderHook(
    ({ pageFilters }: { pageFilters: typeof filters }) => useOrganizationDomainDnsStatuses(pageFilters, options),
    { wrapper, initialProps: { pageFilters: filters } }
  )
}

beforeEach(() => {
  mockCheckPage.mockReset().mockResolvedValue({ data: { results: [] } })
  mockCheckApplication.mockReset()
  mockCheckContainer.mockReset()
})

it('checks the DNS of the page by default', async () => {
  renderStatuses()
  await waitFor(() => expect(mockCheckPage).toHaveBeenCalledTimes(1))
})

it('keeps the last results when a re-check fails, and says so', async () => {
  mockCheckPage.mockResolvedValueOnce({ data: { results: [failingApp] } })
  const { result } = renderStatuses()
  await waitFor(() => expect(result.current.getStatus(app)?.status).toBe('failing'))
  expect(result.current.refreshFailed).toBe(false)

  mockCheckPage.mockRejectedValueOnce({ message: 'The cluster agent did not answer in time.' })
  await act(async () => {
    await result.current.recheck()
  })
  await waitFor(() => expect(result.current.refreshFailed).toBe(true))
  expect(result.current.getStatus(app)?.status).toBe('failing')
})

it('marks every domain unknown with the reason when the first check fails', async () => {
  mockCheckPage.mockRejectedValueOnce({ message: 'The cluster agent did not answer in time.' })
  const { result } = renderStatuses()
  await waitFor(() =>
    expect(result.current.getStatus(app)).toEqual({
      status: 'unknown',
      details: ['The cluster agent did not answer in time.'],
    })
  )
  // Nothing to keep: the statuses themselves say why.
  expect(result.current.refreshFailed).toBe(false)
})

it('sends no DNS check when disabled', async () => {
  const { result } = renderStatuses({ enabled: false })
  // Let a request that should not exist have a chance to start.
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(mockCheckPage).not.toHaveBeenCalled()
  expect(result.current.isChecking).toBe(false)
})

it('shows every status loading while the page is checked, including the ones already known', async () => {
  const api = { environment_id: 'env', domain: 'api.example.com' }
  mockCheckPage.mockResolvedValueOnce({ data: { results: [failingApp] } })
  const { result, rerender } = renderStatuses()
  await waitFor(() => expect(result.current.getStatus(app)?.status).toBe('failing'))

  let resolveCheck: (value: unknown) => void = () => undefined
  mockCheckPage.mockReturnValueOnce(new Promise((resolve) => (resolveCheck = resolve)))
  rerender({ pageFilters: { ...filters, pageSize: 100 } })
  await waitFor(() => expect(result.current.isChecking).toBe(true))
  expect(result.current.getStatus(app)).toBeUndefined()
  expect(result.current.isCheckingDomain(app)).toBe(true)
  // Not checked yet: waiting for its status, not unknown.
  expect(result.current.getStatus(api)).toBeUndefined()

  await act(async () => resolveCheck({ data: { results: [{ ...api, checks: failingApp.checks }] } }))
  await waitFor(() => expect(result.current.isChecking).toBe(false))
  expect(result.current.getStatus(api)?.status).toBe('failing')
  // Not in the results of this page size anymore.
  expect(result.current.getStatus(app)?.status).toBe('unknown')
})

// `app.example.com` routes to an application on two paths and to a container.
const appDomain = {
  ...app,
  project: { id: 'project', name: 'Project' },
  environment: { id: 'env', name: 'production', routing_mode: 'PER_HOSTNAME_LISTENER_SET' as const },
  generate_certificate: true,
  use_cdn: false,
  routes: [
    { service: { id: 'web', name: 'web', type: 'APPLICATION' as const }, custom_domain_id: 'web-domain', path: '/' },
    {
      service: { id: 'web', name: 'web', type: 'APPLICATION' as const },
      custom_domain_id: 'web-domain',
      path: '/cable',
    },
    { service: { id: 'api', name: 'api', type: 'CONTAINER' as const }, custom_domain_id: 'api-domain', path: '/api' },
  ].map((route, index) => ({ ...route, id: `route-${index}`, port: null, path_rewrite: null })),
}

it('checks one domain through each of its services, and keeps only the result of that domain', async () => {
  mockCheckPage.mockResolvedValueOnce({ data: { results: [failingApp] } })
  mockCheckApplication.mockResolvedValue({
    data: {
      results: [
        { domain_name: 'other.example.com', status: 'DOMAIN_NOT_CONFIGURED' },
        { domain_name: 'app.example.com', status: 'MATCHES_LOAD_BALANCER_HOST' },
      ],
    },
  })
  mockCheckContainer.mockResolvedValue({
    data: { results: [{ domain_name: 'app.example.com', status: 'RESOLVES_TO_IP' }] },
  })
  const { result } = renderStatuses()
  await waitFor(() => expect(result.current.getStatus(app)?.status).toBe('failing'))

  let check: Promise<void> = Promise.resolve()
  act(() => {
    check = result.current.checkDomain(appDomain)
  })
  expect(result.current.isCheckingDomain(app)).toBe(true)
  // Kept for the counts and the status filter until the result arrives.
  expect(result.current.getStatus(app)?.status).toBe('failing')
  await act(() => check)

  expect(result.current.isCheckingDomain(app)).toBe(false)
  expect(result.current.getStatus(app)).toEqual({ status: 'valid', details: [] })
  // One request per service, not per route, and the page is not checked again.
  expect(mockCheckApplication).toHaveBeenCalledTimes(1)
  expect(mockCheckApplication).toHaveBeenCalledWith('web')
  expect(mockCheckContainer).toHaveBeenCalledWith('api')
  expect(mockCheckPage).toHaveBeenCalledTimes(1)
})

it('makes a domain unknown with the reason when one of its services cannot be checked', async () => {
  mockCheckApplication.mockRejectedValue({ message: 'The cluster agent did not answer in time.' })
  mockCheckContainer.mockResolvedValue({ data: { results: [] } })
  const { result } = renderStatuses()
  await waitFor(() => expect(result.current.isChecking).toBe(false))

  await act(() => result.current.checkDomain(appDomain))

  expect(result.current.getStatus(app)).toEqual({
    status: 'unknown',
    details: ['The cluster agent did not answer in time.', 'api did not return a check of this domain.'],
  })
})

it('replaces the result of a domain checked on its own once the page is checked again', async () => {
  mockCheckApplication.mockResolvedValue({
    data: { results: [{ domain_name: 'app.example.com', status: 'RESOLVES_TO_IP' }] },
  })
  mockCheckContainer.mockResolvedValue({
    data: { results: [{ domain_name: 'app.example.com', status: 'RESOLVES_TO_IP' }] },
  })
  const { result } = renderStatuses()
  await waitFor(() => expect(result.current.isChecking).toBe(false))
  await act(() => result.current.checkDomain(appDomain))
  expect(result.current.getStatus(app)?.status).toBe('valid')

  mockCheckPage.mockResolvedValueOnce({ data: { results: [failingApp] } })
  await act(async () => {
    await result.current.recheck()
  })
  await waitFor(() => expect(result.current.getStatus(app)?.status).toBe('failing'))
})
