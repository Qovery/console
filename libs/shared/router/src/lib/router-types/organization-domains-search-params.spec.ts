import { OrganizationCustomDomainSortBy, SortOrder } from 'qovery-typescript-axios'
import {
  ORGANIZATION_DOMAINS_SORT_BY,
  ORGANIZATION_DOMAINS_SORT_ORDERS,
  organizationDomainsSearchParamsSchema,
} from './organization-domains-search-params'

describe('organizationDomainsSearchParamsSchema', () => {
  it('matches the sort values of the API', () => {
    expect([...ORGANIZATION_DOMAINS_SORT_BY].sort()).toEqual(Object.values(OrganizationCustomDomainSortBy).sort())
    expect([...ORGANIZATION_DOMAINS_SORT_ORDERS].sort()).toEqual(Object.values(SortOrder).sort())
  })

  it('reads a sort from the URL', () => {
    expect(organizationDomainsSearchParamsSchema.parse({ sortBy: 'PROJECT', sortOrder: 'DESC' })).toEqual({
      sortBy: 'PROJECT',
      sortOrder: 'DESC',
    })
  })

  it('drops an unknown sort, which falls back to the default', () => {
    expect(organizationDomainsSearchParamsSchema.parse({ sortBy: 'STATUS', sortOrder: 'down', page: 2 })).toEqual({
      page: 2,
      sortBy: undefined,
      sortOrder: undefined,
    })
  })
})
