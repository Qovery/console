import { createFileRoute, redirect } from '@tanstack/react-router'
import { serviceCreateParamsSchema } from '@qovery/shared/router'

// Cron and lifecycle jobs are created from the Job flow now. Kept so that links, bookmarks and templates still work:
// they open the Job flow with their type selected.
export const Route = createFileRoute(
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/cron-job'
)({
  validateSearch: serviceCreateParamsSchema,
  beforeLoad: ({ params, search }) => {
    throw redirect({
      to: '/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/job/general',
      params,
      search: { ...search, jobType: 'CRON' },
      replace: true,
    })
  },
})
