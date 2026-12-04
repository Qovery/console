import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { DOMAIN_DNS_STATUSES, OrganizationDomainsPage } from '@qovery/domains/service-settings/feature'

export const Route = createFileRoute('/_authenticated/organization/$organizationId/domains')({
  component: RouteComponent,
  validateSearch: z.object({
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
  }),
})

function RouteComponent() {
  return <OrganizationDomainsPage />
}
