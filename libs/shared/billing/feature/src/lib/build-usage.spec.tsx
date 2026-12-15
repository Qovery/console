import type { BuildServiceUsage, BuildUsageData } from 'qovery-pricing-typescript-axios'
import { BillingError } from '@qovery/shared/billing/data-access'
import { renderWithProviders, screen, waitFor, within } from '@qovery/shared/util-tests'
import { BuildUsage } from './build-usage'

it('paginates all services, including deploy-only services under the default build ranking', async () => {
  const services: BuildServiceUsage[] = Array.from({ length: 11 }, (_, i) => ({
    service_id: `service-${i}`,
    organization_id: 'org',
    name: i === 10 ? 'deploy-only' : `built-${i}`,
    type: 'APPLICATION',
    builds: i === 10 ? 0 : 1,
    failed_builds: 0,
    deployments: 1,
    build_minutes: i === 10 ? 0 : 5,
    counted_build_minutes: i === 10 ? 0 : 5,
    deploy_minutes: 3,
    avg_build_seconds: 0,
    p95_build_seconds: 0,
    sizes: [],
    share: 0,
    trend: [],
    failed_counted_minutes: 0,
  }))
  const data: BuildUsageData = {
    currency: 'USD',
    builder_sizes: [],
    source: { facts_since: null, complete: true, note: '' },
    from: '2026-11-01',
    to: '2026-11-30',
    granularity: 'day',
    by_size: [],
    periods: [],
    services,
    hints: [],
    notes: [],
    totals: {
      builds: 10,
      failed_builds: 0,
      deployments: 11,
      build_minutes: 50,
      counted_build_minutes: 50,
      deploy_minutes: 33,
      services: 11,
      services_built: 10,
      services_not_built: 1,
      unknown_builder_builds: 0,
      no_builder_builds: 0,
      failed_counted_minutes: 0,
      unattributed_deployments: 0,
    },
  }
  const { userEvent } = renderWithProviders(
    <BuildUsage organizationId="org" load={jest.fn().mockResolvedValue(data)} view="services" />
  )
  expect(await screen.findByText('1–10 of 11 services')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Next page' }))
  expect(screen.getByText('deploy-only')).toBeInTheDocument()
  expect(screen.getByText('11–11 of 11 services')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
  const search = screen.getByRole('textbox', { name: 'Search services' })
  await userEvent.type(search, 'built-0')
  expect(screen.getByText('built-0')).toBeInTheDocument()
  expect(screen.queryByText('deploy-only')).not.toBeInTheDocument()
  await userEvent.clear(search)
  await userEvent.type(search, 'deploy-only')
  expect(screen.getByText('deploy-only')).toBeInTheDocument()
  await userEvent.type(search, '-missing')
  expect(screen.getByText('No services match your search.')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Clear search' }))
  expect(screen.getByText('1–10 of 11 services')).toBeInTheDocument()
})

it('hides the breakdown when organization membership is required', async () => {
  const load = jest.fn().mockRejectedValue(new BillingError(403, 'NOT_AN_ORGANIZATION_MEMBER', 'Access denied'))
  renderWithProviders(<BuildUsage organizationId="org" load={load} view="summary" hideOnOrganizationAccessDenied />)

  await waitFor(() => expect(screen.queryByRole('region', { name: 'Build and deploy usage' })).not.toBeInTheDocument())
})

// One service with an amount; `prices` set means a billing role (amounts shown), unset a member.
const usageWithAmount = (withPrices: boolean): BuildUsageData => ({
  currency: 'USD',
  ...(withPrices ? { prices: { build_per_minute: 2, deploy_per_minute: 2 } } : {}),
  builder_sizes: [],
  source: { facts_since: null, complete: true, note: '' },
  from: '2026-11-01',
  to: '2026-11-30',
  granularity: 'day',
  by_size: [],
  periods: [],
  services: [
    {
      service_id: 'web',
      organization_id: 'org',
      name: 'Frontend-New',
      type: 'APPLICATION',
      builds: 4,
      failed_builds: 0,
      deployments: 4,
      build_minutes: 1180,
      counted_build_minutes: 1180,
      deploy_minutes: 207,
      avg_build_seconds: 140,
      p95_build_seconds: 210,
      sizes: [],
      cost: 2775,
      share: 1,
      trend: [],
      failed_counted_minutes: 0,
    },
  ],
  hints: [],
  notes: [],
  totals: {
    builds: 4,
    failed_builds: 0,
    deployments: 4,
    build_minutes: 1180,
    counted_build_minutes: 1180,
    deploy_minutes: 207,
    build_cost: 2360,
    deploy_cost: 415,
    services: 1,
    services_built: 1,
    services_not_built: 0,
    unknown_builder_builds: 0,
    no_builder_builds: 0,
    failed_counted_minutes: 0,
    unattributed_deployments: 0,
  },
})

it('services view: says the amounts are not the bill, and names them value without plan', async () => {
  renderWithProviders(
    <BuildUsage organizationId="org" load={jest.fn().mockResolvedValue(usageWithAmount(true))} view="services" />
  )
  expect(await screen.findByText('This is not your bill')).toBeInTheDocument()
  expect(screen.getByText('Value without plan')).toBeInTheDocument()
  expect(screen.queryByText('Cost')).not.toBeInTheDocument()
  expect(screen.getByText('$27.75')).toBeInTheDocument()
})

it('summary view: says the amounts are not the bill, and names them value without plan', async () => {
  renderWithProviders(
    <BuildUsage organizationId="org" load={jest.fn().mockResolvedValue(usageWithAmount(true))} view="summary" />
  )
  expect(await screen.findByText('This is not your bill')).toBeInTheDocument()
  expect(screen.getByText('$23.60 value without plan')).toBeInTheDocument()
  expect(screen.getByText('$4.15 value without plan')).toBeInTheDocument()
  expect(screen.queryByText('Cost')).not.toBeInTheDocument()
})

it.each(['services', 'summary'] as const)(
  '%s view: members see the usage, but no amount and no bill notice',
  async (view) => {
    renderWithProviders(
      <BuildUsage organizationId="org" load={jest.fn().mockResolvedValue(usageWithAmount(false))} view={view} />
    )
    expect(await screen.findByText(view === 'services' ? 'Frontend-New' : '1,180 minutes')).toBeInTheDocument()
    expect(screen.queryByText('This is not your bill')).not.toBeInTheDocument()
    expect(screen.queryByText(/value without plan/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/\$/)).not.toBeInTheDocument()
  }
)

it('names the amounts value without plan in the builder breakdown and in a service drill', async () => {
  const usage = usageWithAmount(true)
  const data: BuildUsageData = {
    ...usage,
    by_size: [
      {
        size: 'standard',
        name: 'Standard',
        multiplier: 1,
        builds: 4,
        build_minutes: 1180,
        counted_build_minutes: 1180,
        cost: 2360,
        share: 1,
      },
    ],
  }
  const load = jest.fn((range: { service?: string }) => Promise.resolve(range.service ? { ...data, builds: [] } : data))
  const { userEvent } = renderWithProviders(<BuildUsage organizationId="org" load={load} view="all" />)
  const valueHeaders = () => screen.queryAllByRole('columnheader', { name: 'Value without plan' }).length
  // The services table shows from the start; opening the builder breakdown adds its own column.
  expect(await screen.findByRole('columnheader', { name: 'Value without plan' })).toBeInTheDocument()
  expect(valueHeaders()).toBe(1)
  await userEvent.click(screen.getByRole('button', { name: 'Builder breakdown and optimization' }))
  await waitFor(() => expect(valueHeaders()).toBe(2))

  await userEvent.click(screen.getByRole('button', { name: 'Frontend-New' }))
  expect(await screen.findByText(/\$27\.75 value without plan/)).toBeInTheDocument()
  expect(await screen.findByText('No build in this period.')).toBeInTheDocument()
  expect(
    within(screen.getByRole('dialog')).getByRole('columnheader', { name: 'Value without plan' })
  ).toBeInTheDocument()
})
