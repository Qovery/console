import { createFileRoute } from '@tanstack/react-router'
import { SettingsEmailPreferences } from '@qovery/domains/organizations/feature'

export const Route = createFileRoute('/_authenticated/organization/$organizationId/settings/email-preferences')({
  component: RouteComponent,
})

function RouteComponent() {
  return <SettingsEmailPreferences />
}
