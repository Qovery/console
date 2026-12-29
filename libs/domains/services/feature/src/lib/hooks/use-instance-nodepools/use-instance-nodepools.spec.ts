import { type ClusterMetricsDto, type ClusterNodeDto, type NodePodInfoDto } from 'qovery-ws-typescript-axios'
import { renderHook } from '@qovery/shared/util-tests'
import { getInstanceNodepools, useInstanceNodepools } from './use-instance-nodepools'

const pod = (name: string, serviceId?: string) =>
  ({
    name,
    namespace: 'z-env',
    qovery_service_info: serviceId ? { service_id: serviceId } : null,
  }) as NodePodInfoDto

const node = (pods: NodePodInfoDto[], nodepool?: string) =>
  ({
    labels: nodepool ? { 'karpenter.sh/nodepool': nodepool } : {},
    pods,
  }) as unknown as ClusterNodeDto

const metrics = (nodes: ClusterNodeDto[]) => ({ nodes, node_pools: [], pvcs: [] }) as ClusterMetricsDto

describe('getInstanceNodepools', () => {
  it('maps each pod of the service to the nodepool of its node', () => {
    const result = getInstanceNodepools({
      serviceId: 'service-1',
      clusterMetrics: metrics([node([pod('app-a', 'service-1')], 'stable'), node([pod('app-b', 'service-1')], 'gpu')]),
    })

    expect(result).toEqual(
      new Map([
        ['app-a', 'stable'],
        ['app-b', 'gpu'],
      ])
    )
  })

  it('ignores a pod with the same name from another service or with no service', () => {
    const result = getInstanceNodepools({
      serviceId: 'service-1',
      clusterMetrics: metrics([
        node([pod('app-a', 'service-2')], 'gpu'),
        node([pod('app-a')], 'default'),
        node([pod('app-a', 'service-1')], 'stable'),
      ]),
    })

    expect(result).toEqual(new Map([['app-a', 'stable']]))
  })

  it('leaves a pod on an unlabelled node unmapped', () => {
    const result = getInstanceNodepools({
      serviceId: 'service-1',
      clusterMetrics: metrics([node([pod('app-a', 'service-1')])]),
    })

    expect(result.size).toBe(0)
  })

  it.each([undefined, null, 'NotFound' as const])('maps nothing without cluster metrics (%s)', (clusterMetrics) => {
    expect(getInstanceNodepools({ serviceId: 'service-1', clusterMetrics }).size).toBe(0)
  })
})

describe('useInstanceNodepools', () => {
  it('keeps the same map while the metrics do not change', () => {
    const clusterMetrics = metrics([node([pod('app-a', 'service-1')], 'stable')])
    const { result, rerender } = renderHook(() => useInstanceNodepools({ serviceId: 'service-1', clusterMetrics }))
    const first = result.current

    rerender()

    expect(result.current).toBe(first)
    expect(result.current.get('app-a')).toBe('stable')
  })
})
