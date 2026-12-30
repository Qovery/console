import { type CloudVendorEnum, type KubernetesEnum } from 'qovery-typescript-axios'
import { clusterKind } from './cluster-kind'

describe('clusterKind', () => {
  it.each<[CloudVendorEnum, KubernetesEnum | undefined, string]>([
    ['AWS', 'MANAGED', 'EKS'],
    ['AWS', 'SELF_MANAGED', 'EKS_SELF_MANAGED'],
    ['AWS', 'PARTIALLY_MANAGED', 'EKS_ANYWHERE'],
    ['DO', 'MANAGED', 'DOKS'],
    ['DO', 'SELF_MANAGED', 'DOKS'],
    ['DO', 'PARTIALLY_MANAGED', 'DOKS'],
    ['DO', undefined, 'DOKS'],
    ['SCW', 'MANAGED', 'SCW_KAPSULE'],
    ['SCW', 'SELF_MANAGED', 'SCW_SELF_MANAGED'],
    ['SCW', 'PARTIALLY_MANAGED', 'SCW_SELF_MANAGED'],
    ['GCP', 'MANAGED', 'GKE'],
    ['GCP', 'SELF_MANAGED', 'GKE_SELF_MANAGED'],
    ['GCP', 'PARTIALLY_MANAGED', 'GKE_SELF_MANAGED'],
    ['AZURE', 'MANAGED', 'AKS'],
    ['AZURE', 'SELF_MANAGED', 'AKS_SELF_MANAGED'],
    ['AZURE', 'PARTIALLY_MANAGED', 'AKS_SELF_MANAGED'],
    ['ON_PREMISE', 'MANAGED', 'SELF_MANAGED'],
    ['ON_PREMISE', 'SELF_MANAGED', 'SELF_MANAGED'],
    ['ON_PREMISE', 'PARTIALLY_MANAGED', 'SELF_MANAGED'],
    ['ON_PREMISE', undefined, 'SELF_MANAGED'],
  ])('maps %s with %s Kubernetes to %s', (cloud_provider, kubernetes, kind) => {
    expect(clusterKind({ cloud_provider, kubernetes })).toBe(kind)
  })

  it.each<[CloudVendorEnum, KubernetesEnum | undefined]>([
    ['AWS', undefined],
    ['SCW', undefined],
    ['GCP', undefined],
    ['AZURE', undefined],
    ['HETZNER', 'SELF_MANAGED'],
    ['OVH', 'MANAGED'],
  ])('leaves %s with %s Kubernetes unknown', (cloud_provider, kubernetes) => {
    expect(clusterKind({ cloud_provider, kubernetes })).toBeUndefined()
  })
})
