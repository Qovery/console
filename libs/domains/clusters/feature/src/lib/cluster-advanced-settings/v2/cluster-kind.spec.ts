import { type CloudVendorEnum, type KubernetesEnum } from 'qovery-typescript-axios'
import { clusterKind } from './cluster-kind'

describe('clusterKind', () => {
  it.each<[CloudVendorEnum, KubernetesEnum, string]>([
    ['AWS', 'MANAGED', 'EKS'],
    ['DO', 'MANAGED', 'DOKS'],
    ['SCW', 'MANAGED', 'SCW_KAPSULE'],
    ['GCP', 'MANAGED', 'GKE'],
    ['AZURE', 'MANAGED', 'AKS'],
    ['AWS', 'SELF_MANAGED', 'EKS_SELF_MANAGED'],
    ['SCW', 'SELF_MANAGED', 'SCW_SELF_MANAGED'],
    ['GCP', 'SELF_MANAGED', 'GKE_SELF_MANAGED'],
    ['AZURE', 'SELF_MANAGED', 'AKS_SELF_MANAGED'],
    ['AWS', 'PARTIALLY_MANAGED', 'EKS_ANYWHERE'],
    ['ON_PREMISE', 'SELF_MANAGED', 'SELF_MANAGED'],
  ])('maps %s with %s Kubernetes to %s', (cloud_provider, kubernetes, kind) => {
    expect(clusterKind({ cloud_provider, kubernetes })).toBe(kind)
  })

  it.each<[CloudVendorEnum, KubernetesEnum | undefined]>([
    ['GCP', 'PARTIALLY_MANAGED'],
    ['DO', 'SELF_MANAGED'],
    ['HETZNER', 'SELF_MANAGED'],
    ['ON_PREMISE', 'MANAGED'],
    ['AWS', undefined],
  ])('leaves %s with %s Kubernetes unknown', (cloud_provider, kubernetes) => {
    expect(clusterKind({ cloud_provider, kubernetes })).toBeUndefined()
  })
})
