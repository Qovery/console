import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'

// Safari has no `scrollend`: the spy resumes after this delay instead.
export const CLICK_SCROLL_TIMEOUT_MS = 1000

// Same 1.5rem as the categories' scroll margin, so a category scrolled to by a click or a deep link counts as passed.
const SCROLL_GAP_REM = 1.5

export interface UseSettingsScrollSpyProps {
  ids: string[]
  headerRef: RefObject<HTMLElement | null>
}

export interface UseSettingsScrollSpyResult {
  currentId: string | undefined
  /** Marks a tab current after a click and pauses the spy until the scroll it starts ends. */
  setCurrentId: (id: string) => void
}

function remInPx() {
  return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
}

export function scrollParentOf(element: HTMLElement | null): HTMLElement | undefined {
  for (let node = element?.parentElement; node; node = node.parentElement) {
    if (/(auto|scroll|overlay)/.test(getComputedStyle(node).overflowY)) return node
  }
  return undefined
}

function headerBottomWhenStuck(header: HTMLElement | null) {
  if (!header) return 0
  return (parseFloat(getComputedStyle(header).top) || 0) + header.offsetHeight
}

function isScrolledToBottom(scroller: Element | null) {
  if (!scroller || scroller.scrollTop <= 0) return false
  return scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1
}

function findCurrentId(sections: HTMLElement[], line: number, scroller: Element | null) {
  if (isScrolledToBottom(scroller)) return sections[sections.length - 1].id

  let currentId = sections[0].id
  for (const section of sections) {
    if (section.getBoundingClientRect().top <= line) currentId = section.id
  }
  return currentId
}

export function useSettingsScrollSpy({ ids, headerRef }: UseSettingsScrollSpyProps): UseSettingsScrollSpyResult {
  const [spiedId, setSpiedId] = useState<string | undefined>(undefined)
  const [headerHeight, setHeaderHeight] = useState(0)
  const [viewportHeight, setViewportHeight] = useState(() => window.innerHeight)
  const pausedRef = useRef(false)
  const resumeRef = useRef<(() => void) | undefined>(undefined)
  const updateRef = useRef<(() => void) | undefined>(undefined)
  const observedHeaderRef = useRef<HTMLElement | null>(null)
  const headerObserverRef = useRef<ResizeObserver | undefined>(undefined)
  const idsKey = ids.join('\n')

  // A ref assignment re-runs no effect: each render checks whether the header element changed.
  useEffect(() => {
    const header = headerRef.current
    if (header === observedHeaderRef.current) return
    headerObserverRef.current?.disconnect()
    headerObserverRef.current = undefined
    observedHeaderRef.current = header
    if (!header) return
    setHeaderHeight(header.offsetHeight)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setHeaderHeight(header.offsetHeight))
    observer.observe(header)
    headerObserverRef.current = observer
  })

  useEffect(
    () => () => {
      headerObserverRef.current?.disconnect()
      headerObserverRef.current = undefined
      observedHeaderRef.current = null
    },
    []
  )

  useEffect(() => {
    const onResize = () => setViewportHeight(window.innerHeight)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    const sections = idsKey
      .split('\n')
      .map((id) => document.getElementById(id))
      .filter((section): section is HTMLElement => section !== null)
    if (sections.length === 0 || typeof IntersectionObserver === 'undefined') return

    const line = headerBottomWhenStuck(headerRef.current) + SCROLL_GAP_REM * remInPx()
    const scrollParent = scrollParentOf(sections[0])
    const scroller = scrollParent ?? document.scrollingElement
    const scrollTarget: HTMLElement | Document = scrollParent ?? document
    const update = () => {
      if (!pausedRef.current) setSpiedId(findCurrentId(sections, line, scroller))
    }
    updateRef.current = update

    const lineObserver = new IntersectionObserver(update, {
      rootMargin: `-${line}px 0px -${Math.max(0, viewportHeight - line - 1)}px 0px`,
    })
    sections.forEach((section) => lineObserver.observe(section))

    // The bottom crosses no observer threshold, so the end of a scroll is read from the container itself.
    let frame: number | undefined
    const onScroll = () => {
      if (frame !== undefined) return
      frame = requestAnimationFrame(() => {
        frame = undefined
        update()
      })
    }
    scrollTarget.addEventListener('scrollend', update)
    // Safari has no `scrollend`.
    scrollTarget.addEventListener('scroll', onScroll, { passive: true })

    return () => {
      lineObserver.disconnect()
      scrollTarget.removeEventListener('scrollend', update)
      scrollTarget.removeEventListener('scroll', onScroll)
      if (frame !== undefined) cancelAnimationFrame(frame)
      if (updateRef.current === update) updateRef.current = undefined
    }
  }, [idsKey, headerRef, headerHeight, viewportHeight])

  useEffect(() => () => resumeRef.current?.(), [])

  const setCurrentId = useCallback((id: string) => {
    resumeRef.current?.()
    setSpiedId(id)
    pausedRef.current = true

    const scroller: HTMLElement | Document = scrollParentOf(document.getElementById(id)) ?? document
    const stopListening = () => {
      scroller.removeEventListener('scrollend', resume)
      clearTimeout(timeout)
      resumeRef.current = undefined
    }
    // Crossings reported during the pause were dropped: recompute once it ends.
    const resume = () => {
      stopListening()
      pausedRef.current = false
      updateRef.current?.()
    }
    scroller.addEventListener('scrollend', resume)
    const timeout = setTimeout(resume, CLICK_SCROLL_TIMEOUT_MS)
    resumeRef.current = stopListening
  }, [])

  const currentId = spiedId !== undefined && ids.includes(spiedId) ? spiedId : ids[0]

  return { currentId, setCurrentId }
}
