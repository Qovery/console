import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute(
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/job/introduction'
)({
  beforeLoad: ({ params, search }) => {
    throw redirect({
      to: '/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/job/general',
      params,
      search,
      replace: true,
    })
  },
})
