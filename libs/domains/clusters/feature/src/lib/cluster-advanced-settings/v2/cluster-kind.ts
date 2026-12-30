import { type Cluster } from 'qovery-typescript-axios'
import { match } from 'ts-pattern'

// Mirrors q-core's KubernetesProviderKind, as the definitions' `cluster_kinds` name it.
export function clusterKind({
  cloud_provider,
  kubernetes,
}: Pick<Cluster, 'cloud_provider' | 'kubernetes'>): string | undefined {
  return match({ cloud_provider, kubernetes })
    .with({ cloud_provider: 'AWS', kubernetes: 'MANAGED' }, () => 'EKS')
    .with({ cloud_provider: 'AWS', kubernetes: 'SELF_MANAGED' }, () => 'EKS_SELF_MANAGED')
    .with({ cloud_provider: 'AWS', kubernetes: 'PARTIALLY_MANAGED' }, () => 'EKS_ANYWHERE')
    .with({ cloud_provider: 'DO', kubernetes: 'MANAGED' }, () => 'DOKS')
    .with({ cloud_provider: 'SCW', kubernetes: 'MANAGED' }, () => 'SCW_KAPSULE')
    .with({ cloud_provider: 'SCW', kubernetes: 'SELF_MANAGED' }, () => 'SCW_SELF_MANAGED')
    .with({ cloud_provider: 'GCP', kubernetes: 'MANAGED' }, () => 'GKE')
    .with({ cloud_provider: 'GCP', kubernetes: 'SELF_MANAGED' }, () => 'GKE_SELF_MANAGED')
    .with({ cloud_provider: 'AZURE', kubernetes: 'MANAGED' }, () => 'AKS')
    .with({ cloud_provider: 'AZURE', kubernetes: 'SELF_MANAGED' }, () => 'AKS_SELF_MANAGED')
    .with({ cloud_provider: 'ON_PREMISE', kubernetes: 'SELF_MANAGED' }, () => 'SELF_MANAGED')
    .otherwise(() => undefined)
}
