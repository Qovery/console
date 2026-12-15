import { type OrganizationCustomDomainResponse } from 'qovery-typescript-axios'
import { type PropsWithChildren, type Ref } from 'react'
import { TablePrimitives } from '@qovery/shared/ui'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { queries } from '@qovery/state/util-queries'
import { OrganizationDomainRow } from './organization-domain-row'

const mockDelete = jest.fn().mockResolvedValue(undefined)
const mockConfirm = jest.fn()
jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-1' }),
}))
// The project's environments: the row must pick its own one out of them.
const mockEnvironments = [
  { id: 'other-env', mode: 'DEVELOPMENT' },
  { id: 'env', mode: 'PRODUCTION' },
]
const mockEnvironmentsQuery = jest.fn()
jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual('@tanstack/react-query'),
  useQuery: ({ queryKey, select }: { queryKey: unknown[]; select?: (data: typeof mockEnvironments) => unknown }) => {
    mockEnvironmentsQuery(queryKey)
    return { data: select ? select(mockEnvironments) : mockEnvironments }
  },
}))
jest.mock('@qovery/domains/custom-domains/feature', () => ({
  useDeleteOrganizationCustomDomain: () => ({ mutateAsync: mockDelete, isLoading: false }),
}))
jest.mock('./organization-domain-status', () => ({
  OrganizationDomainStatusCell: ({ result }: { result?: { status: string } }) => (
    <span>Status: {result?.status ?? 'loading'}</span>
  ),
}))
jest.mock('@qovery/shared/ui', () => ({
  ...jest.requireActual('@qovery/shared/ui'),
  // Forwards its ref and event handlers, which a tooltip trigger needs.
  Link: jest.requireActual('react').forwardRef(
    (
      {
        children,
        className,
        title,
        to: _to,
        params: _params,
        color: _color,
        size: _size,
        ...props
      }: PropsWithChildren<{
        className?: string
        title?: string
        to?: string
        params?: unknown
        color?: string
        size?: string
      }>,
      ref: Ref<HTMLAnchorElement>
    ) => (
      <a ref={ref} href="/organization" className={className} title={title} {...props}>
        {children}
      </a>
    )
  ),
  useModalConfirmation: () => ({ openModalConfirmation: mockConfirm }),
}))
const domain: OrganizationCustomDomainResponse = {
  domain: 'app.example.com',
  environment_id: 'env',
  project: { id: 'project', name: 'Project' },
  environment: { id: 'env', name: 'production', routing_mode: 'PER_HOSTNAME_LISTENER_SET' },
  generate_certificate: true,
  use_cdn: false,
  routes: [
    {
      id: 'route-1',
      custom_domain_id: 'domain-1',
      service: { id: 'app-1', name: 'web', type: 'APPLICATION' },
      port: null,
      path: '/',
      path_rewrite: null,
    },
  ],
}
const { Table } = TablePrimitives
function renderRow(value = domain) {
  return renderWithProviders(
    <Table.Root>
      <Table.Body>
        <OrganizationDomainRow domain={value} />
      </Table.Body>
    </Table.Root>
  )
}
beforeEach(() => jest.clearAllMocks())

it('renders a route without a public port', async () => {
  const { baseElement, userEvent } = renderRow()
  expect(baseElement).toMatchSnapshot()
  expect(screen.getByText('web')).toBeInTheDocument()
  await userEvent.hover(screen.getByRole('link', { name: 'web: /' }))
  expect(await screen.findByRole('tooltip')).toHaveTextContent('Port: No public port')
})

it('requires confirmation and deletes the domain from its environment', async () => {
  const route = domain.routes[0]
  const { userEvent } = renderRow({ ...domain, routes: [route, { ...route, id: 'route-2', path: '/api' }] })
  await userEvent.click(screen.getByRole('button', { name: 'Delete app.example.com' }))
  expect(mockDelete).not.toHaveBeenCalled()
  // The confirmation says which domain is deleted and how to confirm.
  const { container } = renderWithProviders(<p>{mockConfirm.mock.calls[0][0].description}</p>)
  expect(container).toHaveTextContent(
    'Delete app.example.com from 1 service configuration? Type "delete" to confirm. Redeploy affected services to apply the change.'
  )
  await mockConfirm.mock.calls[0][0].action()
  expect(mockDelete).toHaveBeenCalledTimes(1)
  expect(mockDelete).toHaveBeenCalledWith({ environmentId: 'env', domainName: 'app.example.com' })
})

it('disables the actions of a domain without a service that can be edited', () => {
  renderRow({ ...domain, routes: [{ ...domain.routes[0], service: { id: 'job-1', name: 'cron', type: 'JOB' } }] })
  expect(screen.getByRole('button', { name: 'Edit app.example.com' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Delete app.example.com' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Check DNS of app.example.com' })).toBeDisabled()
})

it('renders the DNS status cell', () => {
  renderWithProviders(
    <Table.Root>
      <Table.Body>
        <OrganizationDomainRow domain={domain} dnsStatus={{ status: 'failing', details: [] }} />
      </Table.Body>
    </Table.Root>
  )
  expect(screen.getByText('Status: failing')).toBeInTheDocument()
})

it('checks the DNS of the domain on its own, and shows it loading meanwhile', async () => {
  const onCheckDns = jest.fn()
  const { rerender, userEvent } = renderWithProviders(
    <Table.Root>
      <Table.Body>
        <OrganizationDomainRow domain={domain} dnsStatus={{ status: 'failing', details: [] }} onCheckDns={onCheckDns} />
      </Table.Body>
    </Table.Root>
  )
  await userEvent.click(screen.getByRole('button', { name: 'Check DNS of app.example.com' }))
  expect(onCheckDns).toHaveBeenCalledTimes(1)

  rerender(
    <Table.Root>
      <Table.Body>
        <OrganizationDomainRow
          domain={domain}
          dnsStatus={{ status: 'failing', details: [] }}
          dnsChecking
          onCheckDns={onCheckDns}
        />
      </Table.Body>
    </Table.Root>
  )
  expect(screen.getByText('Status: loading')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Check DNS of app.example.com' })).toBeDisabled()
})

it('renders a controlled row checkbox and reports changes', async () => {
  const onSelectionChange = jest.fn()
  const { userEvent } = renderWithProviders(
    <Table.Root>
      <Table.Body>
        <OrganizationDomainRow domain={domain} selected onSelectionChange={onSelectionChange} />
      </Table.Body>
    </Table.Root>
  )
  const checkbox = screen.getByRole('checkbox', { name: 'Select app.example.com in production' })
  expect(checkbox).toBeChecked()
  await userEvent.click(checkbox)
  expect(onSelectionChange).toHaveBeenCalledWith(false)
})

it('uses a single circular external-link action and renders the actual environment mode', () => {
  renderRow()
  const external = screen.getByRole('link', { name: 'Open app.example.com' })
  expect(external).toHaveAttribute('href', 'https://app.example.com')
  expect(external.querySelectorAll('i')).toHaveLength(1)
  expect(external).toHaveClass('rounded-full')
  expect(mockEnvironmentsQuery).toHaveBeenCalledWith(queries.environments.list({ projectId: 'project' }).queryKey)
  expect(screen.getByLabelText('production environment')).toHaveTextContent('P')
})
it('renders compact neutral route chips and preserves full long names', () => {
  const longDomain = {
    ...domain,
    domain: 'a-very-long-domain-name.example.com',
    project: { ...domain.project, name: 'A very long project name' },
  }
  renderRow(longDomain)
  expect(screen.getByTitle(longDomain.domain)).toHaveTextContent(longDomain.domain)
  expect(screen.getByTitle(longDomain.project.name)).toHaveClass('font-normal')
  const route = screen.getByRole('link', { name: 'web: /' })
  expect(route).toHaveClass('gap-0', 'text-xs')
  expect(route.querySelector('svg')).toBeInTheDocument()
  expect(route.querySelector('img')).not.toBeInTheDocument()
})
