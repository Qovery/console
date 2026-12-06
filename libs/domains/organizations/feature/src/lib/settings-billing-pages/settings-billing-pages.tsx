import { useParams } from '@tanstack/react-router'
import { BillingSettingsPage, InvoicesPage, usePricingClient } from '@qovery/shared/billing/feature'
import { useDocumentTitle } from '@qovery/shared/util-hooks'
import { BillingPageLayout, useBillingNavigate } from '../settings-billing-usage/settings-billing-usage'

export function SettingsInvoices() {
  useDocumentTitle('Invoices - Organization settings')
  const { organizationId = '' } = useParams({ strict: false })
  const client = usePricingClient()
  const goTo = useBillingNavigate(organizationId)

  return (
    <BillingPageLayout title="Invoices" description="Every invoice of this organization, to download or pay.">
      <InvoicesPage
        organizationId={organizationId}
        client={client}
        onManagePaymentMethod={() => goTo('billing')}
        onNavigate={goTo}
      />
    </BillingPageLayout>
  )
}

export function SettingsBillingSettings() {
  useDocumentTitle('Billing - Organization settings')
  const { organizationId = '' } = useParams({ strict: false })
  const client = usePricingClient()
  const goTo = useBillingNavigate(organizationId)

  return (
    <BillingPageLayout title="Billing" description="How you pay, and what your invoices carry.">
      <BillingSettingsPage organizationId={organizationId} client={client} onNavigate={goTo} />
    </BillingPageLayout>
  )
}
