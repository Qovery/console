import { Navigate, useParams } from '@tanstack/react-router'
import { useFeatureFlagEnabled, usePostHog } from 'posthog-js/react'
import { useEffect, useState } from 'react'
import { Button, EmptyState, LoaderSpinner } from '@qovery/shared/ui'
import { OrganizationDomains } from './organization-domains'

// The Domains page behind its `organization-domains` flag: users without it go to the organization overview.
export function OrganizationDomainsPage() {
  const { organizationId = '' } = useParams({ strict: false })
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
  return <Navigate to="/organization/$organizationId/overview" params={{ organizationId }} replace />
}
