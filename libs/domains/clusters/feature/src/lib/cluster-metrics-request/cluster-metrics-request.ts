import { type Cluster } from 'qovery-typescript-axios'
import { type ClusterGeneralData } from '@qovery/shared/interfaces'

/**
 * Staff choose alerting and CloudWatch in the form. Everyone else changes `enabled` only: turning
 * on or saving with it on keeps every other metrics field as the cluster has it. Off sends
 * `enabled: false` alone, as q-core reads the kind of the configuration to decide.
 */
export function getMetricsParameters(
  cluster: Cluster,
  form: ClusterGeneralData['metrics_parameters'],
  isQoveryAdminUser: boolean
): Cluster['metrics_parameters'] {
  const current = cluster.metrics_parameters?.configuration
  if (!form?.enabled) {
    return { enabled: false }
  }

  const source = isQoveryAdminUser ? form.configuration : current
  return {
    enabled: true,
    configuration: {
      kind: 'MANAGED_BY_QOVERY',
      resource_profile: current?.resource_profile,
      cloud_watch_export_config: {
        ...current?.cloud_watch_export_config,
        enabled: source?.cloud_watch_export_config?.enabled ?? false,
      },
      high_availability: current?.high_availability,
      internal_network_monitoring: current?.internal_network_monitoring,
      alerting: {
        ...current?.alerting,
        enabled: source?.alerting?.enabled ?? false,
      },
    },
  }
}

export function clusterRequestWithMetricsEnabled(cluster: Cluster): Cluster {
  return { ...cluster, metrics_parameters: getMetricsParameters(cluster, { enabled: true }, false) }
}
