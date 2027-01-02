import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { parseSettingsQuery, scrollToElement } from '@qovery/shared/util-js'
import { scrollParentOf } from './use-settings-scroll-spy'

export const SEARCH_PAUSE_MS = 500

export interface SettingsSearchUrlChange {
  /** `undefined` drops the search from the URL. */
  query: string | undefined
  /** `false` only for the first character of a search session, which adds a history entry. */
  replace: boolean
  /** `true` keeps the hash, `undefined` drops it, a string writes it back. */
  hash: string | true | undefined
}

export interface UseSettingsSearchSessionProps {
  /** The search read from the URL. */
  query: string | undefined
  /** The URL's hash, without `#`: saved when a search starts and written back when it is cleared. */
  hash: string
  onQueryChange: (change: SettingsSearchUrlChange) => void
  /** Its scroll parent's position is saved when a search starts and restored when it is cleared. */
  containerRef: RefObject<HTMLElement | null>
  /** Scrolled into view once typing pauses. */
  resultsRef: RefObject<HTMLElement | null>
}

export interface UseSettingsSearchSessionResult {
  /** What the field holds. */
  value: string
  onValueChange: (value: string) => void
  /** `false` for a blank value: empty, spaces or separators only. */
  searching: boolean
  /** `true` once typing has paused on the current value. */
  settled: boolean
  clearSearch: () => void
}

interface SavedPlace {
  /** Unknown for a search entered by a link, Back or Forward: the results replace the page before it can be read. */
  scrollTop?: number
  hash: string
}

export function isSettingsSearch(value: string | undefined): boolean {
  if (value === undefined) return false
  const { keyToken, terms } = parseSettingsQuery(value)
  return keyToken !== undefined || terms.length > 0
}

function scrollerOf(element: HTMLElement | null): Element | undefined {
  return scrollParentOf(element) ?? document.scrollingElement ?? undefined
}

export function useSettingsSearchSession({
  query,
  hash,
  onQueryChange,
  containerRef,
  resultsRef,
}: UseSettingsSearchSessionProps): UseSettingsSearchSessionResult {
  const [value, setValue] = useState(query ?? '')
  const [settledValue, setSettledValue] = useState(value)
  const [seenQuery, setSeenQuery] = useState(query)
  // The search the URL holds once every write sent lands.
  const urlQueryRef = useRef(query)
  // Writes sent to the router and not read back yet: they land in order, after a delay.
  const pendingRef = useRef<(string | undefined)[]>([])
  const savedRef = useRef<SavedPlace | undefined>(isSettingsSearch(query) ? { hash } : undefined)
  const pauseRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const latestRef = useRef({ value, hash })
  const isOwnWrite = (next: string | undefined) => pendingRef.current.includes(next) || next === urlQueryRef.current

  // Back and Forward change the URL without the field: it follows in the same render, so a search and the hash the
  // browser restored are never read one commit apart. The DOM is read after the commit, in the effects below.
  if (query !== seenQuery) {
    setSeenQuery(query)
    if (!isOwnWrite(query)) {
      const next = query ?? ''
      setValue(next)
      setSettledValue(next)
    }
  }
  const searching = isSettingsSearch(value)

  // The bookkeeping of the URL change the render above followed, or of a write of ours that landed. Before the
  // effect below, so `latestRef` still holds the previous commit's value and hash.
  useLayoutEffect(() => {
    const pending = pendingRef.current
    const landed = pending.indexOf(query)
    if (landed >= 0) {
      pending.splice(0, landed + 1)
      return
    }
    if (query === urlQueryRef.current) return
    pending.length = 0
    urlQueryRef.current = query
    clearTimeout(pauseRef.current)
    if (isSettingsSearch(query) && !isSettingsSearch(latestRef.current.value)) {
      savedRef.current = { hash: latestRef.current.hash }
    }
  }, [query])

  useLayoutEffect(() => {
    latestRef.current = { value, hash }
  })

  useEffect(() => () => clearTimeout(pauseRef.current), [])

  const moveTo = (next: string) => {
    const wasSearching = isSettingsSearch(latestRef.current.value)
    const isSearching = isSettingsSearch(next)
    if (!wasSearching && isSearching) {
      savedRef.current = { scrollTop: scrollerOf(containerRef.current)?.scrollTop ?? 0, hash: latestRef.current.hash }
    }
    latestRef.current = { ...latestRef.current, value: next }
    setValue(next)
  }

  const onValueChange = (next: string) => {
    moveTo(next)
    const nextQuery = isSettingsSearch(next) ? next : undefined
    if (nextQuery !== urlQueryRef.current) {
      const starts = !isSettingsSearch(urlQueryRef.current)
      const nextHash = starts ? undefined : nextQuery === undefined ? savedRef.current?.hash || undefined : true
      pendingRef.current.push(nextQuery)
      urlQueryRef.current = nextQuery
      onQueryChange({ query: nextQuery, replace: !starts, hash: nextHash })
    }
    clearTimeout(pauseRef.current)
    pauseRef.current = setTimeout(() => {
      setSettledValue(next)
      if (isSettingsSearch(next)) scrollToElement(resultsRef.current, 'start')
    }, SEARCH_PAUSE_MS)
  }

  // After the commit that shows every setting again, so the position exists: on Clear, and on Back out of a search.
  const wasSearchingRef = useRef(searching)
  useLayoutEffect(() => {
    const wasSearching = wasSearchingRef.current
    wasSearchingRef.current = searching
    if (!wasSearching || searching) return
    const saved = savedRef.current
    savedRef.current = undefined
    const scroller = scrollerOf(containerRef.current)
    if (scroller && saved?.scrollTop !== undefined) scroller.scrollTop = saved.scrollTop
  }, [searching, containerRef])

  return {
    value,
    onValueChange,
    searching,
    settled: settledValue === value,
    clearSearch: () => onValueChange(''),
  }
}
