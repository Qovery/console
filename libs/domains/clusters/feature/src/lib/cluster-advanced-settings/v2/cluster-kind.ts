import { type Cluster } from 'qovery-typescript-axios'
import { P, match } from 'ts-pattern'

const SELF_OR_PARTIALLY_MANAGED = P.union('SELF_MANAGED', 'PARTIALLY_MANAGED')

// Mirrors q-core's CloudProvider.toKubernetesProviderKind, as the definitions' `cluster_kinds` name it.
export function clusterKind({
  cloud_provider,
  kubernetes,
}: Pick<Cluster, 'cloud_provider' | 'kubernetes'>): string | undefined {
  return match({ cloud_provider, kubernetes })
    .with({ cloud_provider: 'AWS', kubernetes: 'MANAGED' }, () => 'EKS')
    .with({ cloud_provider: 'AWS', kubernetes: 'SELF_MANAGED' }, () => 'EKS_SELF_MANAGED')
    .with({ cloud_provider: 'AWS', kubernetes: 'PARTIALLY_MANAGED' }, () => 'EKS_ANYWHERE')
    .with({ cloud_provider: 'DO' }, () => 'DOKS')
    .with({ cloud_provider: 'SCW', kubernetes: 'MANAGED' }, () => 'SCW_KAPSULE')
    .with({ cloud_provider: 'SCW', kubernetes: SELF_OR_PARTIALLY_MANAGED }, () => 'SCW_SELF_MANAGED')
    .with({ cloud_provider: 'GCP', kubernetes: 'MANAGED' }, () => 'GKE')
    .with({ cloud_provider: 'GCP', kubernetes: SELF_OR_PARTIALLY_MANAGED }, () => 'GKE_SELF_MANAGED')
    .with({ cloud_provider: 'AZURE', kubernetes: 'MANAGED' }, () => 'AKS')
    .with({ cloud_provider: 'AZURE', kubernetes: SELF_OR_PARTIALLY_MANAGED }, () => 'AKS_SELF_MANAGED')
    .with({ cloud_provider: 'ON_PREMISE' }, () => 'SELF_MANAGED')
    .otherwise(() => undefined)
}
