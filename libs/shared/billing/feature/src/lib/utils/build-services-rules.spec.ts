import type { BuildServiceUsage } from 'qovery-pricing-typescript-axios'
import type { BuildUsagePage } from '@qovery/shared/billing/data-access'
import { buildServicesPage, buildServicesQuery, defaultBuildSort } from './usage-rules'

const service = (i: number): BuildServiceUsage => ({
  service_id: `s${i}`,
  organization_id: 'org',
  name: `svc-${String(i).padStart(2, '0')}`,
  type: 'APPLICATION',
  builds: 1,
  failed_builds: 0,
  deployments: 1,
  build_minutes: i,
  counted_build_minutes: i,
  deploy_minutes: 1,
  avg_build_seconds: 60,
  p95_build_seconds: 90,
  sizes: ['standard'],
  cost: i,
  share: 0,
  trend: [],
  failed_counted_minutes: 0,
})

const none = { q: '', type: '', size: '', built: 'all' as const }

describe('build usage services pages', () => {
  it('should ask for a page with the server sort until one is picked', () => {
    expect(buildServicesQuery(none, undefined, 1, 10)).toEqual({ page: 1, per_page: 10 })
    expect(
      buildServicesQuery(
        { q: ' api ', type: 'JOB', size: 'large', built: 'built' },
        { key: 'name', desc: false },
        3,
        30
      )
    ).toEqual({
      page: 3,
      per_page: 30,
      sort: 'name',
      order: 'asc',
      q: 'api',
      type: 'JOB',
      size: 'large',
      built: 'built',
    })
  })

  it('should show cost first for billing roles and minutes for members', () => {
    expect(defaultBuildSort(true)).toEqual({ key: 'cost', desc: true })
    expect(defaultBuildSort(false)).toEqual({ key: 'counted_build_minutes', desc: true })
  })

  it('should use the page the server answered, else cut the full list here', () => {
    const all = Array.from({ length: 25 }, (_, i) => service(i))
    const sort = { key: 'cost' as const, desc: true }
    const paged = { services: all.slice(0, 10), services_total: 25 } as BuildUsagePage
    expect(buildServicesPage(paged, none, sort, 1, 10)).toEqual({ rows: all.slice(0, 10), total: 25 })

    const old = { services: all } as BuildUsagePage
    const last = buildServicesPage(old, none, sort, 3, 10)
    expect(last.total).toBe(25)
    expect(last.rows.map((s) => s.service_id)).toEqual(['s4', 's3', 's2', 's1', 's0'])
    expect(buildServicesPage(old, { ...none, q: 'svc-2' }, sort, 1, 10).total).toBe(5)
  })
})
