import type { BuildServiceUsage, BuildUsageData } from 'qovery-pricing-typescript-axios'
import { BillingError } from '@qovery/shared/billing/data-access'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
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
