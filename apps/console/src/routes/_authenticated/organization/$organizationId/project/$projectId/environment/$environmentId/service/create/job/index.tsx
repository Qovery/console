import { Navigate, createFileRoute } from '@tanstack/react-router'
import { getLocalStorageStepIntroduction } from '@qovery/domains/service-job/feature'

export const Route = createFileRoute(
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/job/'
)({
  component: RouteComponent,
})

function RouteComponent() {
  const { organizationId = '', projectId = '', environmentId = '' } = Route.useParams()
  const search = Route.useSearch()
  // Lifecycle jobs, from a template or a link to the former lifecycle job flow, start with their introduction the
  // first time. The Job card asks when the job runs on the general step.
  const isLifecycleJob = Boolean(search.template) || search.jobType === 'LIFECYCLE'
  const step = isLifecycleJob && !getLocalStorageStepIntroduction() ? 'introduction' : 'general'

  return (
    <Navigate
      to={`/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/job/${step}`}
      params={{ organizationId, projectId, environmentId }}
      search={search}
      replace
    />
  )
}
