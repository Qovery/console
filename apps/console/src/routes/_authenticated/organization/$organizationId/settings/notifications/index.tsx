import { createFileRoute } from '@tanstack/react-router'
import { SettingsNotifications } from '@qovery/domains/organizations/feature'

export const Route = createFileRoute('/_authenticated/organization/$organizationId/settings/notifications/')({
  component: RouteComponent,
})

function RouteComponent() {
  return <SettingsNotifications />
}
