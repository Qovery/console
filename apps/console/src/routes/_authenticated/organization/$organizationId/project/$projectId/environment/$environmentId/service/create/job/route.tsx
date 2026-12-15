import { Outlet, createFileRoute } from '@tanstack/react-router'
import { Suspense } from 'react'
import { useCluster } from '@qovery/domains/clusters/feature'
import { useEnvironment } from '@qovery/domains/environments/feature'
import { JobCreationFlow } from '@qovery/domains/service-job/feature'
import { jobCreateParamsSchema } from '@qovery/shared/router'
import { LoaderSpinner } from '@qovery/shared/ui'

export const Route = createFileRoute(
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/job'
)({
  validateSearch: jobCreateParamsSchema,
  component: RouteComponent,
})

// The Job card: the general step asks when the job runs, on a schedule, on environment changes or with KEDA.
// Links to the former cron and lifecycle job flows, and templates, open it with their type selected.
function JobCreationFlowWithCluster() {
  const { organizationId = '', projectId = '', environmentId = '' } = Route.useParams()
  const { jobType } = Route.useSearch()
  const { data: environment } = useEnvironment({ environmentId, suspense: true })
  // KEDA jobs only run on a cluster with KEDA enabled
  const { data: cluster } = useCluster({ organizationId, clusterId: environment?.cluster_id, suspense: true })
  const creationFlowUrl = `/organization/${organizationId}/project/${projectId}/environment/${environmentId}/service/create/job`

  return (
    <JobCreationFlow
      creationFlowUrl={creationFlowUrl}
      defaultJobType={jobType}
      isKedaEnabled={Boolean(cluster?.keda?.enabled)}
    >
      <Outlet />
    </JobCreationFlow>
  )
}

function RouteComponent() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center">
          <LoaderSpinner />
        </div>
      }
    >
      <JobCreationFlowWithCluster />
    </Suspense>
  )
}
