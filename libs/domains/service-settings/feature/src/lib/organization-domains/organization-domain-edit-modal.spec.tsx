import { type OrganizationCustomDomainResponse } from 'qovery-typescript-axios'
import selectEvent from 'react-select-event'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { OrganizationDomainEditModal } from './organization-domain-edit-modal'

const mockEdit = jest.fn()
const loadedCnameTarget = { isLoading: false, isError: false, data: 'z1-gtw.qovery.dev' as string | null | undefined }
let mockCnameTarget = loadedCnameTarget
const mockCnameTargetQuery = jest.fn()
// `undefined`: the environment list is still loading.
let mockCanShare: boolean | undefined = true
let mockLinksFetching = false
let mockCanShareFailed = false
const mockRefetchCanShare = jest.fn()
jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual('@tanstack/react-query'),
  useQuery: ({ queryKey, select }: { queryKey: unknown[]; select?: (data: unknown) => unknown }) => {
    if (queryKey[0] === 'customDomains') {
      mockCnameTargetQuery(queryKey)
      return mockCnameTarget
    }
    const data = (() => {
      if (queryKey[0] === 'projects') return [{ id: 'project', name: 'zipline' }]
      if (queryKey[0] === 'environments' && queryKey[1] === 'routingModeMigrationPlan')
        return { dry_run: true, blockers: [], services: [], unrouted_services: [], services_with_pending_changes: [] }
      if (queryKey[0] === 'environments' && mockCanShare === undefined) return undefined
      if (queryKey[0] === 'environments')
        return [{ id: 'env', name: 'production', routing_capabilities: { can_share: mockCanShare } }]
      if (queryKey[0] === 'services')
        return [
          { id: 'web', name: 'web', serviceType: 'APPLICATION' },
          { id: 'api', name: 'api', serviceType: 'CONTAINER' },
          { id: 'worker', name: 'worker', serviceType: 'CONTAINER' },
        ]
      return undefined
    })()
    const failed = queryKey[0] === 'environments' && queryKey[1] !== 'routingModeMigrationPlan' && mockCanShareFailed
    return {
      data: select && data !== undefined ? select(data) : data,
      status: failed ? 'error' : 'success',
      isLoading: false,
      isError: failed,
      isFetching: false,
      refetch: mockRefetchCanShare,
    }
  },
}))
jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-1' }),
}))
const mockValidate = jest.fn()
jest.mock('@qovery/domains/custom-domains/data-access', () => ({
  ...jest.requireActual('@qovery/domains/custom-domains/data-access'),
  mutations: { validateEnvironmentCustomDomain: (...args: unknown[]) => mockValidate(...args) },
}))
jest.mock('@qovery/domains/services/feature', () => ({
  useLinks: ({ serviceId }: { serviceId: string }) => ({
    data: serviceId ? [{ internal_port: 8080, is_default: true }] : undefined,
    isLoading: !serviceId,
    isFetching: Boolean(serviceId) && mockLinksFetching,
    isError: false,
  }),
}))
jest.mock('@qovery/domains/environments/feature', () => ({
  useMigrateEnvironmentRoutingMode: () => ({ mutateAsync: jest.fn(), isLoading: false }),
}))
jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useSupportChat: () => ({ showChat: jest.fn() }),
}))
const mockSetModalDismissible = jest.fn()
jest.mock('@qovery/shared/ui', () => ({
  ...jest.requireActual('@qovery/shared/ui'),
  useModal: () => ({ enableAlertClickOutside: jest.fn(), setModalDismissible: mockSetModalDismissible }),
}))
jest.mock('@qovery/domains/custom-domains/feature', () => ({
  useEditOrganizationCustomDomain: () => ({ mutateAsync: mockEdit, isLoading: false }),
}))

const domain: OrganizationCustomDomainResponse = {
  domain: 'app.example.com',
  environment_id: 'env',
  project: { id: 'project', name: 'zipline' },
  environment: { id: 'env', name: 'production', routing_mode: 'PER_HOSTNAME_LISTENER_SET' },
  generate_certificate: true,
  use_cdn: false,
  routes: [
    {
      id: 'route-root',
      custom_domain_id: 'domain-web',
      service: { id: 'web', name: 'web', type: 'APPLICATION' },
      port: { id: 'port-1', name: 'p3000', internal_port: 3000 },
      path: '/',
      path_rewrite: null,
    },
    {
      id: 'route-cable',
      custom_domain_id: 'domain-web',
      service: { id: 'web', name: 'web', type: 'APPLICATION' },
      port: { id: 'port-1', name: 'p3000', internal_port: 3000 },
      path: '/cable',
      path_rewrite: null,
    },
    {
      id: 'route-api',
      custom_domain_id: 'domain-api',
      service: { id: 'api', name: 'api', type: 'CONTAINER' },
      port: null,
      path: '/api',
      path_rewrite: null,
    },
  ],
}

const onClose = jest.fn()
beforeEach(() => {
  jest.clearAllMocks()
  mockCnameTarget = loadedCnameTarget
  mockCanShare = true
  mockLinksFetching = false
  mockCanShareFailed = false
  mockEdit.mockResolvedValue(undefined)
  mockValidate.mockResolvedValue([])
})

it('shows the domain configuration, CNAME records and routes', () => {
  renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  // Title, then its sections, then the CNAME panel inside the domain configuration.
  expect(screen.getByRole('heading', { level: 2, name: 'Edit custom domain' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 3, name: 'Domain configuration' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 3, name: 'Routes' })).toBeInTheDocument()
  expect(screen.getByLabelText('Domain')).toHaveValue('app.example.com')
  expect(screen.getByText('app.example.com CNAME')).toBeInTheDocument()
  expect(screen.getByText('*.app.example.com CNAME')).toBeInTheDocument()
  expect(screen.getAllByText('z1-gtw.qovery.dev')).toHaveLength(2)
  expect(screen.getByRole('switch', { name: 'Generate certificate' })).toBeChecked()
  expect(screen.getByRole('switch', { name: 'Domain behind a CDN or DNS proxy' })).not.toBeChecked()
  // One item per service, with every path it serves.
  expect(screen.getByText('/, /cable')).toBeInTheDocument()
  expect(screen.getByText('Service: zipline/production/web')).toBeInTheDocument()
  expect(screen.getByText('Port: 3000')).toBeInTheDocument()
  expect(screen.getByText('Port: none')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
})

it('keeps the CNAME layout while the target loads', () => {
  mockCnameTarget = { isLoading: true, isError: false, data: undefined }
  renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  expect(screen.getByRole('heading', { level: 4, name: 'CNAME configuration' })).toBeInTheDocument()
  expect(screen.getByText('app.example.com CNAME')).toBeInTheDocument()
  expect(screen.getByText('*.app.example.com CNAME')).toBeInTheDocument()
  expect(screen.queryByText('z1-gtw.qovery.dev')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument()
})

it('loads the CNAME target of the environment once, whatever the number of services', () => {
  renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  // The modal renders once here: a query per service would show up as more calls.
  expect(mockCnameTargetQuery).toHaveBeenCalledTimes(1)
  expect(mockCnameTargetQuery).toHaveBeenCalledWith(['customDomains', 'environmentCnameTarget', 'env'])
})

it('explains a CNAME target that is not available yet', () => {
  mockCnameTarget = { isLoading: false, isError: false, data: null }
  renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  expect(screen.getAllByText("Available after the environment's first deployment")).toHaveLength(2)
  expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument()
})

it('explains a CNAME target that could not be loaded and retries it', async () => {
  const refetch = jest.fn()
  mockCnameTarget = { isLoading: false, isError: true, data: undefined, refetch } as typeof mockCnameTarget
  const { userEvent } = renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  expect(screen.getByText('CNAME configuration')).toBeInTheDocument()
  expect(screen.getAllByText('The CNAME target could not be loaded.')).toHaveLength(2)
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(refetch).toHaveBeenCalledTimes(1)
})

it('refuses a domain name the API would reject', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  await userEvent.clear(screen.getByLabelText('Domain'))
  await userEvent.type(screen.getByLabelText('Domain'), 'https://app.example.com')
  expect(await screen.findByText('Enter the domain without http:// or https://.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Save and redeploy' })).toBeDisabled()
})

it('saves the settings on every service in one request without redeploying', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  await userEvent.click(screen.getByRole('switch', { name: 'Domain behind a CDN or DNS proxy' }))
  expect(screen.getByRole('switch', { name: 'Generate certificate' })).not.toBeChecked()
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() =>
    expect(mockEdit).toHaveBeenCalledWith({
      environmentId: 'env',
      domainName: 'app.example.com',
      payload: {
        domain: 'app.example.com',
        use_cdn: true,
        generate_certificate: false,
        services: [
          { id: 'web', type: 'APPLICATION' },
          { id: 'api', type: 'CONTAINER' },
        ],
      },
      redeploy: false,
    })
  )
  expect(onClose).toHaveBeenCalled()
  // Locked during the request only.
  expect(mockSetModalDismissible.mock.calls).toEqual([[false], [true]])
  expect(mockSetModalDismissible.mock.invocationCallOrder[0]).toBeLessThan(mockEdit.mock.invocationCallOrder[0])
})

it('renames the domain from its current name', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  await userEvent.clear(screen.getByLabelText('Domain'))
  await userEvent.type(screen.getByLabelText('Domain'), 'www.example.com')
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() =>
    expect(mockEdit).toHaveBeenCalledWith(
      expect.objectContaining({
        domainName: 'app.example.com',
        payload: expect.objectContaining({ domain: 'www.example.com' }),
      })
    )
  )
})

it('says which path goes to which port when the paths of a service use different ports', () => {
  const routes = domain.routes.map((route) =>
    route.id === 'route-cable' ? { ...route, port: { id: 'port-2', name: 'p8080', internal_port: 8080 } } : route
  )
  renderWithProviders(<OrganizationDomainEditModal domain={{ ...domain, routes }} onClose={onClose} />)
  expect(screen.getByText('Ports: / → 3000, /cable → 8080')).toBeInTheDocument()
})

it('removes the domain from a service with all its paths and redeploys', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  // One action per service, next to every path it serves.
  expect(screen.getByText('/, /cable')).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: /^Remove domain from / })).toHaveLength(2)
  await userEvent.click(screen.getByRole('button', { name: 'Remove domain from web' }))
  expect(screen.getByRole('button', { name: 'Keep domain on web' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Save and redeploy' }))
  await waitFor(() =>
    expect(mockEdit).toHaveBeenCalledWith(
      expect.objectContaining({
        redeploy: true,
        payload: expect.objectContaining({ services: [{ id: 'api', type: 'CONTAINER' }] }),
      })
    )
  )
})

it('sends no service when every route is removed', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  await userEvent.click(screen.getByRole('button', { name: 'Remove domain from web' }))
  await userEvent.click(screen.getByRole('button', { name: 'Remove domain from api' }))
  expect(screen.getByText('Saving removes this domain from every service.')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() =>
    expect(mockEdit).toHaveBeenCalledWith(
      expect.objectContaining({ payload: expect.objectContaining({ services: [] }) })
    )
  )
})

it('cannot save a domain without a service that can be edited', async () => {
  const { userEvent } = renderWithProviders(
    <OrganizationDomainEditModal
      domain={{ ...domain, routes: [{ ...domain.routes[0], service: { id: 'job', name: 'cron', type: 'JOB' } }] }}
      onClose={onClose}
    />
  )
  await userEvent.click(screen.getByRole('switch', { name: 'Domain behind a CDN or DNS proxy' }))
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Save and redeploy' })).toBeDisabled()
})

it('shows conflicts next to their route and keeps the modal open', async () => {
  // The HTTP interceptor rejects with the response, not an AxiosError.
  mockEdit.mockRejectedValue({
    message: 'Conflict',
    response: {
      status: 400,
      data: {
        errors: [
          { service_id: 'api', message: 'www.example.com is already used by another service.' },
          { service_id: 'other', message: 'The environment cannot share this domain.' },
        ],
      },
    },
  })
  const { userEvent } = renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  await userEvent.clear(screen.getByLabelText('Domain'))
  await userEvent.type(screen.getByLabelText('Domain'), 'www.example.com')
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByText('www.example.com is already used by another service.')).toBeInTheDocument()
  expect(screen.getByText('The environment cannot share this domain.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  expect(onClose).not.toHaveBeenCalled()
  await userEvent.type(screen.getByLabelText('Domain'), 'x')
  expect(screen.queryByText('www.example.com is already used by another service.')).not.toBeInTheDocument()
})

it('shows other errors and keeps the modal open', async () => {
  mockEdit.mockRejectedValue({ message: 'You are not allowed to manage this environment.' })
  const { userEvent } = renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  await userEvent.click(screen.getByRole('button', { name: 'Save and redeploy' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('You are not allowed to manage this environment.')
  expect(onClose).not.toHaveBeenCalled()

  // A change starts a new attempt: the error of the previous one goes away, whether the domain or a route changed.
  await userEvent.type(screen.getByLabelText('Domain'), 'x')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Save and redeploy' }))
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Remove domain from api' }))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('adds a service to the domain and keeps its current services', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await screen.findByRole('heading', { level: 2, name: 'Add route' })
  // Locked to the environment of the domain, and only offers services the domain does not serve yet.
  expect(screen.getByLabelText('Project')).toBeDisabled()
  expect(screen.getByLabelText('Environment')).toBeDisabled()
  selectEvent.openMenu(screen.getByLabelText('Service'))
  expect(screen.queryByRole('option', { name: 'web' })).not.toBeInTheDocument()
  await selectEvent.select(screen.getByLabelText('Service'), 'worker', { container: document.body })
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))

  expect(await screen.findByText('Service: zipline/production/worker')).toBeInTheDocument()
  expect(screen.getByText('Port: 8080')).toBeInTheDocument()
  // The pre-check ignores the routes the domain already has.
  expect(mockValidate).toHaveBeenCalledWith({
    environmentId: 'env',
    payload: {
      domain: 'app.example.com',
      use_cdn: false,
      generate_certificate: true,
      original_domain: 'app.example.com',
      services: [
        { id: 'web', type: 'APPLICATION' },
        { id: 'api', type: 'CONTAINER' },
        { id: 'worker', type: 'CONTAINER' },
      ],
    },
  })
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() =>
    expect(mockEdit).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({
          services: [
            { id: 'web', type: 'APPLICATION' },
            { id: 'api', type: 'CONTAINER' },
            { id: 'worker', type: 'CONTAINER' },
          ],
        }),
      })
    )
  )
})

it('drops an added service before saving', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await screen.findByRole('heading', { level: 2, name: 'Add route' })
  await selectEvent.select(screen.getByLabelText('Service'), 'worker', { container: document.body })
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Remove route / of worker' }))
  expect(screen.queryByText('Service: zipline/production/worker')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
})

it('offers the routing migration instead of a second service when the environment cannot share a domain', () => {
  mockCanShare = false
  renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  expect(screen.queryByRole('button', { name: 'Add route' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Migrate environment' })).toBeInTheDocument()
})

it('replaces the service of a domain that cannot be shared, and cannot bring the original back alongside', async () => {
  mockCanShare = false
  const single = { ...domain, routes: domain.routes.filter(({ service }) => service.id === 'web') }
  const { userEvent } = renderWithProviders(<OrganizationDomainEditModal domain={single} onClose={onClose} />)
  await userEvent.click(screen.getByRole('button', { name: 'Remove domain from web' }))
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await screen.findByRole('heading', { level: 2, name: 'Add route' })
  // The removed service is not offered again, and is not checked with its replacement.
  selectEvent.openMenu(screen.getByLabelText('Service'))
  expect(screen.queryByRole('option', { name: 'web' })).not.toBeInTheDocument()
  await selectEvent.select(screen.getByLabelText('Service'), 'worker', { container: document.body })
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await screen.findByText('Service: zipline/production/worker')
  expect(mockValidate).toHaveBeenCalledWith(
    expect.objectContaining({
      payload: expect.objectContaining({ services: [{ id: 'worker', type: 'CONTAINER' }] }),
    })
  )
  expect(screen.getByRole('button', { name: 'Keep domain on web' })).toBeDisabled()
  expect(screen.queryByRole('button', { name: 'Add route' })).not.toBeInTheDocument()
})

it('stops adding services at the API limit of 50', () => {
  const routes = Array.from({ length: 50 }, (_, index) => ({
    ...domain.routes[0],
    id: `route-${index}`,
    custom_domain_id: `domain-${index}`,
    service: { id: `svc-${index}`, name: `svc-${index}`, type: 'CONTAINER' as const },
  }))
  renderWithProviders(<OrganizationDomainEditModal domain={{ ...domain, routes }} onClose={onClose} />)
  expect(screen.getByRole('button', { name: 'Add route' })).toBeDisabled()
})

it('cannot bring back a removed service once a replacement fills the 50 services', async () => {
  const routes = Array.from({ length: 50 }, (_, index) => ({
    ...domain.routes[0],
    id: `route-${index}`,
    custom_domain_id: `domain-${index}`,
    service: { id: `svc-${index}`, name: `svc-${index}`, type: 'CONTAINER' as const },
  }))
  const { userEvent } = renderWithProviders(
    <OrganizationDomainEditModal domain={{ ...domain, routes }} onClose={onClose} />
  )
  await userEvent.click(screen.getByRole('button', { name: 'Remove domain from svc-0' }))
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await screen.findByRole('heading', { level: 2, name: 'Add route' })
  await selectEvent.select(screen.getByLabelText('Service'), 'worker', { container: document.body })
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await screen.findByText('Service: zipline/production/worker')
  expect(screen.getByRole('button', { name: 'Keep domain on svc-0' })).toBeDisabled()
})

it('waits for the environment routing capabilities before offering to add a route', () => {
  mockCanShare = undefined
  renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  expect(screen.queryByRole('button', { name: 'Add route' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Migrate environment' })).not.toBeInTheDocument()
})

it('does not add a route to a domain that also routes to a service it cannot edit', () => {
  const routes = [
    ...domain.routes,
    { ...domain.routes[0], id: 'route-job', service: { id: 'job', name: 'cron', type: 'JOB' } },
  ]
  renderWithProviders(
    <OrganizationDomainEditModal domain={{ ...domain, routes } as OrganizationCustomDomainResponse} onClose={onClose} />
  )
  // Saving would drop the route of the job without the user removing it.
  expect(screen.queryByRole('button', { name: 'Add route' })).not.toBeInTheDocument()
})

it('waits for the ports of the service to refresh before adding its route', async () => {
  mockLinksFetching = true
  const { userEvent } = renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await screen.findByRole('heading', { level: 2, name: 'Add route' })
  await selectEvent.select(screen.getByLabelText('Service'), 'worker', { container: document.body })
  expect(screen.getByRole('button', { name: 'Add route' })).toBeDisabled()
})

it('offers to retry when the routing options of the environment fail to load', async () => {
  mockCanShare = undefined
  mockCanShareFailed = true
  const { userEvent } = renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  expect(screen.getByRole('alert')).toHaveTextContent('The routing options of the environment could not be loaded.')
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(mockRefetchCanShare).toHaveBeenCalledTimes(1)
})

it('cannot bring a removed service back while the routing options are unknown', async () => {
  mockCanShare = undefined
  const { userEvent } = renderWithProviders(<OrganizationDomainEditModal domain={domain} onClose={onClose} />)
  await userEvent.click(screen.getByRole('button', { name: 'Remove domain from web' }))
  // api still serves the domain: web could only come back on an environment known to share it.
  expect(screen.getByRole('button', { name: 'Keep domain on web' })).toBeDisabled()
})
