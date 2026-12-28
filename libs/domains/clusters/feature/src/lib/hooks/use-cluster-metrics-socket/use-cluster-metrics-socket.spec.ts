import { renderHook } from '@qovery/shared/util-tests'
import { useReactQueryWsSubscription } from '@qovery/state/util-queries'
import { useClusterMetricsSocket } from './use-cluster-metrics-socket'

jest.mock('@qovery/shared/util-node-env', () => ({
  QOVERY_WS: 'wss://ws.qovery.com',
}))

jest.mock('@qovery/state/util-queries', () => ({
  ...jest.requireActual('@qovery/state/util-queries'),
  useReactQueryWsSubscription: jest.fn(),
}))

const useReactQueryWsSubscriptionMock = jest.mocked(useReactQueryWsSubscription)

describe('useClusterMetricsSocket', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('opens the cluster metrics socket by default', () => {
    renderHook(() => useClusterMetricsSocket({ organizationId: 'org-1', clusterId: 'cluster-1' }))

    expect(useReactQueryWsSubscriptionMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        url: 'wss://ws.qovery.com/cluster/metrics',
        urlSearchParams: { organization: 'org-1', cluster: 'cluster-1' },
        enabled: true,
      })
    )
  })

  it('keeps the socket closed when disabled', () => {
    renderHook(() => useClusterMetricsSocket({ organizationId: 'org-1', clusterId: 'cluster-1', enabled: false }))

    expect(useReactQueryWsSubscriptionMock).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }))
  })
})
