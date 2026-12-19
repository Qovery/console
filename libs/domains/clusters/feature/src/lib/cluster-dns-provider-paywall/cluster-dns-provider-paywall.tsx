import { useNavigate, useParams } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { GatedPage, useBillingPaywall, usePricingClient } from '@qovery/shared/billing/feature'
import { LoaderSpinner } from '@qovery/shared/ui'
import { useSupportChat } from '@qovery/shared/util-hooks'

export interface ClusterDnsProviderPaywallProps {
  children: ReactNode
}

export function ClusterDnsProviderPaywall({ children }: ClusterDnsProviderPaywallProps) {
  const { organizationId = '', clusterId = '' } = useParams({ strict: false })
  const navigate = useNavigate()
  const { showChat } = useSupportChat()
  const client = usePricingClient()
  const paywall = useBillingPaywall(organizationId, { actions: ['dns_provider.edit'] })

  if (paywall.pending) {
    return (
      <div className="flex justify-center p-8">
        <LoaderSpinner className="w-4" />
      </div>
    )
  }

  if (!paywall.locked('dns_provider.edit')) return children

  return (
    <GatedPage
      organizationId={organizationId}
      client={client}
      gate={paywall.gate('dns_provider.edit')}
      overlay
      onContactSales={showChat}
      keepOpenAfterDone
      onDone={paywall.reload}
      onClose={() =>
        navigate({
          to: '/organization/$organizationId/cluster/$clusterId/settings/general',
          params: { organizationId, clusterId },
        })
      }
    />
  )
}

export default ClusterDnsProviderPaywall
