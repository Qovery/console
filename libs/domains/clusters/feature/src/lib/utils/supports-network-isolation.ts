import { type CloudVendorEnum, type Cluster, KubernetesEnum } from 'qovery-typescript-axios'

const NETWORK_ISOLATION_CLOUD_PROVIDERS: CloudVendorEnum[] = ['AWS', 'AZURE', 'GCP', 'SCW']

export function supportsNetworkIsolation(cluster?: Cluster): boolean {
  return (
    cluster?.kubernetes === KubernetesEnum.MANAGED && NETWORK_ISOLATION_CLOUD_PROVIDERS.includes(cluster.cloud_provider)
  )
}
