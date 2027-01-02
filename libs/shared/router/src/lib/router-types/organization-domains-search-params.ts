import { z } from 'zod'

export const DOMAIN_DNS_STATUSES = ['failing', 'unknown', 'valid'] as const

export const organizationDomainsSearchParamsSchema = z.object({
  page: z.number().int().min(1).optional().catch(undefined),
  // Only the sizes offered by the pagination select.
  pageSize: z
    .union([z.literal(10), z.literal(30), z.literal(50), z.literal(100)])
    .optional()
    .catch(undefined),
  search: z.string().optional().catch(undefined),
  projectId: z.string().optional().catch(undefined),
  // Matches the environments with this name in every project, or only in `projectId` when it is set.
  environmentName: z.string().optional().catch(undefined),
  // Applies to the DNS statuses of the current page.
  status: z.enum(DOMAIN_DNS_STATUSES).optional().catch(undefined),
})

export type OrganizationDomainsSearchParams = z.infer<typeof organizationDomainsSearchParamsSchema>
