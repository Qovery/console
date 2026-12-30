import { createClusterSocketStateStore, getClusterSocketKey } from './cluster-socket-state'

describe('createClusterSocketStateStore', () => {
  const clusterKey = getClusterSocketKey({ organizationId: 'org-1', clusterId: 'cluster-1' })

  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(new Date('2026-12-29T14:02:00Z'))
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('reads a cluster with no connection as not live and without a last frame', () => {
    const store = createClusterSocketStateStore()

    expect(store.getState(clusterKey)).toEqual({ isLive: false })
  })

  it('becomes live only at the first frame of a connection, not when it connects', () => {
    const store = createClusterSocketStateStore()

    const connection = store.connect(clusterKey)
    expect(store.getState(clusterKey)).toEqual({ isLive: false })

    connection.receiveFrame()
    expect(store.getState(clusterKey)).toEqual({ isLive: true, lastFrameAt: Date.now() })
  })

  it('moves the time of the last frame to each later frame', () => {
    const store = createClusterSocketStateStore()
    const connection = store.connect(clusterKey)
    connection.receiveFrame()
    const firstFrameAt = Date.now()

    jest.advanceTimersByTime(30_000)
    connection.receiveFrame()

    expect(store.getState(clusterKey)).toEqual({ isLive: true, lastFrameAt: firstFrameAt + 30_000 })
  })

  it('keeps the time of the last frame once the connection drops', () => {
    const store = createClusterSocketStateStore()
    const connection = store.connect(clusterKey)
    connection.receiveFrame()
    const frameAt = Date.now()

    jest.advanceTimersByTime(60_000)
    connection.disconnect()

    expect(store.getState(clusterKey)).toEqual({ isLive: false, lastFrameAt: frameAt })
  })

  it('stays not live after a drop until a new frame arrives', () => {
    const store = createClusterSocketStateStore()
    const connection = store.connect(clusterKey)
    connection.receiveFrame()
    connection.disconnect()

    jest.advanceTimersByTime(5_000)
    expect(store.getState(clusterKey).isLive).toBe(false)

    connection.receiveFrame()
    expect(store.getState(clusterKey)).toEqual({ isLive: true, lastFrameAt: Date.now() })
  })

  it('is not live once its only live connection leaves, and keeps the last frame time', () => {
    const store = createClusterSocketStateStore()
    const connection = store.connect(clusterKey)
    connection.receiveFrame()
    const frameAt = Date.now()

    connection.leave()

    expect(store.getState(clusterKey)).toEqual({ isLive: false, lastFrameAt: frameAt })
  })

  it('ignores the frames and closes of a connection that left', () => {
    const store = createClusterSocketStateStore()
    const connection = store.connect(clusterKey)
    connection.leave()

    connection.receiveFrame()
    expect(store.getState(clusterKey)).toEqual({ isLive: false })

    const otherConnection = store.connect(clusterKey)
    otherConnection.receiveFrame()
    connection.disconnect()
    expect(store.getState(clusterKey).isLive).toBe(true)
  })

  it('stays live while one of its connections is live, with the latest frame of any', () => {
    const store = createClusterSocketStateStore()
    const overview = store.connect(clusterKey)
    const workloads = store.connect(clusterKey)
    overview.receiveFrame()
    jest.advanceTimersByTime(10_000)
    workloads.receiveFrame()
    const latestFrameAt = Date.now()

    overview.disconnect()
    expect(store.getState(clusterKey)).toEqual({ isLive: true, lastFrameAt: latestFrameAt })

    overview.leave()
    expect(store.getState(clusterKey)).toEqual({ isLive: true, lastFrameAt: latestFrameAt })

    workloads.disconnect()
    expect(store.getState(clusterKey)).toEqual({ isLive: false, lastFrameAt: latestFrameAt })
  })

  it('keeps each cluster apart', () => {
    const store = createClusterSocketStateStore()
    const otherClusterKey = getClusterSocketKey({ organizationId: 'org-1', clusterId: 'cluster-2' })

    store.connect(clusterKey).receiveFrame()

    expect(store.getState(clusterKey).isLive).toBe(true)
    expect(store.getState(otherClusterKey)).toEqual({ isLive: false })
  })

  it('notifies its listeners only when the state changes, and returns the same state otherwise', () => {
    const store = createClusterSocketStateStore()
    const listener = jest.fn()
    const unsubscribe = store.subscribe(listener)
    const connection = store.connect(clusterKey)
    expect(listener).not.toHaveBeenCalled()

    connection.receiveFrame()
    expect(listener).toHaveBeenCalledTimes(1)
    const state = store.getState(clusterKey)

    connection.receiveFrame()
    expect(listener).toHaveBeenCalledTimes(1)
    expect(store.getState(clusterKey)).toBe(state)

    unsubscribe()
    connection.disconnect()
    expect(listener).toHaveBeenCalledTimes(1)
  })
})
