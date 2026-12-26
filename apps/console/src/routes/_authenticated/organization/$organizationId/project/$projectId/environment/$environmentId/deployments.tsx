import { createFileRoute } from '@tanstack/react-router'
import {
  EnvironmentActionToolbar,
  EnvironmentDeploymentList,
  EnvironmentDeploymentListSample,
  useEnvironment,
} from '@qovery/domains/environments/feature'
import { Heading, Section, SkeletonSuspense } from '@qovery/shared/ui'
import { useDocumentTitle } from '@qovery/shared/util-hooks'

export const Route = createFileRoute(
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/deployments'
)({
  component: RouteComponent,
})

function RouteComponent() {
  useDocumentTitle('Deployment history')
  const { environmentId = '' } = Route.useParams()
  const { data: environment } = useEnvironment({ environmentId, suspense: true })

  if (!environment) return null

  return (
    <div className="container mx-auto flex min-h-page-container flex-col pt-6">
      <Section className="min-h-0 flex-1 gap-8">
        <div className="flex shrink-0 flex-col gap-6">
          <div className="flex justify-between">
            <Heading>Deployments</Heading>
            <EnvironmentActionToolbar environment={environment} variant="header" />
          </div>
          <hr className="w-full border-neutral" />
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-8 pb-20">
          <SkeletonSuspense label="Loading deployments" skeleton={<EnvironmentDeploymentListSample />}>
            <EnvironmentDeploymentList />
          </SkeletonSuspense>
        </div>
      </Section>
    </div>
  )
}
