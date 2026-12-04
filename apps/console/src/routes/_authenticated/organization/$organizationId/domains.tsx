import { Navigate, createFileRoute } from '@tanstack/react-router'
import { useFeatureFlagEnabled, usePostHog } from 'posthog-js/react'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import { DOMAIN_DNS_STATUSES, OrganizationDomains } from '@qovery/domains/service-settings/feature'
import { Button, EmptyState, LoaderSpinner } from '@qovery/shared/ui'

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
  // A failed flag request says nothing about the flag: offer to load them again instead of redirecting.
  const [flags, setFlags] = useState<'loading' | 'loaded' | 'failed'>(() =>
    posthog.featureFlags?.hasLoadedFlags ? 'loaded' : 'loading'
  )
  useEffect(
    () =>
      posthog.onFeatureFlags((_flags, _variants, context) => setFlags(context?.errorsLoading ? 'failed' : 'loaded')),
    [posthog]
  )
  if (enabled) return <OrganizationDomains />
  if (flags === 'failed')
    return (
      <div className="container mx-auto mt-6 pb-28">
        <EmptyState
          icon="circle-exclamation"
          title="Unable to load Domains"
          description="Check your connection and try again."
        >
          <Button
            variant="outline"
            color="neutral"
            size="md"
            onClick={() => {
              setFlags('loading')
              posthog.reloadFeatureFlags()
            }}
          >
            Retry
          </Button>
        </EmptyState>
      </div>
    )
  if (enabled === undefined && flags === 'loading')
    return (
      <div className="container mx-auto mt-6 flex justify-center py-12">
        <LoaderSpinner />
      </div>
    )
  return <Navigate to="/organization/$organizationId/overview" params={params} replace />
}
