import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type PropsWithChildren } from 'react'
import { act, renderHook, waitFor } from '@qovery/shared/util-tests'
import { useOrganizationDomainDnsStatuses } from './use-organization-domain-dns-statuses'

const mockCheckPage = jest.fn()
jest.mock('qovery-typescript-axios', () => {
  const actual = jest.requireActual('qovery-typescript-axios')
  class OrganizationCustomDomainApi extends actual.OrganizationCustomDomainApi {
    checkOrganizationCustomDomains(...args: unknown[]) {
      return mockCheckPage(...args)
    }
  }
  return { ...actual, OrganizationCustomDomainApi }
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

beforeEach(() => mockCheckPage.mockReset().mockResolvedValue({ data: { results: [] } }))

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

it('keeps the statuses already known while another page size is checked', async () => {
  const api = { environment_id: 'env', domain: 'api.example.com' }
  mockCheckPage.mockResolvedValueOnce({ data: { results: [failingApp] } })
  const { result, rerender } = renderStatuses()
  await waitFor(() => expect(result.current.getStatus(app)?.status).toBe('failing'))

  let resolveCheck: (value: unknown) => void = () => undefined
  mockCheckPage.mockReturnValueOnce(new Promise((resolve) => (resolveCheck = resolve)))
  rerender({ pageFilters: { ...filters, pageSize: 100 } })
  await waitFor(() => expect(result.current.isChecking).toBe(true))
  expect(result.current.getStatus(app)?.status).toBe('failing')
  // Not checked yet: waiting for its status, not unknown.
  expect(result.current.getStatus(api)).toBeUndefined()

  await act(async () => resolveCheck({ data: { results: [{ ...api, checks: failingApp.checks }] } }))
  await waitFor(() => expect(result.current.isChecking).toBe(false))
  expect(result.current.getStatus(api)?.status).toBe('failing')
  // Not in the results of this page size anymore.
  expect(result.current.getStatus(app)?.status).toBe('unknown')
})
