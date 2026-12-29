import { getNodepoolName } from './get-nodepool-name'

describe('getNodepoolName', () => {
  it('returns the nodepool of a node created by Karpenter', () => {
    expect(
      getNodepoolName({ labels: { 'karpenter.sh/nodepool': 'stable', 'karpenter.sh/capacity-type': 'spot' } })
    ).toBe('stable')
  })

  it('returns undefined for a node outside of any nodepool', () => {
    expect(getNodepoolName({ labels: { 'karpenter.sh/capacity-type': 'spot' } })).toBeUndefined()
  })
})
