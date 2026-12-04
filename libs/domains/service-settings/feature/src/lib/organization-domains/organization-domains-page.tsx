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
  // Flags are evaluated for the PostHog organization group, which the organization layout sets after this page mounts
  // when switching organizations: only flags loaded for this organization's group decide.
  const isOrganizationGroup = () => posthog.getGroups?.()?.['organization_id'] === organizationId
  const [flagsResult, setFlagsResult] = useState<{ organizationId: string; state: 'loading' | 'loaded' | 'failed' }>(
    () => ({
      organizationId,
      state: posthog.featureFlags?.hasLoadedFlags && isOrganizationGroup() ? 'loaded' : 'loading',
    })
  )
  const flags = flagsResult.organizationId === organizationId ? flagsResult.state : 'loading'
  const setFlags = (state: 'loading' | 'loaded' | 'failed') => setFlagsResult({ organizationId, state })
  useEffect(
    () =>
      posthog.onFeatureFlags((_flags, _variants, context) => {
        if (posthog.getGroups?.()?.['organization_id'] !== organizationId) return
        setFlagsResult({ organizationId, state: context?.errorsLoading ? 'failed' : 'loaded' })
      }),
    [posthog, organizationId]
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
