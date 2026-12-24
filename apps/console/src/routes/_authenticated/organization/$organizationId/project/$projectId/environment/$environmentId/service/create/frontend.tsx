import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useFeatureFlagEnabled } from 'posthog-js/react'
import { useCallback, useEffect } from 'react'
import { BlueprintPaywall, StaticFrontendCreationFlow } from '@qovery/domains/services/feature'
import { useDocumentTitle } from '@qovery/shared/util-hooks'

export const Route = createFileRoute(
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/frontend'
)({
  component: RouteComponent,
})

function RouteComponent() {
  const { organizationId, projectId, environmentId } = Route.useParams()
  const navigate = useNavigate()
  // `undefined` while PostHog loads flags: only redirect once the flag is known to be off.
  const isStaticFrontendEnabled = useFeatureFlagEnabled('static-frontend')

  useDocumentTitle('Deploy a frontend')
  const goToEnvironment = useCallback(() => {
    navigate({
      to: '/organization/$organizationId/project/$projectId/environment/$environmentId/overview',
      params: { organizationId, projectId, environmentId },
    })
  }, [environmentId, navigate, organizationId, projectId])

  const goToServiceSelection = useCallback(() => {
    navigate({
      to: '/organization/$organizationId/project/$projectId/environment/$environmentId/service/new',
      params: { organizationId, projectId, environmentId },
      replace: true,
    })
  }, [environmentId, navigate, organizationId, projectId])

  useEffect(() => {
    if (isStaticFrontendEnabled === false) goToServiceSelection()
  }, [goToServiceSelection, isStaticFrontendEnabled])

  if (!isStaticFrontendEnabled) return null

  return (
    <BlueprintPaywall onExit={goToServiceSelection}>
      <StaticFrontendCreationFlow onExit={goToEnvironment} />
    </BlueprintPaywall>
  )
}
