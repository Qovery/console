import { useQuery } from '@tanstack/react-query'
import { AxiosError, AxiosHeaders } from 'axios'
import selectEvent from 'react-select-event'
import { act, renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { OrganizationDomainCreateModal } from './organization-domain-create-modal'

const mockCreate = jest.fn()
const mockValidate = jest.fn()
let mockCanShare = true
let mockLinks = [{ internal_port: 3000, is_default: true }]
jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-1' }),
}))
jest.mock('@tanstack/react-query', () => ({ ...jest.requireActual('@tanstack/react-query'), useQuery: jest.fn() }))
jest.mock('@qovery/domains/custom-domains/data-access', () => ({
  ...jest.requireActual('@qovery/domains/custom-domains/data-access'),
  mutations: { validateEnvironmentCustomDomain: (...args: unknown[]) => mockValidate(...args) },
}))
const mockSetModalDismissible = jest.fn()
jest.mock('@qovery/shared/ui', () => ({
  ...jest.requireActual('@qovery/shared/ui'),
  useModal: () => ({ enableAlertClickOutside: jest.fn(), setModalDismissible: mockSetModalDismissible }),
}))
// Read like mutation state, so changing it renders the modal again without remounting it.
let mockIsCreating = false
const mockIsCreatingListeners = new Set<() => void>()
const setMockIsCreating = (value: boolean) => {
  mockIsCreating = value
  mockIsCreatingListeners.forEach((listener) => listener())
}
jest.mock('@qovery/domains/custom-domains/feature', () => ({
  useCreateEnvironmentCustomDomain: () => ({
    mutateAsync: mockCreate,
    isLoading: jest.requireActual('react').useSyncExternalStore(
      (listener: () => void) => {
        mockIsCreatingListeners.add(listener)
        return () => mockIsCreatingListeners.delete(listener)
      },
      () => mockIsCreating
    ),
  }),
}))
let mockLinksFailed = false
let mockCnameTargetFailed = false
const mockRefetchCnameTarget = jest.fn()
const mockRefetchLinks = jest.fn()
jest.mock('@qovery/domains/services/feature', () => ({
  useLinks: ({ serviceId }: { serviceId: string }) => ({
    data: serviceId && !mockLinksFailed ? mockLinks : undefined,
    isLoading: !serviceId,
    isError: Boolean(serviceId) && mockLinksFailed,
    refetch: mockRefetchLinks,
  }),
}))

const mockMigrate = jest.fn()
let mockPlan: Record<string, unknown> = {}
let mockPlanFailed = false
let mockPlanPaused = false
const mockRefetchPlan = jest.fn()
jest.mock('@qovery/domains/environments/feature', () => ({
  useMigrateEnvironmentRoutingMode: () => ({ mutateAsync: mockMigrate, isLoading: false }),
}))
const mockShowChat = jest.fn()
jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useSupportChat: () => ({ showChat: mockShowChat }),
}))

const onClose = jest.fn()

beforeEach(() => {
  jest.clearAllMocks()
  mockIsCreating = false
  mockLinksFailed = false
  mockCnameTargetFailed = false
  mockCanShare = true
  mockPlanFailed = false
  mockPlanPaused = false
  mockPlan = {
    dry_run: true,
    blockers: [],
    services: [
      {
        service_id: 'anycable',
        service_type: 'APPLICATION',
        legacy_hostname: 'old.zipline.dev',
        legacy_hostnames: ['old.zipline.dev'],
        new_hostname: 'anycable-production.zipline.dev',
        variables: [],
      },
    ],
    unrouted_services: [],
    services_with_pending_changes: ['web'],
  }
  mockMigrate.mockResolvedValue({ ...mockPlan, dry_run: false })
  mockLinks = [{ internal_port: 3000, is_default: true }]
  mockValidate.mockResolvedValue([])
  mockCreate.mockResolvedValue({ domain: 'learn.acme.com', impacted_services: [] })
  jest.mocked(useQuery).mockImplementation((options: unknown) => {
    const { queryKey, select, enabled } = options as {
      queryKey: unknown[]
      select?: (data: unknown) => unknown
      enabled?: boolean
    }
    const data = (() => {
      if (enabled === false) return undefined
      if (queryKey[0] === 'projects') return [{ id: 'project-1', name: 'zipline' }]
      if (queryKey[0] === 'environments' && queryKey[1] === 'routingModeMigrationPlan') return mockPlan
      if (queryKey[0] === 'environments')
        return [{ id: 'env-1', name: 'production', routing_capabilities: { can_share: mockCanShare } }]
      if (queryKey[0] === 'services')
        return [
          { id: 'anycable', name: 'anycable', serviceType: 'APPLICATION' },
          { id: 'web', name: 'web', serviceType: 'CONTAINER' },
          { id: 'db', name: 'db', serviceType: 'DATABASE' },
        ]
      if (queryKey[0] === 'customDomains') return mockCnameTargetFailed ? undefined : 'z8f3a91c2-gtw.qovery.dev'
      return undefined
    })()
    const failed =
      (queryKey[0] === 'customDomains' && enabled !== false && mockCnameTargetFailed) ||
      (queryKey[1] === 'routingModeMigrationPlan' && mockPlanFailed)
    return {
      data: select ? select(data) : data,
      status: failed ? 'error' : 'success',
      fetchStatus: queryKey[1] === 'routingModeMigrationPlan' && mockPlanPaused ? 'paused' : 'idle',
      isLoading: false,
      isError: failed,
      refetch: queryKey[1] === 'routingModeMigrationPlan' ? mockRefetchPlan : mockRefetchCnameTarget,
    } as unknown as ReturnType<typeof useQuery>
  })
})

const addRoute = async (service: string, { first = true } = {}) => {
  await screen.findByRole('heading', { level: 2, name: 'Add route' })
  if (first) {
    await selectEvent.select(screen.getByLabelText('Project'), 'zipline', { container: document.body })
    await selectEvent.select(screen.getByLabelText('Environment'), 'production', { container: document.body })
  }
  await selectEvent.select(screen.getByLabelText('Service'), service, { container: document.body })
}

it('requires a domain and at least one route before creating', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainCreateModal onClose={onClose} />)
  // The title, then its sections, as in the edit modal.
  expect(screen.getByRole('heading', { level: 2, name: 'Add custom domain' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 3, name: 'Domain configuration' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 3, name: 'Routes' })).toBeInTheDocument()
  expect(screen.getByText('No route added')).toBeInTheDocument()
  expect(screen.getAllByText('Add a route to get the target')).toHaveLength(2)
  await userEvent.type(screen.getByLabelText('Domain'), 'learn.acme.com')
  expect(screen.getByText('learn.acme.com CNAME')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled()
})

it('requires a domain even when a route is added', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainCreateModal onClose={onClose} />)
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await addRoute('anycable')
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await screen.findByText('Service: zipline/production/anycable')
  expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled()
  await userEvent.type(screen.getByLabelText('Domain'), 'learn.acme.com')
  expect(screen.getByRole('button', { name: 'Create' })).toBeEnabled()
})

it('refuses a domain name the API would reject', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainCreateModal onClose={onClose} />)
  await userEvent.type(screen.getByLabelText('Domain'), 'rmnbrd-test-01')
  expect(screen.queryByText('Enter a full domain name, such as app.example.com.')).not.toBeInTheDocument()
  await userEvent.tab()
  expect(await screen.findByText('Enter a full domain name, such as app.example.com.')).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await addRoute('anycable')
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await screen.findByText('Service: zipline/production/anycable')
  // An invalid domain is not sent to the route pre-check, and cannot be created.
  expect(mockValidate).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled()

  await userEvent.clear(screen.getByLabelText('Domain'))
  await userEvent.type(screen.getByLabelText('Domain'), 'test-01.example.com')
  await waitFor(() => expect(screen.getByRole('button', { name: 'Create' })).toBeEnabled())
})

it('adds a route, shows the environment CNAME target and creates the domain on its services', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainCreateModal onClose={onClose} />)
  await userEvent.type(screen.getByLabelText('Domain'), 'learn.acme.com')
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await addRoute('anycable')
  expect(screen.getByText('Requests to / go to port 3000 of anycable.')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))

  expect(await screen.findByText('Service: zipline/production/anycable')).toBeInTheDocument()
  expect(screen.getByText('Port: 3000')).toBeInTheDocument()
  expect(screen.getAllByText('z8f3a91c2-gtw.qovery.dev')).toHaveLength(2)
  expect(mockValidate).toHaveBeenCalledWith({
    environmentId: 'env-1',
    payload: expect.objectContaining({
      domain: 'learn.acme.com',
      services: [{ id: 'anycable', type: 'APPLICATION' }],
    }),
  })

  // Later routes stay in the same environment.
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await screen.findByRole('heading', { name: 'Add route' })
  expect(screen.getByLabelText('Project')).toBeDisabled()
  await addRoute('web', { first: false })
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await screen.findByText('Service: zipline/production/web')

  await userEvent.click(screen.getByRole('button', { name: 'Create' }))
  await waitFor(() =>
    expect(mockCreate).toHaveBeenCalledWith({
      environmentId: 'env-1',
      payload: {
        domain: 'learn.acme.com',
        use_cdn: false,
        generate_certificate: true,
        services: [
          { id: 'anycable', type: 'APPLICATION' },
          { id: 'web', type: 'CONTAINER' },
        ],
      },
    })
  )
  expect(onClose).toHaveBeenCalled()
})

it('explains a CNAME target that could not be loaded and retries it', async () => {
  mockCnameTargetFailed = true
  const { userEvent } = renderWithProviders(<OrganizationDomainCreateModal onClose={onClose} />)
  await userEvent.type(screen.getByLabelText('Domain'), 'learn.acme.com')
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await addRoute('anycable')
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  expect(await screen.findAllByText('The CNAME target could not be loaded.')).toHaveLength(2)
  expect(screen.queryByText("Available after the environment's first deployment")).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(mockRefetchCnameTarget).toHaveBeenCalledTimes(1)
})

it('blocks a route that conflicts with an existing domain', async () => {
  mockValidate.mockResolvedValue([{ service_id: 'anycable', message: '/ already goes to anycable on this domain.' }])
  const { userEvent } = renderWithProviders(<OrganizationDomainCreateModal onClose={onClose} />)
  await userEvent.type(screen.getByLabelText('Domain'), 'learn.acme.com')
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await addRoute('anycable')
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  expect(await screen.findByText('/ already goes to anycable on this domain.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Add route' })).toBeDisabled()
})

it('freezes the route form while the route is checked, then adds it once', async () => {
  let resolveValidation: (errors: unknown[]) => void = () => undefined
  mockValidate.mockReturnValue(new Promise((resolve) => (resolveValidation = resolve)))
  const { userEvent } = renderWithProviders(<OrganizationDomainCreateModal onClose={onClose} />)
  await userEvent.type(screen.getByLabelText('Domain'), 'learn.acme.com')
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await addRoute('anycable')
  const submit = screen.getByRole('button', { name: 'Add route' })
  await userEvent.click(submit)
  expect(submit).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  expect(screen.getByLabelText('Service')).toBeDisabled()
  submit.focus()
  await userEvent.keyboard('{Enter}')
  expect(mockValidate).toHaveBeenCalledTimes(1)

  await act(async () => resolveValidation([]))
  expect(await screen.findByRole('heading', { name: 'Add custom domain' })).toBeInTheDocument()
  expect(screen.getAllByText('Service: zipline/production/anycable')).toHaveLength(1)
})

it('cannot create the domain again while it is being created', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainCreateModal onClose={onClose} />)
  await userEvent.type(screen.getByLabelText('Domain'), 'learn.acme.com')
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await addRoute('anycable')
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  expect(await screen.findByRole('button', { name: 'Create' })).toBeEnabled()
  act(() => setMockIsCreating(true))
  expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled()
  expect(screen.getByText('Service: zipline/production/anycable')).toBeInTheDocument()
})

it('refuses services without a public port', async () => {
  mockLinks = []
  const { userEvent } = renderWithProviders(<OrganizationDomainCreateModal onClose={onClose} />)
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await addRoute('anycable')
  expect(screen.getByText('Configure a public port on this service before adding a domain.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Add route' })).toBeDisabled()
})

it('offers to retry the ports of a service that could not be loaded', async () => {
  mockLinksFailed = true
  const { userEvent } = renderWithProviders(<OrganizationDomainCreateModal onClose={onClose} />)
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await addRoute('anycable')
  expect(screen.getByRole('alert')).toHaveTextContent('The ports of this service could not be loaded.')
  expect(screen.queryByText('Configure a public port on this service before adding a domain.')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Add route' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(mockRefetchLinks).toHaveBeenCalled()
})

const addFirstRouteOnUnsharedEnvironment = async () => {
  mockCanShare = false
  const rendered = renderWithProviders(<OrganizationDomainCreateModal onClose={onClose} />)
  await rendered.userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await addRoute('anycable')
  await rendered.userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await screen.findByText('Service: zipline/production/anycable')
  return rendered
}

it('removes routes and explains why one service only when the environment cannot share domains', async () => {
  const { userEvent } = await addFirstRouteOnUnsharedEnvironment()
  expect(screen.queryByRole('button', { name: 'Add route' })).not.toBeInTheDocument()
  expect(screen.getByText('Only one service can use this domain')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Remove route / of anycable' }))
  expect(screen.getByText('No route added')).toBeInTheDocument()
  expect(screen.queryByText('Only one service can use this domain')).not.toBeInTheDocument()
})

it('migrates the environment from the domain and keeps the routes added so far', async () => {
  const { userEvent } = await addFirstRouteOnUnsharedEnvironment()
  await userEvent.type(screen.getByLabelText('Domain'), 'learn.acme.com')
  await userEvent.click(screen.getByRole('button', { name: 'Migrate environment' }))

  expect(screen.getByRole('heading', { level: 2, name: 'Migrate environment routing' })).toBeInTheDocument()
  expect(screen.getByText('anycable-production.zipline.dev')).toBeInTheDocument()
  expect(screen.getByText("Includes pending changes of 1 service. Can't be undone.")).toBeInTheDocument()

  // The migration commits on the API, which then lists the environment as shareable.
  mockMigrate.mockImplementation(async () => {
    mockCanShare = true
    return { ...mockPlan, dry_run: false }
  })
  await userEvent.click(screen.getByRole('button', { name: 'Migrate and redeploy' }))

  expect(mockMigrate).toHaveBeenCalledWith({ environmentId: 'env-1' })
  expect(await screen.findByRole('heading', { level: 2, name: 'Add custom domain' })).toBeInTheDocument()
  expect(screen.getByText('Service: zipline/production/anycable')).toBeInTheDocument()
  expect(screen.getByLabelText('Domain')).toHaveValue('learn.acme.com')
  expect(screen.getByRole('button', { name: 'Add route' })).toBeEnabled()
})

it('closes the modal and opens the support chat when the migration beta is not enabled', async () => {
  mockPlan = { ...mockPlan, blockers: ['BETA_FEATURE_NOT_ENABLED'] }
  const { userEvent } = await addFirstRouteOnUnsharedEnvironment()
  expect(screen.queryByRole('button', { name: 'Migrate environment' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Contact us' }))
  expect(onClose).toHaveBeenCalled()
  expect(mockShowChat).toHaveBeenCalled()
})

it('lists the blockers, including unknown ones, and does not migrate', async () => {
  mockPlan = { ...mockPlan, blockers: ['DEPLOYMENT_IN_PROGRESS', 'SOMETHING_NEW'] }
  const { userEvent } = await addFirstRouteOnUnsharedEnvironment()
  await userEvent.click(screen.getByRole('button', { name: 'Migrate environment' }))
  expect(screen.getByText('A deployment is queued or running. Wait for it to finish.')).toBeInTheDocument()
  expect(screen.getByText('The migration is blocked (SOMETHING_NEW).')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Migrate and redeploy' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.getByRole('heading', { level: 2, name: 'Add custom domain' })).toBeInTheDocument()
})

it('shows why the migration was refused and stays on the migration', async () => {
  mockMigrate.mockRejectedValue({
    message: 'Conflict',
    response: {
      status: 409,
      data: { status: 409, title: 'Conflict', detail: 'The environment cannot be migrated: ENVIRONMENT_STOPPED' },
    },
  })
  const { userEvent } = await addFirstRouteOnUnsharedEnvironment()
  await userEvent.click(screen.getByRole('button', { name: 'Migrate environment' }))
  await userEvent.click(screen.getByRole('button', { name: 'Migrate and redeploy' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('The environment cannot be migrated: ENVIRONMENT_STOPPED')
  expect(screen.getByRole('heading', { level: 2, name: 'Migrate environment routing' })).toBeInTheDocument()
  expect(mockSetModalDismissible).toHaveBeenLastCalledWith(true)
})

it('shows the API message when the creation fails without conflicts', async () => {
  mockCreate.mockRejectedValue(
    new AxiosError('Bad Request', '400', undefined, undefined, {
      status: 400,
      statusText: 'Bad Request',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: { detail: 'The environment is being deleted.' },
    })
  )
  const { userEvent } = renderWithProviders(<OrganizationDomainCreateModal onClose={onClose} />)
  await userEvent.type(screen.getByLabelText('Domain'), 'learn.acme.com')
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await addRoute('anycable')
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Create' }))
  expect(await screen.findByText('The environment is being deleted.')).toBeInTheDocument()
  // Locked during the request only.
  expect(mockSetModalDismissible.mock.calls).toEqual([[false], [true]])
  expect(mockSetModalDismissible.mock.invocationCallOrder[0]).toBeLessThan(mockCreate.mock.invocationCallOrder[0])
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled()
})

it('shows the error message when the creation fails without a response', async () => {
  // The console's HTTP interceptor rejects with `{ message }` objects, for example on a network error.
  mockCreate.mockRejectedValue({ message: 'Network Error' })
  const { userEvent } = renderWithProviders(<OrganizationDomainCreateModal onClose={onClose} />)
  await userEvent.type(screen.getByLabelText('Domain'), 'learn.acme.com')
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await addRoute('anycable')
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Create' }))
  expect(await screen.findByText('Network Error')).toBeInTheDocument()
  expect(onClose).not.toHaveBeenCalled()

  // Changing the domain starts a new attempt: the error of the previous one goes away.
  await userEvent.type(screen.getByLabelText('Domain'), 'x')
  expect(screen.queryByText('Network Error')).not.toBeInTheDocument()
})

it('shows creation conflicts on the route they concern and keeps the modal open', async () => {
  // The console's HTTP interceptor rejects with `{ message, response }`, not an AxiosError.
  mockCreate.mockRejectedValue({
    message: 'Conflict',
    response: {
      status: 400,
      data: { errors: [{ service_id: 'anycable', message: 'learn.acme.com is used in another environment.' }] },
    },
  })
  const { userEvent } = renderWithProviders(<OrganizationDomainCreateModal onClose={onClose} />)
  await userEvent.type(screen.getByLabelText('Domain'), 'learn.acme.com')
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await addRoute('anycable')
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Create' }))
  expect(await screen.findByText('learn.acme.com is used in another environment.')).toBeInTheDocument()
  expect(onClose).not.toHaveBeenCalled()
})

it('keeps scroll events of a select menu from reaching the modal scroll lock', async () => {
  const { userEvent } = renderWithProviders(<OrganizationDomainCreateModal onClose={onClose} />)
  await userEvent.click(screen.getByRole('button', { name: 'Add route' }))
  await screen.findByRole('heading', { level: 2, name: 'Add route' })
  const documentWheel = jest.fn()
  document.addEventListener('wheel', documentWheel)
  selectEvent.openMenu(screen.getByLabelText('Project'))
  const option = screen.getByText('zipline')
  // The menu renders outside the modal.
  expect(screen.getByRole('heading', { level: 2, name: 'Add route' }).parentElement).not.toContainElement(option)
  option.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 40 }))
  expect(documentWheel).not.toHaveBeenCalled()
  // Scroll events inside the modal still bubble.
  screen.getByLabelText('Project').dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 40 }))
  expect(documentWheel).toHaveBeenCalled()
  document.removeEventListener('wheel', documentWheel)
})

it('reads a fresh plan when the migration opens', async () => {
  const { userEvent } = await addFirstRouteOnUnsharedEnvironment()
  await userEvent.click(screen.getByRole('button', { name: 'Migrate environment' }))
  expect(jest.mocked(useQuery)).toHaveBeenCalledWith(
    expect.objectContaining({
      queryKey: expect.arrayContaining(['routingModeMigrationPlan']),
      refetchOnMount: 'always',
    })
  )
})

it('does not migrate on a plan that failed to refresh', async () => {
  const { userEvent } = await addFirstRouteOnUnsharedEnvironment()
  mockPlanFailed = true
  await userEvent.click(screen.getByRole('button', { name: 'Migrate environment' }))
  expect(screen.getByRole('button', { name: 'Migrate and redeploy' })).toBeDisabled()
  // The previous plan stays visible under the error.
  expect(screen.getByText('anycable-production.zipline.dev')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(mockRefetchPlan).toHaveBeenCalled()
  expect(mockRefetchCnameTarget).not.toHaveBeenCalled()
})

it('does not migrate while the fresh plan waits for the network', async () => {
  const { userEvent } = await addFirstRouteOnUnsharedEnvironment()
  mockPlanPaused = true
  await userEvent.click(screen.getByRole('button', { name: 'Migrate environment' }))
  expect(screen.getByRole('button', { name: 'Migrate and redeploy' })).toBeDisabled()
})
