import { type HashScrollingRouter, afterRouterHashScroll } from './after-router-hash-scroll'

const LINK = '/settings?q=timeout#traffic'

function fakeRouter(resolvedHref?: string) {
  const listeners = new Set<(event: { toLocation: { href: string } }) => void>()
  const steps: string[] = []
  const router: HashScrollingRouter = {
    state: {
      location: { href: LINK },
      resolvedLocation: resolvedHref ? { href: resolvedHref } : undefined,
    },
    subscribe: (_, listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
  // What the router's Transitioner does once the location resolves: emit, then scroll to the hash.
  const resolve = (href = LINK) => {
    listeners.forEach((listener) => listener({ toLocation: { href } }))
    steps.push('router hash scroll')
  }
  return { router, resolve, steps, listenerCount: () => listeners.size }
}

const flushMicrotasks = () => new Promise<void>((done) => setTimeout(done))

describe('afterRouterHashScroll', () => {
  it('runs after the hash scroll of the location the router is loading, once', async () => {
    const { router, resolve, steps, listenerCount } = fakeRouter()

    afterRouterHashScroll(router, () => steps.push('run'))
    expect(steps).toEqual([])

    resolve()
    await flushMicrotasks()
    resolve()
    await flushMicrotasks()

    expect(steps).toEqual(['router hash scroll', 'run', 'router hash scroll'])
    expect(listenerCount()).toBe(0)
  })

  it('runs nothing when the router has already resolved the location', async () => {
    const { router, resolve, steps, listenerCount } = fakeRouter(LINK)

    afterRouterHashScroll(router, () => steps.push('run'))
    expect(listenerCount()).toBe(0)

    resolve()
    await flushMicrotasks()

    expect(steps).toEqual(['router hash scroll'])
  })

  it('runs nothing and stops listening when another location resolves first', async () => {
    const { router, resolve, steps, listenerCount } = fakeRouter()

    afterRouterHashScroll(router, () => steps.push('run'))
    resolve('/settings?q=retries')
    await flushMicrotasks()
    resolve()
    await flushMicrotasks()

    expect(steps).toEqual(['router hash scroll', 'router hash scroll'])
    expect(listenerCount()).toBe(0)
  })

  it('runs nothing once cancelled, before or right after the router resolves', async () => {
    const before = fakeRouter()
    afterRouterHashScroll(before.router, () => before.steps.push('run'))()
    before.resolve()

    const after = fakeRouter()
    const cancel = afterRouterHashScroll(after.router, () => after.steps.push('run'))
    after.resolve()
    cancel()
    await flushMicrotasks()

    expect(before.steps).toEqual(['router hash scroll'])
    expect(after.steps).toEqual(['router hash scroll'])
  })
})
