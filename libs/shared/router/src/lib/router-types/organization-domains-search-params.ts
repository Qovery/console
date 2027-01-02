import { z } from 'zod'

export const DOMAIN_DNS_STATUSES = ['failing', 'unknown', 'valid'] as const

// The values of the API's `OrganizationCustomDomainSortBy` and `SortOrder`.
export const ORGANIZATION_DOMAINS_SORT_BY = ['DOMAIN', 'PROJECT', 'ENVIRONMENT'] as const
export const ORGANIZATION_DOMAINS_SORT_ORDERS = ['ASC', 'DESC'] as const

export const organizationDomainsSearchParamsSchema = z.object({
  page: z.number().int().min(1).optional().catch(undefined),
  // Only the sizes offered by the pagination select.
  pageSize: z
    .union([z.literal(10), z.literal(30), z.literal(50), z.literal(100)])
    .optional()
    .catch(undefined),
  search: z.string().optional().catch(undefined),
  projectId: z.string().optional().catch(undefined),
  environmentId: z.string().optional().catch(undefined),
  // Applies to the DNS statuses of the current page.
  status: z.enum(DOMAIN_DNS_STATUSES).optional().catch(undefined),
  // Absent means `DOMAIN` and `ASC`: the URL only carries a sort that differs from it.
  sortBy: z.enum(ORGANIZATION_DOMAINS_SORT_BY).optional().catch(undefined),
  sortOrder: z.enum(ORGANIZATION_DOMAINS_SORT_ORDERS).optional().catch(undefined),
})

export type OrganizationDomainsSearchParams = z.infer<typeof organizationDomainsSearchParamsSchema>
