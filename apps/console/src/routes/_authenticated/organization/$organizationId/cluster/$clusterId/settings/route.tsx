import { Outlet, createFileRoute, useParams } from '@tanstack/react-router'
import clsx from 'clsx'
import { useFeatureFlagEnabled } from 'posthog-js/react'
import { match } from 'ts-pattern'
import { ClusterWideCredentialsBanner, useCluster } from '@qovery/domains/clusters/feature'
import { Sidebar } from '@qovery/shared/ui'
import { twMerge } from '@qovery/shared/util-js'

export const Route = createFileRoute('/_authenticated/organization/$organizationId/cluster/$clusterId/settings')({
  component: RouteComponent,
})

function RouteComponent() {
  const { organizationId = '', clusterId = '' } = useParams({ strict: false })
  const { data: cluster } = useCluster({ organizationId, clusterId })
  const isEksAnywhereEnabled = useFeatureFlagEnabled('eks-anywhere')

  const pathSettings = `/organization/${organizationId}/cluster/${clusterId}/settings`

  const generalLink = {
    title: 'General',
    to: `${pathSettings}/general`,
    icon: 'gear' as const,
  }

  const eksLink = {
    title: 'EKS Anywhere configuration',
    to: `${pathSettings}/eks-anywhere`,
    icon: 'cloud' as const,
  }

  const credentialsLink = {
    title: 'Credentials',
    to: `${pathSettings}/credentials`,
    icon: 'key' as const,
  }

  const dnsProviderLink = {
    title: 'DNS provider',
    to: `${pathSettings}/dns-provider`,
    icon: 'globe' as const,
  }

  const resourcesLink = {
    title: 'Resources',
    to: `${pathSettings}/resources`,
    icon: 'chart-bullet' as const,
  }

  const imageRegistryLink = {
    title: 'Mirroring registry',
    to: `${pathSettings}/image-registry`,
    icon: 'box' as const,
  }

  const networkLink = {
    title: 'Network',
    to: `${pathSettings}/network`,
    icon: 'plug' as const,
  }

  const addonsLink = {
    title: 'Add-ons',
    to: `${pathSettings}/addons`,
    icon: 'puzzle-piece' as const,
  }

  const advancedSettingsLink = {
    title: 'Advanced settings',
    to: `${pathSettings}/advanced-settings`,
    icon: 'gears' as const,
  }

  const dangerZoneLink = {
    title: 'Danger zone',
    to: `${pathSettings}/danger-zone`,
    icon: 'skull' as const,
  }

  const eksAnywhereCluster = isEksAnywhereEnabled && cluster?.kubernetes === 'PARTIALLY_MANAGED'

  const LINKS_SETTINGS = match(cluster)
    .with({ kubernetes: 'SELF_MANAGED' }, () => [
      generalLink,
      ...(cluster?.is_catalog_managed ? [] : [dnsProviderLink]),
      imageRegistryLink,
      advancedSettingsLink,
      dangerZoneLink,
    ])
    .with(
      { cloud_provider: 'AWS', kubernetes: 'MANAGED' },
      { cloud_provider: 'AWS', kubernetes: 'PARTIALLY_MANAGED' },
      () => {
        return [
          generalLink,
          ...(eksAnywhereCluster ? [eksLink] : []),
          credentialsLink,
          ...(eksAnywhereCluster ? [] : [resourcesLink]),
          imageRegistryLink,
          ...(eksAnywhereCluster ? [] : [networkLink]),
          dnsProviderLink,
          addonsLink,
          ...(eksAnywhereCluster ? [] : [advancedSettingsLink]),
          dangerZoneLink,
        ]
      }
    )
    .with({ cloud_provider: 'SCW' }, () => [
      generalLink,
      credentialsLink,
      resourcesLink,
      imageRegistryLink,
      networkLink,
      dnsProviderLink,
      advancedSettingsLink,
      dangerZoneLink,
    ])
    .with({ cloud_provider: 'GCP' }, () => [
      generalLink,
      credentialsLink,
      imageRegistryLink,
      networkLink,
      dnsProviderLink,
      addonsLink,
      advancedSettingsLink,
      dangerZoneLink,
    ])
    .with({ cloud_provider: 'AZURE' }, () => [
      generalLink,
      credentialsLink,
      resourcesLink,
      imageRegistryLink,
      networkLink,
      dnsProviderLink,
      advancedSettingsLink,
      dangerZoneLink,
    ])
    .otherwise(() => [])

  return (
    <div className="group/cluster-settings flex min-h-0 flex-1 flex-col">
      <ClusterWideCredentialsBanner />
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside
          className={twMerge(
            clsx(
              'relative shrink-0 self-stretch border-b border-neutral md:min-h-[calc(100dvh-2.75rem-4rem)] md:w-52 md:border-b-0 md:border-r',
              {
                'md:w-60': eksAnywhereCluster,
              }
            )
          )}
        >
          <div className="md:sticky md:top-16">
            <Sidebar.Root
              mobileLabel="Settings sections"
              className="group-has-[[data-wide-credentials-banner]]/cluster-settings:mt-0 md:mt-6"
            >
              {LINKS_SETTINGS.map((link) => (
                <Sidebar.Item key={link.to} to={link.to} icon={link.icon}>
                  {link.title}
                </Sidebar.Item>
              ))}
            </Sidebar.Root>
          </div>
        </aside>
        <div className="min-w-0 flex-1">
          <div className="container mx-auto px-0 group-has-[[data-wide-credentials-banner]]/cluster-settings:[&>div>:first-child]:pt-4 group-has-[[data-wide-credentials-banner]]/cluster-settings:[&>section]:pt-4">
            <Outlet />
          </div>
        </div>
      </div>
    </div>
  )
}
