import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type PropsWithChildren } from 'react'
import { renderHook, waitFor } from '@qovery/shared/util-tests'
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

it('sends no DNS check when disabled', async () => {
  const { result } = renderStatuses({ enabled: false })
  // Let a request that should not exist have a chance to start.
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(mockCheckPage).not.toHaveBeenCalled()
  expect(result.current.isChecking).toBe(false)
})
