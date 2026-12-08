import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/_authenticated/organization/$organizationId/settings/billing-summary')({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: '/organization/$organizationId/settings/usage',
      params,
      search: true,
      hash: true,
      replace: true,
    })
  },
})
