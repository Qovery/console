import { type Cluster } from 'qovery-typescript-axios'
import { clusterRequestWithMetricsEnabled, getMetricsParameters } from './cluster-metrics-request'

const configuration = {
  kind: 'MANAGED_BY_QOVERY' as const,
  resource_profile: 'HIGH_AVAILABILITY' as const,
  high_availability: true,
  internal_network_monitoring: true,
  cloud_watch_export_config: { enabled: true, region: 'eu-west-3' },
  alerting: { enabled: true, spec: { slack: 'x' } },
}

const clusterWithMetrics = (enabled: boolean) =>
  ({ id: 'cluster-1', name: 'prod', metrics_parameters: { enabled, configuration } }) as unknown as Cluster
const clusterWithoutMetrics = { id: 'cluster-1', name: 'prod' } as unknown as Cluster

describe('getMetricsParameters', () => {
  describe('customer', () => {
    it('turns metrics on and keeps every other metrics field as the cluster has it', () => {
      const result = getMetricsParameters(
        clusterWithMetrics(false),
        {
          enabled: true,
          configuration: { alerting: { enabled: false }, cloud_watch_export_config: { enabled: false } },
        },
        false
      )

      expect(result).toEqual({ enabled: true, configuration })
    })

    it('turns metrics off with enabled false alone, as q-core reads the kind', () => {
      const result = getMetricsParameters(clusterWithMetrics(true), { enabled: false }, false)

      expect(result).toEqual({ enabled: false })
    })

    it('turns on a cluster that had no metrics with the defaults of the staff path', () => {
      const result = getMetricsParameters(clusterWithoutMetrics, { enabled: true }, false)

      expect(result).toEqual({
        enabled: true,
        configuration: {
          kind: 'MANAGED_BY_QOVERY',
          resource_profile: undefined,
          cloud_watch_export_config: { enabled: false },
          high_availability: undefined,
          internal_network_monitoring: undefined,
          alerting: { enabled: false },
        },
      })
    })

    it('stays off for a cluster that had none', () => {
      expect(getMetricsParameters(clusterWithoutMetrics, { enabled: false }, false)).toEqual({ enabled: false })
    })
  })

  describe('staff', () => {
    it('takes alerting and CloudWatch from the form', () => {
      const result = getMetricsParameters(
        clusterWithMetrics(true),
        {
          enabled: true,
          configuration: { alerting: { enabled: false }, cloud_watch_export_config: { enabled: false } },
        },
        true
      )

      expect(result).toEqual({
        enabled: true,
        configuration: {
          ...configuration,
          cloud_watch_export_config: { ...configuration.cloud_watch_export_config, enabled: false },
          alerting: { ...configuration.alerting, enabled: false },
        },
      })
    })

    it('sends only enabled false when turned off', () => {
      expect(getMetricsParameters(clusterWithMetrics(true), { enabled: false }, true)).toEqual({ enabled: false })
    })
  })
})

describe('clusterRequestWithMetricsEnabled', () => {
  it('keeps the cluster body and turns metrics on', () => {
    const result = clusterRequestWithMetricsEnabled(clusterWithMetrics(false))

    expect(result).toEqual({ ...clusterWithMetrics(false), metrics_parameters: { enabled: true, configuration } })
  })
})
