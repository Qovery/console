import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type OrganizationCustomDomainCheckResponse } from 'qovery-typescript-axios'
import { type PropsWithChildren } from 'react'
import { act, renderHook, waitFor } from '@qovery/shared/util-tests'
import { useOrganizationDomainDnsStatuses } from './use-organization-domain-dns-statuses'

const mockCheckPage = jest.fn()
const mockCheckDomain = jest.fn()
jest.mock('@qovery/domains/custom-domains/data-access', () => {
  const actual = jest.requireActual('@qovery/domains/custom-domains/data-access')
  return {
    ...actual,
    mutations: { ...actual.mutations, checkOrganizationCustomDomain: (...args: unknown[]) => mockCheckDomain(...args) },
  }
})
jest.mock('qovery-typescript-axios', () => {
  const actual = jest.requireActual('qovery-typescript-axios')
  class OrganizationCustomDomainApi extends actual.OrganizationCustomDomainApi {
    checkOrganizationCustomDomains(...args: unknown[]) {
      return mockCheckPage(...args)
    }
  }
  return { ...actual, OrganizationCustomDomainApi }
})

const app = { environment_id: 'env', domain: 'app.example.com' }
const api = { environment_id: 'env', domain: 'api.example.com' }
const checked = (
  domain: typeof app,
  status: OrganizationCustomDomainCheckResponse['checks'][number]['status']
): OrganizationCustomDomainCheckResponse => ({
  ...domain,
  checks: [{ service_id: 'web', service_type: 'APPLICATION', status, error_details: null }],
})
const page = (results: OrganizationCustomDomainCheckResponse[]) => ({ data: { results } })

// Query results and checks are dated with `Date.now()`: move it forward between steps.
let now = 1_000
beforeEach(() => {
  jest.clearAllMocks()
  now = 1_000
  jest.spyOn(Date, 'now').mockImplementation(() => now)
})
afterEach(() => jest.restoreAllMocks())

function renderStatuses() {
  const queryClient = new QueryClient()
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return renderHook(() => useOrganizationDomainDnsStatuses({ organizationId: 'org', page: 1, pageSize: 30 }), {
    wrapper,
  })
}

it('rechecks one domain without checking the page again, until the page is checked again', async () => {
  mockCheckPage.mockResolvedValueOnce(
    page([checked(app, 'DOMAIN_NOT_CONFIGURED'), checked(api, 'MATCHES_LOAD_BALANCER_HOST')])
  )
  const { result } = renderStatuses()
  await waitFor(() => expect(result.current.getStatus(app)?.status).toBe('failing'))

  let resolveDomain: (check: OrganizationCustomDomainCheckResponse) => void = () => undefined
  mockCheckDomain.mockReturnValue(new Promise((resolve) => (resolveDomain = resolve)))
  now = 2_000
  let recheck: Promise<void> = Promise.resolve()
  act(() => {
    recheck = result.current.recheckDomain(app)
  })
  expect(mockCheckDomain).toHaveBeenCalledWith({
    organizationId: 'org',
    environmentId: 'env',
    domain: 'app.example.com',
  })
  // Only the domain being checked waits for its result.
  expect(result.current.isCheckingDomain(app)).toBe(true)
  expect(result.current.isCheckingDomain(api)).toBe(false)

  await act(async () => {
    resolveDomain(checked(app, 'MATCHES_LOAD_BALANCER_HOST'))
    await recheck
  })
  expect(result.current.isCheckingDomain(app)).toBe(false)
  expect(result.current.getStatus(app)?.status).toBe('valid')
  expect(result.current.getStatus(api)?.status).toBe('valid')
  expect(mockCheckPage).toHaveBeenCalledTimes(1)

  // A later check of the page wins over the domain's own check.
  now = 3_000
  mockCheckPage.mockResolvedValueOnce(
    page([checked(app, 'DOMAIN_NOT_CONFIGURED'), checked(api, 'MATCHES_LOAD_BALANCER_HOST')])
  )
  await act(async () => {
    await result.current.recheck()
  })
  await waitFor(() => expect(result.current.getStatus(app)?.status).toBe('failing'))
  expect(mockCheckPage).toHaveBeenCalledTimes(2)
})

it('shows a domain check that could not run on that domain only', async () => {
  mockCheckPage.mockResolvedValueOnce(
    page([checked(app, 'MATCHES_LOAD_BALANCER_HOST'), checked(api, 'MATCHES_LOAD_BALANCER_HOST')])
  )
  mockCheckDomain.mockRejectedValue({ message: 'The cluster agent did not answer in time.' })
  const { result } = renderStatuses()
  await waitFor(() => expect(result.current.getStatus(app)?.status).toBe('valid'))

  now = 2_000
  await act(async () => {
    await result.current.recheckDomain(app)
  })
  expect(result.current.getStatus(app)).toEqual({
    status: 'unknown',
    details: ['The cluster agent did not answer in time.'],
  })
  expect(result.current.getStatus(api)?.status).toBe('valid')
})
