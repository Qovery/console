// A smooth scroll sends its first `scroll` event within a frame or two: none by then means nothing moved.
export const SCROLL_START_WAIT_MS = 100
// Safari has no `scrollend`: a scroll counts as landed once its events stop for this long.
export const SCROLL_IDLE_MS = 150

/** Calls `onLand` once the scroll just started on `scroller` ends, or soon when nothing scrolls. Returns a cancel. */
export function whenScrollLands(scroller: HTMLElement | Document, onLand: () => void): () => void {
  let timer = setTimeout(land, SCROLL_START_WAIT_MS)
  function onScroll() {
    clearTimeout(timer)
    timer = setTimeout(land, SCROLL_IDLE_MS)
  }
  function stop() {
    clearTimeout(timer)
    scroller.removeEventListener('scroll', onScroll)
    scroller.removeEventListener('scrollend', land)
  }
  function land() {
    stop()
    onLand()
  }
  scroller.addEventListener('scroll', onScroll, { passive: true })
  scroller.addEventListener('scrollend', land)
  return stop
}
