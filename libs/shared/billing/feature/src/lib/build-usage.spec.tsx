import type { BuildServiceUsage } from 'qovery-pricing-typescript-axios'
import type { BuildUsagePage, BuildUsageRange, PricingClient } from '@qovery/shared/billing/data-access'
import { renderWithProviders, screen, waitFor, within } from '@qovery/shared/util-tests'
import { BuildUsage } from './build-usage'

const service = (i: number): BuildServiceUsage => ({
  service_id: `svc-${i}`,
  organization_id: 'org-1',
  name: `service-${String(i).padStart(2, '0')}`,
  type: 'APPLICATION',
  builds: 2,
  failed_builds: 0,
  deployments: 2,
  build_minutes: 10,
  counted_build_minutes: 10,
  deploy_minutes: 1,
  avg_build_seconds: 300,
  p95_build_seconds: 320,
  sizes: ['standard'],
  cost: 1000 - i,
  share: 0.04,
  trend: [1, 2],
  failed_counted_minutes: 0,
})

const all = Array.from({ length: 25 }, (_, i) => service(i))

const base = (services: BuildServiceUsage[]): BuildUsagePage => ({
  organization_id: 'org-1',
  access: 'billing',
  currency: 'USD',
  prices: { build_per_minute: 10, deploy_per_minute: 10 },
  builder_sizes: [],
  source: { facts_since: '2026-01-01', complete: true, note: 'From core.' },
  from: '2026-11-01',
  to: '2026-11-30',
  granularity: 'day',
  totals: {
    builds: 50,
    failed_builds: 0,
    deployments: 50,
    build_minutes: 250,
    counted_build_minutes: 250,
    deploy_minutes: 25,
    services: 25,
    services_built: 25,
    services_not_built: 0,
    unknown_builder_builds: 0,
    no_builder_builds: 0,
    failed_counted_minutes: 0,
    unattributed_deployments: 0,
  },
  by_size: [],
  periods: [],
  services,
  hints: [
    {
      kind: 'top_cost',
      service_id: 'svc-24',
      service_name: 'service-24',
      title: 'service-24 uses 4% of the build minutes',
      detail: 'Cache the base image.',
      minutes: 10,
    },
  ],
  notes: [],
})

// pricing-api's paging, as the server does it: filter on the name, cut the page.
const serve = async (_org: string, range: BuildUsageRange): Promise<BuildUsagePage> => {
  const s = range.services
  if (range.service) {
    const row = all.find((x) => x.service_id === range.service)
    return { ...base([]), builds: [], service_usage: row, services_total: 25, services_page: 1, services_per_page: 0 }
  }
  if (!s) return base(all)
  const match = all.filter((x) => !s.q || x.name.includes(s.q))
  const rows = match.slice((s.page - 1) * s.per_page, s.page * s.per_page)
  return { ...base(rows), services_total: match.length, services_page: s.page, services_per_page: s.per_page }
}
const pagedServer = jest.fn<Promise<BuildUsagePage>, [string, BuildUsageRange]>()

const client = (buildUsage: PricingClient['buildUsage']): PricingClient => ({
  mode: 'live',
  publicPlans: jest.fn(),
  billingUsage: jest.fn(),
  buildUsage,
})

const today = new Date('2026-11-30T12:00:00Z')
const lastRange = (mock: jest.Mock) => mock.mock.calls.at(-1)?.[1] as BuildUsageRange

describe('BuildUsage', () => {
  beforeEach(() => pagedServer.mockImplementation(serve))

  it('should read the first page of services sorted by the server and show the count', async () => {
    renderWithProviders(<BuildUsage organizationId="org-1" client={client(pagedServer)} today={today} />)

    expect(await screen.findByText('service-00')).toBeInTheDocument()
    expect(screen.queryByText('service-10')).not.toBeInTheDocument()
    expect(screen.getByText('1–10 of 25 services')).toBeInTheDocument()
    expect(lastRange(pagedServer).services).toEqual({ page: 1, per_page: 10 })
  })

  it('should read the next page, keeping the current rows while it loads', async () => {
    const { userEvent } = renderWithProviders(
      <BuildUsage organizationId="org-1" client={client(pagedServer)} today={today} />
    )
    await screen.findByText('service-00')
    let release: () => void = () => undefined
    pagedServer.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => (release = resolve))
      return { ...base(all.slice(10, 20)), services_total: 25, services_page: 2, services_per_page: 10 }
    })

    await userEvent.click(screen.getByTestId('button-next-page'))

    expect(lastRange(pagedServer).services).toMatchObject({ page: 2, per_page: 10 })
    expect(screen.getByText('service-00')).toBeInTheDocument()
    release()
    expect(await screen.findByText('service-10')).toBeInTheDocument()
    expect(screen.queryByText('service-00')).not.toBeInTheDocument()
    expect(screen.getByText('11–20 of 25 services')).toBeInTheDocument()
  })

  it('should search on the server and start again from the first page', async () => {
    const { userEvent } = renderWithProviders(
      <BuildUsage organizationId="org-1" client={client(pagedServer)} today={today} />
    )
    await screen.findByText('service-00')
    await userEvent.click(screen.getByTestId('button-next-page'))
    await screen.findByText('service-10')

    await userEvent.type(screen.getByLabelText('Search services'), 'service-2')

    await waitFor(() => expect(lastRange(pagedServer).services).toEqual({ page: 1, per_page: 10, q: 'service-2' }))
    expect(await screen.findByText('service-24')).toBeInTheDocument()
    expect(screen.queryByText('service-10')).not.toBeInTheDocument()
  })

  it('should sort on the server when a column is picked and show the rows in its order', async () => {
    // Names run against cost here, so a cost-ordered answer cannot pass for a name-ordered one.
    const names = ['alpha', 'bravo', 'charlie', 'delta']
    const rows = names.map((name, i) => ({ ...service(i), service_id: `s-${name}`, name, cost: 100 + i }))
    const sorted = jest.fn<Promise<BuildUsagePage>, [string, BuildUsageRange]>(async (_org, range) => {
      const s = range.services
      const byName = s?.sort === 'name'
      const out = [...rows].sort((a, b) =>
        byName ? a.name.localeCompare(b.name) * (s?.order === 'desc' ? -1 : 1) : b.cost - a.cost
      )
      return { ...base(out), services_total: out.length, services_page: 1, services_per_page: s?.per_page ?? 10 }
    })
    const rowNames = () =>
      screen
        .getAllByRole('row')
        .map((r) => names.find((n) => within(r).queryByText(n)))
        .filter(Boolean)
    const { userEvent } = renderWithProviders(
      <BuildUsage organizationId="org-1" client={client(sorted)} today={today} />
    )
    await screen.findByText('alpha')
    expect(rowNames()).toEqual(['delta', 'charlie', 'bravo', 'alpha'])

    await userEvent.click(screen.getByRole('button', { name: 'Service' }))

    await waitFor(() => expect(rowNames()).toEqual(['alpha', 'bravo', 'charlie', 'delta']))
    expect(lastRange(sorted).services).toEqual({ page: 1, per_page: 10, sort: 'name', order: 'asc' })
  })

  it('should page the full list itself against an older pricing-api', async () => {
    const old = jest.fn(async () => base(all))
    const { userEvent } = renderWithProviders(<BuildUsage organizationId="org-1" client={client(old)} today={today} />)

    expect(await screen.findByText('service-00')).toBeInTheDocument()
    expect(screen.getByText('1–10 of 25 services')).toBeInTheDocument()
    await userEvent.click(screen.getByTestId('button-next-page'))
    expect(await screen.findByText('service-10')).toBeInTheDocument()
  })

  it('should open a hint on a service from another page', async () => {
    const { userEvent } = renderWithProviders(
      <BuildUsage organizationId="org-1" client={client(pagedServer)} today={today} />
    )
    await screen.findByText('service-00')

    await userEvent.click(screen.getByRole('button', { name: 'service-24 uses 4% of the build minutes' }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('service-24')).toBeInTheDocument()
    await waitFor(() =>
      expect(lastRange(pagedServer)).toMatchObject({ service: 'svc-24', services: { page: 1, per_page: 0 } })
    )
    expect(await within(dialog).findByText('No build in this period.')).toBeInTheDocument()
  })

  it('should show a loading state, then an error the server sent', async () => {
    const failing = jest.fn(async () => {
      throw new Error('pricing-api is down')
    })
    renderWithProviders(<BuildUsage organizationId="org-1" client={client(failing)} today={today} />)

    expect(screen.getByLabelText('Loading')).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('pricing-api is down')
  })
})
