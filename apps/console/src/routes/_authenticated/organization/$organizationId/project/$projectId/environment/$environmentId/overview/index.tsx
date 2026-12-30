import { createFileRoute } from '@tanstack/react-router'
import { useEnvironment } from '@qovery/domains/environments/feature'
import { ServiceList, ServiceListSample } from '@qovery/domains/services/feature'
import { SkeletonSuspense } from '@qovery/shared/ui'

export const Route = createFileRoute(
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/overview/'
)({
  component: RouteComponent,
})

function Services() {
  const { environmentId = '' } = Route.useParams()
  const { data: environment } = useEnvironment({ environmentId, suspense: true })

  if (!environment) {
    return null
  }

  return <ServiceList environment={environment} />
}

function RouteComponent() {
  return (
    <SkeletonSuspense label="Loading services" skeleton={<ServiceListSample />}>
      <Services />
    </SkeletonSuspense>
  )
}
