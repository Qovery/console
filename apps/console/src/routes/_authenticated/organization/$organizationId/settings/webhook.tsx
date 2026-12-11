import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/_authenticated/organization/$organizationId/settings/webhook')({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: '/organization/$organizationId/settings/notifications',
      params,
      search: true,
      hash: true,
      replace: true,
    })
  },
})
