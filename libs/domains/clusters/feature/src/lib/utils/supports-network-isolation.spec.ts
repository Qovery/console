import { type CloudVendorEnum, type Cluster, KubernetesEnum } from 'qovery-typescript-axios'
import { supportsNetworkIsolation } from './supports-network-isolation'

const cluster = (cloud_provider: CloudVendorEnum, kubernetes?: KubernetesEnum) =>
  ({ id: 'cluster-id', cloud_provider, kubernetes }) as Cluster

describe('supportsNetworkIsolation', () => {
  it.each<CloudVendorEnum>(['AWS', 'AZURE', 'GCP', 'SCW'])('supports a managed %s cluster', (cloudProvider) => {
    expect(supportsNetworkIsolation(cluster(cloudProvider, KubernetesEnum.MANAGED))).toBe(true)
  })

  it.each<CloudVendorEnum>(['AWS', 'AZURE', 'GCP', 'SCW'])(
    'does not support a self-managed %s cluster',
    (cloudProvider) => {
      expect(supportsNetworkIsolation(cluster(cloudProvider, KubernetesEnum.SELF_MANAGED))).toBe(false)
    }
  )

  it('does not support a partially managed (EKS Anywhere) cluster', () => {
    expect(supportsNetworkIsolation(cluster('AWS', KubernetesEnum.PARTIALLY_MANAGED))).toBe(false)
  })

  it('does not support a cluster whose kind is absent', () => {
    expect(supportsNetworkIsolation(cluster('AWS'))).toBe(false)
  })

  it.each<CloudVendorEnum>(['ON_PREMISE', 'DO', 'OVH', 'CIVO', 'HETZNER', 'ORACLE', 'IBM'])(
    'does not support a managed %s cluster',
    (cloudProvider) => {
      expect(supportsNetworkIsolation(cluster(cloudProvider, KubernetesEnum.MANAGED))).toBe(false)
    }
  )

  it('does not support a missing cluster', () => {
    expect(supportsNetworkIsolation(undefined)).toBe(false)
  })
})
