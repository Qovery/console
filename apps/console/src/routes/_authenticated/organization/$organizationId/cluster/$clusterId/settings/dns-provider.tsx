import { Navigate, createFileRoute, useParams } from '@tanstack/react-router'
import { type ClusterDnsProviderRequest } from 'qovery-typescript-axios'
import { Suspense, useState } from 'react'
import {
  ClusterDnsProviderPaywall,
  ClusterDnsProviderSettings,
  useCluster,
  useClusterDnsProvider,
  useEditClusterDnsProvider,
} from '@qovery/domains/clusters/feature'
import { LoaderSpinner, toast } from '@qovery/shared/ui'
import { useDocumentTitle } from '@qovery/shared/util-hooks'
import { isForbiddenError } from '@qovery/shared/util-js'

export const Route = createFileRoute(
  '/_authenticated/organization/$organizationId/cluster/$clusterId/settings/dns-provider'
)({
  component: RouteComponent,
})

function RouteComponent() {
  useDocumentTitle('DNS provider - Cluster settings')
  const { organizationId = '', clusterId = '' } = useParams({ strict: false })
  const { data: cluster, isLoading: isClusterLoading } = useCluster({ organizationId, clusterId })

  const loader = (
    <div className="flex justify-center p-8">
      <LoaderSpinner className="w-4" />
    </div>
  )

  if (isClusterLoading) {
    return loader
  }

  if (!cluster || cluster.is_catalog_managed) {
    return (
      <Navigate
        to="/organization/$organizationId/cluster/$clusterId/settings/general"
        params={{ organizationId, clusterId }}
        replace
      />
    )
  }

  return (
    <Suspense fallback={loader}>
      <ClusterDnsProviderPaywall>
        <ClusterDnsProviderSettingsFeature />
      </ClusterDnsProviderPaywall>
    </Suspense>
  )
}

const isPaymentRequiredError = (error: unknown): boolean =>
  (error as { response?: { status?: number } } | null | undefined)?.response?.status === 402

function ClusterDnsProviderSettingsFeature() {
  const { clusterId = '' } = useParams({ strict: false })
  const [submitError, setSubmitError] = useState<string>()
  const { data: clusterDnsProvider } = useClusterDnsProvider({ clusterId, suspense: true })
  const { mutateAsync: editClusterDnsProvider, isLoading: isEditClusterDnsProviderLoading } =
    useEditClusterDnsProvider()

  const onSubmit = async (clusterDnsProviderRequest: ClusterDnsProviderRequest) => {
    setSubmitError(undefined)

    try {
      return await editClusterDnsProvider({
        clusterId,
        clusterDnsProviderRequest,
      })
    } catch (error) {
      if (isPaymentRequiredError(error)) {
        // The mutation cache offers the paywall to BillingPaywallHost.
      } else if (isForbiddenError(error)) {
        const message = "You don't have permission to change this cluster's DNS provider."
        setSubmitError(message)
        toast('error', 'DNS provider update blocked', message)
      } else {
        toast('error', 'Unable to update DNS provider')
      }

      return undefined
    }
  }

  return (
    <ClusterDnsProviderSettings
      key={JSON.stringify(clusterDnsProvider?.dns_provider)}
      clusterDnsProvider={clusterDnsProvider}
      submitError={submitError}
      isSubmitting={isEditClusterDnsProviderLoading}
      onSubmit={onSubmit}
    />
  )
}
