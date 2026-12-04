import { Navigate, createFileRoute } from '@tanstack/react-router'
import { useFeatureFlagEnabled, usePostHog } from 'posthog-js/react'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import { DOMAIN_DNS_STATUSES, OrganizationDomains } from '@qovery/domains/service-settings/feature'
import { LoaderSpinner } from '@qovery/shared/ui'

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
  const params = Route.useParams()
  const posthog = usePostHog()
  const enabled = useFeatureFlagEnabled('organization-domains')
  // The flag is `undefined` until PostHog has loaded the flags, and stays `undefined` after for a user without it:
  // wait for the flags instead of redirecting a user who has the flag, then redirect if it is still not enabled.
  const [flagsLoaded, setFlagsLoaded] = useState(() => Boolean(posthog.featureFlags?.hasLoadedFlags))
  useEffect(() => posthog.onFeatureFlags(() => setFlagsLoaded(true)), [posthog])
  if (enabled === undefined && !flagsLoaded)
    return (
      <div className="container mx-auto mt-6 flex justify-center py-12">
        <LoaderSpinner />
      </div>
    )
  if (!enabled) return <Navigate to="/organization/$organizationId/overview" params={params} replace />
  return <OrganizationDomains />
}
