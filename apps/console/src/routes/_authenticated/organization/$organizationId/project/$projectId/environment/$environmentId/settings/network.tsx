import { createFileRoute } from '@tanstack/react-router'
import { SettingsNetwork } from '@qovery/domains/environments/feature'

export const Route = createFileRoute(
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/settings/network'
)({
  component: RouteComponent,
})

function RouteComponent() {
  return <SettingsNetwork />
}
