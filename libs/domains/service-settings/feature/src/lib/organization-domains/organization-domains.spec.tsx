import { useQuery } from '@tanstack/react-query'
import { type OrganizationCustomDomainResponse } from 'qovery-typescript-axios'
import { Checkbox as MockCheckbox } from '@qovery/shared/ui'
import { act, renderWithProviders, screen, waitFor, within } from '@qovery/shared/util-tests'
import { OrganizationDomains, OrganizationDomainsContent } from './organization-domains'

const mockList = jest.fn()
let mockRoles = ['organization:org-1:admin']
let mockSearch: {
  page?: number
  pageSize?: number
  search?: string
  projectId?: string
  environmentId?: string
  status?: string
  sortBy?: string
  sortOrder?: string
} = {}
const mockSearchListeners = new Set<() => void>()
const mockNavigate = jest.fn()
jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-1' }),
  getRouteApi: () => ({
    useNavigate: () => mockNavigate,
    useSearch: () =>
      jest.requireActual('react').useSyncExternalStore(
        (listener: () => void) => {
          mockSearchListeners.add(listener)
          return () => mockSearchListeners.delete(listener)
        },
        () => mockSearch
      ),
  }),
}))
jest.mock('@tanstack/react-query', () => ({ ...jest.requireActual('@tanstack/react-query'), useQuery: jest.fn() }))
// The global test setup stubs `useDebounce`; this one really waits, like the real hook.
jest.mock('@qovery/shared/util-hooks', () => {
  const { useEffect, useState } = jest.requireActual('react')
  return {
    ...jest.requireActual('@qovery/shared/util-hooks'),
    useDebounce: <T,>(value: T, delay: number) => {
      const [debounced, setDebounced] = useState(value)
      useEffect(() => {
        const timeout = setTimeout(() => setDebounced(value), delay)
        return () => clearTimeout(timeout)
      }, [value, delay])
      return debounced
    },
  }
})
const mockRecheck = jest.fn()
const mockCheckDomain = jest.fn()
let mockCheckingDomains = new Set<string>()
let mockIsCheckingDns = false
let mockDnsRefreshFailed = false
let mockDnsStatuses = new Map<string, { status: string; details: string[] }>()
const mockDnsStatusesOptions = jest.fn()
const mockDnsStatusesFilters = jest.fn()
jest.mock('../hooks/use-organization-domain-dns-statuses/use-organization-domain-dns-statuses', () => ({
  useOrganizationDomainDnsStatuses: (filters: unknown, options: unknown) => {
    mockDnsStatusesFilters(filters)
    mockDnsStatusesOptions(options)
    return {
      getStatus: ({ environment_id, domain }: OrganizationCustomDomainResponse) =>
        mockDnsStatuses.get(`${environment_id}:${domain}`),
      isChecking: mockIsCheckingDns,
      isCheckingDomain: ({ domain }: OrganizationCustomDomainResponse) => mockCheckingDomains.has(domain),
      refreshFailed: mockDnsRefreshFailed,
      recheck: mockRecheck,
      checkDomain: mockCheckDomain,
    }
  },
}))
jest.mock('@qovery/shared/iam/feature', () => ({
  useUserRole: () => ({ roles: mockRoles, isQoveryAdminUser: mockRoles.includes('admin'), loading: false }),
}))
jest.mock('./organization-domain-row', () => ({
  OrganizationDomainRow: ({
    domain,
    selected,
    onSelectionChange,
    dnsStatus,
    dnsChecking,
    onCheckDns,
  }: {
    domain: OrganizationCustomDomainResponse
    selected: boolean
    onSelectionChange: (selected: boolean) => void
    dnsStatus?: { status: string }
    dnsChecking?: boolean
    onCheckDns?: () => void
  }) => (
    <tr>
      <td>
        <MockCheckbox
          aria-label={`Select ${domain.domain}`}
          checked={selected}
          onCheckedChange={(checked) => onSelectionChange(checked === true)}
        />
        {domain.domain}
      </td>
      <td>{`DNS of ${domain.domain}: ${dnsChecking ? 'checking' : dnsStatus?.status ?? 'loading'}`}</td>
      <td>
        <button type="button" onClick={onCheckDns}>{`Check DNS of ${domain.domain}`}</button>
      </td>
    </tr>
  ),
}))

const result = {
  results: [
    {
      domain: 'app.example.com',
      environment_id: 'env',
      project: { id: 'project-1', name: 'Project one' },
      routes: [
        {
          id: 'route',
          custom_domain_id: 'custom-domain',
          service: { id: 'service', name: 'web', type: 'APPLICATION' },
        },
      ],
    },
  ],
  total_count: 61,
}
const refetch = jest.fn()
let mockState = { data: result, isLoading: false, isFetching: false, isPreviousData: false, isError: false, refetch }

beforeEach(() => {
  mockList.mockClear()
  mockDnsStatuses = new Map()
  mockCheckDomain.mockReset()
  mockCheckingDomains = new Set()
  mockIsCheckingDns = false
  mockDnsRefreshFailed = false
  mockSearch = {}
  mockNavigate
    .mockReset()
    .mockImplementation(({ search }: { search: (prev: typeof mockSearch) => typeof mockSearch }) => {
      mockSearch = search(mockSearch)
      mockSearchListeners.forEach((listener) => listener())
    })
  mockRoles = ['organization:org-1:admin']
  mockState = { data: result, isLoading: false, isFetching: false, isPreviousData: false, isError: false, refetch }
  jest.mocked(useQuery).mockImplementation((options: unknown) => {
    const key = (options as { queryKey: unknown[] }).queryKey
    if (key[0] === 'customDomains') {
      mockList(key)
      return mockState as ReturnType<typeof useQuery>
    }
    if (key[0] === 'projects')
      return {
        data: [
          // Not in name order, like the API.
          { id: 'long-project', name: 'testprojectauditlogslongprojectname' },
          { id: 'project-2', name: 'Project two' },
          { id: 'project-1', name: 'Project one' },
        ],
      } as unknown as ReturnType<typeof useQuery>
    if (key[0] === 'environments')
      return {
        data: [
          { id: 'env-1', name: 'Production' },
          { id: 'long-environment', name: 'production-environment-with-a-long-name' },
        ],
      } as unknown as ReturnType<typeof useQuery>
    return { data: [] } as unknown as ReturnType<typeof useQuery>
  })
})

it('restricts organization domains to administrators', () => {
  mockRoles = []
  renderWithProviders(<OrganizationDomains />)
  expect(screen.getByText('Administrator access required')).toBeInTheDocument()
  expect(mockList).not.toHaveBeenCalled()
})

it('lets Qovery administrators manage any organization domains', () => {
  mockRoles = ['admin']
  renderWithProviders(<OrganizationDomains />)
  expect(screen.queryByText('Administrator access required')).not.toBeInTheDocument()
  expect(mockList).toHaveBeenCalled()
})

it('uses server pagination and resets to the first page when searching', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  await userEvent.click(screen.getByTestId('button-next-page'))
  expect(mockList.mock.lastCall[0]).toEqual(expect.arrayContaining([expect.objectContaining({ page: 2 })]))
  await userEvent.type(screen.getByRole('textbox', { name: 'Search domains' }), 'example')
  await waitFor(() =>
    expect(mockList.mock.lastCall[0]).toEqual(
      expect.arrayContaining([expect.objectContaining({ page: 1, search: 'example' })])
    )
  )
})

it('waits for typing to pause before searching', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  await userEvent.type(screen.getByRole('textbox', { name: 'Search domains' }), 'api.example')
  expect(screen.getByRole('textbox', { name: 'Search domains' })).toHaveValue('api.example')
  const searchedKeys = () =>
    mockList.mock.calls.map(([key]) => (key as [string, string, string, { search?: string }])[3]?.search)
  // No request for the partial values typed before the pause.
  expect(searchedKeys()).not.toContain('a')
  await waitFor(() => expect(searchedKeys()).toContain('api.example'))
  expect(searchedKeys().filter((search) => search && search !== 'api.example')).toEqual([])
})

it('shows skeleton rows instead of the previous results while a search is pending or loading', async () => {
  const { container, userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  const skeletonRows = () => container.querySelectorAll('tbody tr[aria-hidden="true"]')
  expect(skeletonRows()).toHaveLength(0)

  // Waiting for typing to pause.
  await userEvent.type(screen.getByRole('textbox', { name: 'Search domains' }), 'api')
  expect(skeletonRows()).toHaveLength(10)
  expect(screen.queryByText('app.example.com')).not.toBeInTheDocument()

  // The request for the new search is running; the previous results are still kept by the query.
  mockState = { ...mockState, isFetching: true, isPreviousData: true }
  await waitFor(() =>
    expect(mockList.mock.lastCall[0]).toEqual(expect.arrayContaining([expect.objectContaining({ search: 'api' })]))
  )
  expect(skeletonRows()).toHaveLength(10)
})

it('keeps the rows during a background refresh of the same results', () => {
  mockState = { ...mockState, isFetching: true }
  const { container } = renderWithProviders(<OrganizationDomainsContent />)
  expect(container.querySelectorAll('tbody tr[aria-hidden="true"]')).toHaveLength(0)
  expect(screen.getByText('app.example.com')).toBeInTheDocument()
})

it('shows skeleton rows while domains are loading', () => {
  mockState = { ...mockState, data: undefined, isLoading: true, isFetching: true } as unknown as typeof mockState
  const { container } = renderWithProviders(<OrganizationDomainsContent />)
  expect(container.querySelectorAll('tbody tr[aria-hidden="true"]')).toHaveLength(10)
  expect(screen.queryByText('No domains configured. Add a custom domain to a service.')).not.toBeInTheDocument()
})

it('reads the page from the URL and writes it back when paging', async () => {
  mockSearch = { page: 2 }
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  expect(mockList.mock.lastCall[0]).toEqual(expect.arrayContaining([expect.objectContaining({ page: 2 })]))
  await userEvent.click(screen.getByTestId('button-next-page'))
  expect(mockNavigate).toHaveBeenLastCalledWith(expect.objectContaining({ replace: false }))
  expect(mockSearch).toEqual({ page: 3 })
  await userEvent.click(screen.getByTestId('button-previous-page'))
  expect(mockSearch).toEqual({ page: 2 })
  await userEvent.type(screen.getByRole('textbox', { name: 'Search domains' }), 'e')
  await waitFor(() => expect(mockSearch).toEqual({ page: 1, search: 'e' }))
  expect(mockNavigate).toHaveBeenLastCalledWith(expect.objectContaining({ replace: true }))
})

it('explains an empty page reached through the URL', () => {
  mockSearch = { page: 9 }
  mockState = { ...mockState, data: { results: [], total_count: 61 } }
  renderWithProviders(<OrganizationDomainsContent />)
  expect(screen.getByText('No domains on this page.')).toBeInTheDocument()
})

it('explains a search without results', async () => {
  mockState = { ...mockState, data: { results: [], total_count: 0 } }
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  await userEvent.type(screen.getByRole('textbox', { name: 'Search domains' }), 'nothing')
  expect(await screen.findByText('No matching domains. Adjust your filters or search.')).toBeInTheDocument()
})

it('offers retry when listing fails', async () => {
  mockState = { ...mockState, data: undefined, isError: true } as unknown as typeof mockState
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  expect(screen.getByText('Unable to load domains.')).toBeInTheDocument()
  expect(screen.queryByText('app.example.com')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(refetch).toHaveBeenCalled()
})

it('keeps the rows when a refresh fails and offers to retry it', async () => {
  mockState = { ...mockState, isError: true }
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  expect(screen.getByText('app.example.com')).toBeInTheDocument()
  expect(screen.getByRole('alert')).toHaveTextContent('The domains could not be refreshed and may be out of date.')
  expect(screen.queryByText('Unable to load domains.')).not.toBeInTheDocument()
  await userEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Retry' }))
  expect(refetch).toHaveBeenCalled()
})

it('renders the domains list', () => {
  const { baseElement } = renderWithProviders(<OrganizationDomainsContent />)
  expect(screen.getByText('app.example.com')).toBeInTheDocument()
  expect(baseElement).toMatchSnapshot()
})

it('filters from the column headers and clears the environment when changing projects', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  const environmentFilter = screen.getByRole('button', { name: 'Environment' })
  expect(environmentFilter).toBeDisabled()
  const projectFilter = screen.getByRole('button', { name: 'Project' })
  expect(projectFilter.closest('th')).toBeInTheDocument()
  await userEvent.click(projectFilter)
  // Listed by name, not by id.
  expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
    'Project one',
    'Project two',
    'testprojectauditlogslongprojectname',
  ])
  await userEvent.click(screen.getByRole('menuitem', { name: 'Project one' }))
  await userEvent.click(environmentFilter)
  await userEvent.click(screen.getByRole('menuitem', { name: 'Production' }))
  await userEvent.click(screen.getByTestId('button-next-page'))
  expect(mockList.mock.lastCall[0]).toEqual(
    expect.arrayContaining([expect.objectContaining({ projectId: 'project-1', environmentId: 'env-1', page: 2 })])
  )
  await userEvent.click(screen.getByRole('button', { name: 'Project one' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Project two' }))
  expect(mockList.mock.lastCall[0]).toEqual(
    expect.arrayContaining([expect.objectContaining({ projectId: 'project-2', environmentId: undefined, page: 1 })])
  )
  await userEvent.click(screen.getByRole('button', { name: 'Clear Project filter' }))
  expect(mockList.mock.lastCall[0]).toEqual(
    expect.arrayContaining([expect.objectContaining({ projectId: undefined, environmentId: undefined, page: 1 })])
  )
})

it('sorts by domain name A to Z by default, for the list and its DNS checks', () => {
  renderWithProviders(<OrganizationDomainsContent />)
  expect(mockList.mock.lastCall[0]).toEqual(
    expect.arrayContaining([expect.objectContaining({ sortBy: 'DOMAIN', sortOrder: 'ASC' })])
  )
  expect(mockDnsStatusesFilters).toHaveBeenLastCalledWith(
    expect.objectContaining({ sortBy: 'DOMAIN', sortOrder: 'ASC' })
  )
  expect(screen.getByRole('columnheader', { name: /Domain/ })).toHaveAttribute('aria-sort', 'ascending')
  expect(screen.getByRole('columnheader', { name: /Project/ })).toHaveAttribute('aria-sort', 'none')
  for (const name of ['Status', 'Routes', 'Actions']) {
    expect(screen.getByRole('columnheader', { name: new RegExp(name) })).not.toHaveAttribute('aria-sort')
  }
})

it('toggles the sort from the column headers, from the first page, and keeps it in the URL', async () => {
  mockSearch = { page: 3 }
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  const domainHeader = () => screen.getByRole('columnheader', { name: /Domain/ })

  await userEvent.click(within(domainHeader()).getByRole('button', { name: 'Domain' }))
  expect(mockNavigate).toHaveBeenLastCalledWith(expect.objectContaining({ replace: true }))
  expect(mockSearch).toEqual({ page: 1, sortOrder: 'DESC' })
  expect(domainHeader()).toHaveAttribute('aria-sort', 'descending')
  expect(mockList.mock.lastCall[0]).toEqual(
    expect.arrayContaining([expect.objectContaining({ sortBy: 'DOMAIN', sortOrder: 'DESC', page: 1 })])
  )
  await userEvent.click(within(domainHeader()).getByRole('button', { name: 'Domain' }))
  expect(mockSearch).toEqual({ page: 1 })

  // Another column starts ascending, then toggles.
  await userEvent.click(screen.getByRole('button', { name: 'Sort by Project' }))
  expect(mockSearch).toEqual({ page: 1, sortBy: 'PROJECT' })
  expect(screen.getByRole('columnheader', { name: /Project/ })).toHaveAttribute('aria-sort', 'ascending')
  expect(domainHeader()).toHaveAttribute('aria-sort', 'none')
  await userEvent.click(screen.getByRole('button', { name: 'Sort by Project' }))
  expect(mockSearch).toEqual({ page: 1, sortBy: 'PROJECT', sortOrder: 'DESC' })
  expect(mockDnsStatusesFilters).toHaveBeenLastCalledWith(
    expect.objectContaining({ sortBy: 'PROJECT', sortOrder: 'DESC', page: 1 })
  )

  // The environment is sortable even before a project is chosen to filter it.
  expect(screen.getByRole('button', { name: 'Environment' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Sort by Environment' }))
  expect(mockSearch).toEqual({ page: 1, sortBy: 'ENVIRONMENT' })
})

it('reads the sort from the URL', () => {
  mockSearch = { sortBy: 'ENVIRONMENT', sortOrder: 'DESC' }
  renderWithProviders(<OrganizationDomainsContent />)
  expect(mockList.mock.lastCall[0]).toEqual(
    expect.arrayContaining([expect.objectContaining({ sortBy: 'ENVIRONMENT', sortOrder: 'DESC' })])
  )
  expect(screen.getByRole('columnheader', { name: /Environment/ })).toHaveAttribute('aria-sort', 'descending')
})

it('keeps filtering and searching with any sort', async () => {
  mockSearch = { sortBy: 'PROJECT', sortOrder: 'DESC' }
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  await userEvent.click(screen.getByRole('button', { name: 'Project' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Project one' }))
  await userEvent.type(screen.getByRole('textbox', { name: 'Search domains' }), 'app')
  await waitFor(() =>
    expect(mockList.mock.lastCall[0]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ projectId: 'project-1', search: 'app', sortBy: 'PROJECT', sortOrder: 'DESC' }),
      ])
    )
  )
  expect(mockSearch).toEqual(expect.objectContaining({ sortBy: 'PROJECT', sortOrder: 'DESC' }))
})

it('selects all without changing the sort, and clears the selection when sorting', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  await userEvent.click(screen.getByRole('checkbox', { name: 'Select all domains on this page' }))
  expect(mockNavigate).not.toHaveBeenCalled()
  expect(screen.getByText('1 selected domain')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Domain' }))
  expect(screen.queryByRole('region', { name: 'Selected domain actions' })).not.toBeInTheDocument()
  expect(screen.getByRole('checkbox', { name: 'Select app.example.com' })).not.toBeChecked()
})

it('keeps the header filters available when there are no matching domains', () => {
  mockState = { ...mockState, data: { results: [], total_count: 0 } }
  renderWithProviders(<OrganizationDomainsContent />)
  const table = screen.getByRole('table')
  expect(within(table).getByRole('button', { name: 'Project' })).toBeInTheDocument()
  expect(within(table).getByText(/No domains configured/)).toBeInTheDocument()
})

it('truncates long selected labels while preserving the project and environment identifiers', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  await userEvent.click(screen.getByRole('button', { name: 'Project' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'testprojectauditlogslongprojectname' }))
  expect(screen.getByRole('button', { name: 'testprojecta…' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Environment' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'production-environment-with-a-long-name' }))
  expect(screen.getByRole('button', { name: 'production-e…' })).toBeInTheDocument()
  expect(mockList.mock.lastCall[0]).toEqual(
    expect.arrayContaining([expect.objectContaining({ projectId: 'long-project', environmentId: 'long-environment' })])
  )
  await userEvent.click(screen.getByRole('button', { name: 'Clear Project filter' }))
  expect(mockList.mock.lastCall[0]).toEqual(
    expect.arrayContaining([expect.objectContaining({ projectId: undefined, environmentId: undefined })])
  )
})

it('selects visible rows, unselects them and clears selection on pagination or search changes', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  await userEvent.click(screen.getByRole('checkbox', { name: 'Select all domains on this page' }))
  expect(screen.getByText('1 selected domain')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Unselect' }))
  expect(screen.queryByRole('region', { name: 'Selected domain actions' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('checkbox', { name: 'Select app.example.com' }))
  await userEvent.click(screen.getByTestId('button-next-page'))
  expect(screen.queryByRole('region', { name: 'Selected domain actions' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('checkbox', { name: 'Select app.example.com' }))
  await userEvent.type(screen.getByRole('textbox', { name: 'Search domains' }), 'example')
  expect(screen.queryByRole('region', { name: 'Selected domain actions' })).not.toBeInTheDocument()
})

it('does not bring back the selection of a page when returning to it', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  const actionBar = () => screen.queryByRole('region', { name: 'Selected domain actions' })
  await userEvent.click(screen.getByRole('checkbox', { name: 'Select app.example.com' }))
  await userEvent.click(screen.getByTestId('button-next-page'))
  await userEvent.click(screen.getByTestId('button-previous-page'))
  expect(actionBar()).not.toBeInTheDocument()
  expect(screen.getByRole('checkbox', { name: 'Select app.example.com' })).not.toBeChecked()

  // Through browser history, which changes the URL without the pagination.
  await userEvent.click(screen.getByRole('checkbox', { name: 'Select app.example.com' }))
  act(() => {
    mockSearch = { page: 2 }
    mockSearchListeners.forEach((listener) => listener())
  })
  act(() => {
    mockSearch = {}
    mockSearchListeners.forEach((listener) => listener())
  })
  expect(actionBar()).not.toBeInTheDocument()
})

it('shows the statuses loading and no counts while the page is checked', () => {
  // The hook gives no status while the page is checked.
  mockIsCheckingDns = true
  renderWithProviders(<OrganizationDomainsContent />)
  expect(screen.getByText('DNS of app.example.com: loading')).toBeInTheDocument()
  expect(screen.queryByText('Loading…')).not.toBeInTheDocument()
  expect(screen.queryByRole('group', { name: 'DNS status on this page' })).not.toBeInTheDocument()
})

it('keeps the counts of a domain checked on its own until its result arrives', () => {
  mockDnsStatuses = new Map([['env:app.example.com', { status: 'failing', details: [] }]])
  mockCheckingDomains = new Set(['app.example.com'])
  renderWithProviders(<OrganizationDomainsContent />)
  expect(screen.getByText('DNS of app.example.com: checking')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '1 failing' })).toBeInTheDocument()
})

it.each([
  ['domains', {}, true],
  ['the previous results while new ones load', { data: { results: [], total_count: 0 }, isPreviousData: true }, true],
  ['rows kept after a failed refresh', { isError: true }, true],
  ['no domains', { data: { results: [], total_count: 0 } }, false],
  ['a list that failed to load', { data: undefined, isError: true }, false],
])('runs the DNS check of a page with %s only when it has domains to check', (_, state, enabled) => {
  mockState = { ...mockState, ...state } as typeof mockState
  renderWithProviders(<OrganizationDomainsContent />)
  expect(mockDnsStatusesOptions).toHaveBeenLastCalledWith({ enabled })
})

it('has no page-wide DNS check: domains are checked from their row', () => {
  renderWithProviders(<OrganizationDomainsContent />)
  expect(screen.queryByRole('button', { name: 'Check DNS records' })).not.toBeInTheDocument()
})

it('checks the DNS of one domain from its row', async () => {
  mockDnsStatuses = new Map([['env:app.example.com', { status: 'failing', details: [] }]])
  const { rerender, userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  await userEvent.click(screen.getByRole('button', { name: 'Check DNS of app.example.com' }))
  expect(mockCheckDomain).toHaveBeenCalledWith(result.results[0])
  expect(mockRecheck).not.toHaveBeenCalled()

  mockCheckingDomains = new Set(['app.example.com'])
  rerender(<OrganizationDomainsContent />)
  expect(screen.getByText('DNS of app.example.com: checking')).toBeInTheDocument()
})

it('shows an indeterminate page checkbox for partial selection and selects only visible rows', async () => {
  mockState = {
    ...mockState,
    data: { ...result, results: [result.results[0], { ...result.results[0], domain: 'other.example.com' }] },
  }
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  await userEvent.click(screen.getByRole('checkbox', { name: 'Select app.example.com' }))
  const selectPage = screen.getByRole('checkbox', { name: 'Select all domains on this page' })
  expect(selectPage).toBePartiallyChecked()
  await userEvent.click(selectPage)
  expect(screen.getByText('2 selected domains')).toBeInTheDocument()
  expect(selectPage).toBeChecked()
  await userEvent.click(selectPage)
  expect(screen.queryByRole('region', { name: 'Selected domain actions' })).not.toBeInTheDocument()
})

it('counts DNS statuses on the page and filters the page by status', async () => {
  mockState = {
    ...mockState,
    data: {
      ...result,
      results: [
        result.results[0],
        { ...result.results[0], domain: 'api.example.com' },
        { ...result.results[0], domain: 'www.example.com' },
      ],
    },
  }
  mockDnsStatuses = new Map([
    ['env:app.example.com', { status: 'valid', details: [] }],
    ['env:api.example.com', { status: 'failing', details: ['Wrong host'] }],
    ['env:www.example.com', { status: 'valid', details: [] }],
  ])
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  const summary = screen.getByRole('group', { name: 'DNS status on this page' })
  expect(
    within(summary)
      .getAllByRole('button')
      .map((button) => button.textContent)
  ).toEqual(['1 failing', '2 valid'])

  await userEvent.click(within(summary).getByRole('button', { name: '1 failing' }))
  expect(screen.getByText('api.example.com')).toBeInTheDocument()
  expect(screen.queryByText('app.example.com')).not.toBeInTheDocument()
  expect(within(summary).getByRole('button', { name: '1 failing' })).toHaveAttribute('aria-pressed', 'true')
  expect(mockSearch).toEqual({ page: 1, status: 'failing' })

  await userEvent.click(screen.getByRole('button', { name: 'Clear Status filter' }))
  expect(screen.getByText('app.example.com')).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Status' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Valid' }))
  expect(screen.queryByText('api.example.com')).not.toBeInTheDocument()
  expect(screen.getByText('www.example.com')).toBeInTheDocument()
})

it('disables the Status filter without statuses to choose from, but still lets an active one be cleared', async () => {
  // The checks are loading: no status to choose from.
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  const search = screen.getByRole('textbox', { name: 'Search domains' })
  expect(screen.getByRole('button', { name: 'Status' })).toBeDisabled()

  // The checks are back. A trailing space renders again without changing the search.
  mockDnsStatuses = new Map([['env:app.example.com', { status: 'failing', details: [] }]])
  await userEvent.type(search, ' ')
  await userEvent.click(screen.getByRole('button', { name: 'Status' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Failing' }))

  // The statuses are not known anymore, as after a new search: the active filter cannot change but can be cleared.
  mockDnsStatuses = new Map()
  await userEvent.type(search, ' ')
  expect(screen.getByRole('button', { name: 'Failing' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Clear Status filter' }))
  expect(screen.getByRole('button', { name: 'Status' })).toBeDisabled()
})

it('keeps the DNS statuses of a failed re-check and offers to retry it', async () => {
  mockDnsStatuses = new Map([['env:app.example.com', { status: 'failing', details: [] }]])
  mockDnsRefreshFailed = true
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  expect(screen.getByRole('alert')).toHaveTextContent('The DNS statuses could not be refreshed and may be out of date.')
  expect(screen.getByRole('button', { name: '1 failing' })).toBeInTheDocument()
  await userEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Retry' }))
  expect(mockRecheck).toHaveBeenCalledTimes(1)
})

it('keeps the counts and the status filter during a DNS re-check', async () => {
  mockDnsStatuses = new Map([['env:app.example.com', { status: 'failing', details: [] }]])
  const { container, userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  const skeletonRows = () => container.querySelectorAll('tbody tr[aria-hidden="true"]')
  await userEvent.click(screen.getByRole('button', { name: '1 failing' }))

  // A re-check starts while the previous statuses are still known. A trailing space renders again.
  mockIsCheckingDns = true
  await userEvent.type(screen.getByRole('textbox', { name: 'Search domains' }), ' ')
  expect(screen.getByRole('button', { name: '1 failing' })).toHaveAttribute('aria-pressed', 'true')
  expect(skeletonRows()).toHaveLength(0)
  expect(screen.getByText('app.example.com')).toBeInTheDocument()
})

it('shows skeleton rows instead of an empty status filter result while the DNS checks load', async () => {
  mockDnsStatuses = new Map([['env:app.example.com', { status: 'failing', details: [] }]])
  const { container, userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  const skeletonRows = () => container.querySelectorAll('tbody tr[aria-hidden="true"]')
  const search = screen.getByRole('textbox', { name: 'Search domains' })
  await userEvent.click(screen.getByRole('button', { name: '1 failing' }))
  expect(screen.getByText('app.example.com')).toBeInTheDocument()

  // A new search keeps the status filter, but the checks of its rows are not back yet.
  mockDnsStatuses = new Map()
  await userEvent.type(search, 'app')
  await waitFor(() =>
    expect(mockList.mock.lastCall[0]).toEqual(expect.arrayContaining([expect.objectContaining({ search: 'app' })]))
  )
  expect(skeletonRows()).toHaveLength(10)
  expect(screen.queryByText('No failing domains on this page.')).not.toBeInTheDocument()

  // The checks are back and no row matches. A trailing space renders again without changing the search.
  mockDnsStatuses = new Map([['env:app.example.com', { status: 'valid', details: [] }]])
  await userEvent.type(search, ' ')
  expect(skeletonRows()).toHaveLength(0)
  expect(screen.getByText('No failing domains on this page.')).toBeInTheDocument()
})

it('reads the page size from the URL and writes it back on the first page', async () => {
  mockSearch = { page: 1, pageSize: 10 }
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  expect(mockList.mock.lastCall[0]).toEqual(
    expect.arrayContaining([expect.objectContaining({ page: 1, pageSize: 10 })])
  )
  expect(screen.getByTestId('select-page-size')).toHaveValue('10')
  // Paging keeps the page size.
  await userEvent.click(screen.getByTestId('button-next-page'))
  expect(mockSearch).toEqual({ page: 2, pageSize: 10 })
  await userEvent.selectOptions(screen.getByTestId('select-page-size'), '100')
  expect(mockNavigate).toHaveBeenLastCalledWith(expect.objectContaining({ replace: true }))
  expect(mockSearch).toEqual({ page: 1, pageSize: 100 })
  expect(mockList.mock.lastCall[0]).toEqual(
    expect.arrayContaining([expect.objectContaining({ page: 1, pageSize: 100 })])
  )
})

it('reads the search and the filters from the URL', () => {
  mockSearch = { search: 'app', projectId: 'project-1', environmentId: 'env-1', status: 'failing' }
  mockDnsStatuses = new Map([['env:app.example.com', { status: 'failing', details: [] }]])
  renderWithProviders(<OrganizationDomainsContent />)
  expect(screen.getByRole('textbox', { name: 'Search domains' })).toHaveValue('app')
  expect(mockList.mock.lastCall[0]).toEqual(
    expect.arrayContaining([expect.objectContaining({ search: 'app', projectId: 'project-1', environmentId: 'env-1' })])
  )
  expect(screen.getByRole('button', { name: 'Project one' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Production' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '1 failing' })).toHaveAttribute('aria-pressed', 'true')
})

it('ignores an environment without its project in the URL', () => {
  mockSearch = { environmentId: 'env-1' }
  renderWithProviders(<OrganizationDomainsContent />)
  expect(mockList.mock.lastCall[0]).toEqual(
    expect.arrayContaining([expect.objectContaining({ environmentId: undefined })])
  )
})

it('writes the filters to the URL', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  await userEvent.click(screen.getByRole('button', { name: 'Project' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Project one' }))
  expect(mockSearch).toEqual({ page: 1, projectId: 'project-1' })
  expect(mockNavigate).toHaveBeenLastCalledWith(expect.objectContaining({ replace: true }))
})

it('shows the search of the URL after a browser history change', async () => {
  mockSearch = { search: 'app' }
  renderWithProviders(<OrganizationDomainsContent />)
  act(() => {
    mockSearch = { search: 'api' }
    mockSearchListeners.forEach((listener) => listener())
  })
  expect(screen.getByRole('textbox', { name: 'Search domains' })).toHaveValue('api')
  // Waiting longer than the search debounce: the previous search is not written back.
  await act(() => new Promise((resolve) => setTimeout(resolve, 400)))
  expect(mockSearch).toEqual({ search: 'api' })
  expect(mockNavigate).not.toHaveBeenCalled()
})

it('pages within the current search while a new one is typed, then starts the typed search from the first page', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainsContent />)
  await userEvent.type(screen.getByRole('textbox', { name: 'Search domains' }), 'app')
  await userEvent.click(screen.getByTestId('button-next-page'))
  expect(mockSearch).toEqual({ page: 2 })
  await waitFor(() => expect(mockSearch).toEqual({ page: 1, search: 'app' }))
})
