import { createFileRoute, useParams } from '@tanstack/react-router'
import { memo } from 'react'
import { useEnvironment } from '@qovery/domains/environments/feature'
import { JobStatusesCallout } from '@qovery/domains/service-job/feature'
import { TerraformResourcesSection } from '@qovery/domains/service-terraform/feature'
import { ServiceOverview, useService } from '@qovery/domains/services/feature'
import { MetricsWebSocketListener } from '@qovery/shared/util-web-sockets'

export const Route = createFileRoute(
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/overview'
)({
  component: RouteComponent,
})

const WebSocketListenerMemo = memo(MetricsWebSocketListener)

function RouteComponent() {
  const { environmentId = '', serviceId = '' } = useParams({ strict: false })

  const { data: environment } = useEnvironment({ environmentId, suspense: true })
  const { data: service } = useService({ environmentId, serviceId, suspense: true })

  return (
    <>
      <ServiceOverview
        environment={environment}
        terraformResourcesSection={serviceId ? <TerraformResourcesSection terraformId={serviceId} /> : undefined}
        jobStatusesCallout={
          service?.serviceType === 'JOB' &&
          environment && <JobStatusesCallout environmentId={environment.id} serviceId={service.id} />
        }
      />
      {environment && service?.serviceType && (
        <WebSocketListenerMemo
          organizationId={environment.organization.id}
          clusterId={environment.cluster_id}
          projectId={environment.project.id}
          environmentId={environment.id}
          serviceId={serviceId}
          serviceType={service.serviceType}
        />
      )}
    </>
  )
}
