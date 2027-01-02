export interface HashScrollingRouter {
  state: { location: { href: string }; resolvedLocation?: { href: string } }
  subscribe: (eventType: 'onResolved', listener: (event: { toLocation: { href: string } }) => void) => () => void
}

// Runs `run` once, after the router's hash scroll for the location it is still loading; nothing if it resolved it,
// or if another location resolves first.
export function afterRouterHashScroll(router: HashScrollingRouter, run: () => void): () => void {
  const { location, resolvedLocation } = router.state
  if (resolvedLocation?.href === location.href) return () => undefined
  let cancelled = false
  // The router scrolls to the hash right after it emits `onResolved`, in the same layout effect.
  const unsubscribe = router.subscribe('onResolved', ({ toLocation }) => {
    unsubscribe()
    if (toLocation.href !== location.href) return
    queueMicrotask(() => {
      if (!cancelled) run()
    })
  })
  return () => {
    cancelled = true
    unsubscribe()
  }
}
