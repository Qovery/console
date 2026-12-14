import { createFileRoute } from '@tanstack/react-router'
import { OrganizationDomains } from '@qovery/domains/service-settings/feature'
import { organizationDomainsSearchParamsSchema } from '@qovery/shared/router'

export const Route = createFileRoute('/_authenticated/organization/$organizationId/domains')({
  component: OrganizationDomains,
  validateSearch: organizationDomainsSearchParamsSchema,
})
