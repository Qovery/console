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
  return renderHook(() => useOrganizationDomainDnsStatuses(filters, options), { wrapper })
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
