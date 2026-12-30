import { type ClusterNodeDto } from 'qovery-ws-typescript-axios'

const KEY_KARPENTER_NODE_POOL = 'karpenter.sh/nodepool'

export function getNodepoolName(node: Pick<ClusterNodeDto, 'labels'>): string | undefined {
  return node.labels[KEY_KARPENTER_NODE_POOL]
}
