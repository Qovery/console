import { redirect, useParams } from '@tanstack/react-router'
import { EmailPreferencesPanel, proposalFromSearch, usePricingClient } from '@qovery/shared/billing/feature'
import { useDocumentTitle } from '@qovery/shared/util-hooks'
import { BillingPageLayout } from '../settings-billing-usage/settings-billing-usage'

export function getNotificationsSettingsLinks(pathSettings: string) {
  return [
    { title: 'Slack', to: `${pathSettings}/notifications/slack` },
    { title: 'Webhook', to: `${pathSettings}/webhook` },
    { title: 'Billing', to: `${pathSettings}/notifications/billing` },
  ]
}

// Earlier billing emails link to /settings/billing for preferences and plan proposals.
export function redirectLegacyBillingEmailLinks({
  params,
  search,
}: {
  params: { organizationId: string }
  search: string
}) {
  if (new URLSearchParams(search).get('section') === 'emails') {
    throw redirect({
      to: '/organization/$organizationId/settings/notifications/billing',
      params: { organizationId: params.organizationId },
      replace: true,
    })
  }

  const proposal = proposalFromSearch(search)
  if (proposal !== undefined) {
    throw redirect({
      to: '/organization/$organizationId/settings/usage',
      params,
      search: { proposal },
      replace: true,
    })
  }
}

// Every member sets their own billing emails (pricing-api keeps one choice per person and organization).
export function SettingsBillingNotifications() {
  useDocumentTitle('Billing notifications - Organization settings')
  const { organizationId = '' } = useParams({ strict: false })
  const client = usePricingClient()

  return (
    <BillingPageLayout
      title="Billing notifications"
      description="Choose which emails you get about this organization's plan, usage and billing. Each member sets their own, and billing roles always get billing emails."
    >
      <EmailPreferencesPanel organizationId={organizationId} client={client} />
    </BillingPageLayout>
  )
}

export default SettingsBillingNotifications
