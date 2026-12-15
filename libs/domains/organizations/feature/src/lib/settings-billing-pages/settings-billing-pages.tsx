import { useParams } from '@tanstack/react-router'
import { BillingSettingsPage, InvoicesPage, usePricingClient } from '@qovery/shared/billing/feature'
import { useUserRole } from '@qovery/shared/iam/feature'
import { useDocumentTitle } from '@qovery/shared/util-hooks'
import { BillingPageLayout, hasBillingRole, useBillingNavigate } from '../settings-billing-usage/settings-billing-usage'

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
  // pricing-api lets Qovery admins read a customer's billing, never change it. Read-only until the role is known.
  const { roles, isQoveryAdminUser, loading: roleLoading } = useUserRole()

  return (
    <BillingPageLayout title="Billing" description="How you pay, and what your invoices carry.">
      <BillingSettingsPage
        organizationId={organizationId}
        client={client}
        onNavigate={goTo}
        access={!roleLoading && !hasBillingRole(roles, organizationId) ? 'member' : undefined}
        readOnly={roleLoading || isQoveryAdminUser}
      />
    </BillingPageLayout>
  )
}
