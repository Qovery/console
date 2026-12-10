import { Navigate, createFileRoute } from '@tanstack/react-router'
import { useFeatureFlagEnabled } from 'posthog-js/react'
import { OrganizationDomains } from '@qovery/domains/service-settings/feature'
import { organizationDomainsSearchParamsSchema } from '@qovery/shared/router'

export const Route = createFileRoute('/_authenticated/organization/$organizationId/domains')({
  component: RouteComponent,
  validateSearch: organizationDomainsSearchParamsSchema,
})

function RouteComponent() {
  const params = Route.useParams()
  const enabled = Boolean(useFeatureFlagEnabled('organization-domains'))
  if (!enabled) return <Navigate to="/organization/$organizationId/overview" params={params} replace />
  return <OrganizationDomains />
}
