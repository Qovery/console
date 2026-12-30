import { type ClusterMetricsDto } from 'qovery-ws-typescript-axios'
import { useMemo } from 'react'
import { getNodepoolName } from '@qovery/domains/clusters/feature'

export interface UseInstanceNodepoolsProps {
  // The cluster metrics socket stores 'NotFound' when the cluster has no metrics
  clusterMetrics?: ClusterMetricsDto | 'NotFound' | null
  serviceId: string
}

export function getInstanceNodepools({ clusterMetrics, serviceId }: UseInstanceNodepoolsProps) {
  const nodepoolByPodName = new Map<string, string>()
  if (!clusterMetrics || clusterMetrics === 'NotFound') {
    return nodepoolByPodName
  }

  for (const node of clusterMetrics.nodes ?? []) {
    const nodepool = getNodepoolName(node)
    if (!nodepool) {
      continue
    }
    for (const pod of node.pods ?? []) {
      if (pod.qovery_service_info?.service_id === serviceId) {
        nodepoolByPodName.set(pod.name, nodepool)
      }
    }
  }

  return nodepoolByPodName
}

export function useInstanceNodepools({ clusterMetrics, serviceId }: UseInstanceNodepoolsProps) {
  return useMemo(() => getInstanceNodepools({ clusterMetrics, serviceId }), [clusterMetrics, serviceId])
}
