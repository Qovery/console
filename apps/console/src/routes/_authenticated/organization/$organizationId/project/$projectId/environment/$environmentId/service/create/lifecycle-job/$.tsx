import { createFileRoute } from '@tanstack/react-router'

// Any step of the former flow: the parent route redirects to the Job flow
export const Route = createFileRoute(
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/lifecycle-job/$'
)({})
