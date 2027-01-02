import { useLayoutEffect } from 'react'
import { act, renderHook } from '@qovery/shared/util-tests'
import {
  SEARCH_PAUSE_MS,
  type UseSettingsSearchSessionProps,
  isSettingsSearch,
  useSettingsSearchSession,
} from './use-settings-search-session'

function setup(overrides: Partial<UseSettingsSearchSessionProps> = {}) {
  const scroller = document.createElement('div')
  scroller.style.overflowY = 'auto'
  scroller.dataset.searchSessionScroller = ''
  const container = document.createElement('div')
  const results = document.createElement('div')
  scroller.append(container, results)
  document.body.append(scroller)
  let scrollTop = 0
  Object.defineProperty(scroller, 'scrollTop', {
    configurable: true,
    get: () => scrollTop,
    set: (value: number) => {
      scrollTop = value
    },
  })
  results.scrollIntoView = jest.fn()
  const onQueryChange = jest.fn()
  const props: UseSettingsSearchSessionProps = {
    query: undefined,
    hash: '',
    onQueryChange,
    containerRef: { current: container },
    resultsRef: { current: results },
    ...overrides,
  }
  const hook = renderHook((current: UseSettingsSearchSessionProps) => useSettingsSearchSession(current), {
    initialProps: props,
  })
  return {
    ...hook,
    props,
    onQueryChange,
    results,
    scrollTo: (value: number) => {
      scrollTop = value
    },
    scrollTop: () => scrollTop,
  }
}

describe('isSettingsSearch', () => {
  it.each([
    ['a word', 'timeout', true],
    ['a key', 'load_balancer.size', true],
    ['nothing', undefined, false],
    ['an empty text', '', false],
    ['spaces', '   ', false],
    ['separators', ' .-_/@#& ', false],
  ])('is %p for %s', (_, value, expected) => {
    expect(isSettingsSearch(value)).toBe(expected)
  })
})

describe('useSettingsSearchSession', () => {
  afterEach(() => {
    jest.useRealTimers()
    document.querySelectorAll('[data-search-session-scroller]').forEach((scroller) => scroller.remove())
  })

  it('starts from the search in the URL', () => {
    const { result } = setup({ query: '504' })

    expect(result.current.value).toBe('504')
    expect(result.current.searching).toBe(true)
    expect(result.current.settled).toBe(true)
  })

  it('is no search for a blank search in the URL', () => {
    const { result } = setup({ query: '  ' })

    expect(result.current.value).toBe('  ')
    expect(result.current.searching).toBe(false)
  })

  it('pushes the first character, replaces the next ones, and drops the search when cleared', () => {
    const { result, onQueryChange } = setup({ hash: 'traffic' })

    act(() => result.current.onValueChange('t'))
    act(() => result.current.onValueChange('ti'))
    act(() => result.current.clearSearch())

    expect(onQueryChange.mock.calls.map(([change]) => change)).toEqual([
      { query: 't', replace: false, hash: undefined },
      { query: 'ti', replace: true, hash: true },
      { query: undefined, replace: true, hash: 'traffic' },
    ])
    expect(result.current.value).toBe('')
  })

  it('writes no search for a blank value', () => {
    const { result, onQueryChange } = setup()

    act(() => result.current.onValueChange('  '))

    expect(onQueryChange).not.toHaveBeenCalled()
    expect(result.current.value).toBe('  ')
    expect(result.current.searching).toBe(false)
  })

  it('keeps what is typed when its own writes land late', () => {
    const { result, rerender, props } = setup()

    act(() => result.current.onValueChange('r'))
    act(() => result.current.onValueChange('re'))
    act(() => result.current.onValueChange('ret'))
    rerender({ ...props, query: 'r' })
    rerender({ ...props, query: 're' })

    expect(result.current.value).toBe('ret')
  })

  it('follows a search changed by Back or Forward', () => {
    const { result, rerender, props } = setup()
    act(() => result.current.onValueChange('r'))
    rerender({ ...props, query: 'r' })

    rerender({ ...props, query: 'isolation' })
    expect(result.current.value).toBe('isolation')

    rerender({ ...props, query: undefined })
    expect(result.current.value).toBe('')
    expect(result.current.searching).toBe(false)
  })

  it('follows Back in the same render as the URL, so no commit holds a search the URL dropped', () => {
    const commits: [string | undefined, boolean][] = []
    const props: UseSettingsSearchSessionProps = {
      query: undefined,
      hash: 'traffic',
      onQueryChange: jest.fn(),
      containerRef: { current: null },
      resultsRef: { current: null },
    }
    const { result, rerender } = renderHook(
      (current: UseSettingsSearchSessionProps) => {
        const session = useSettingsSearchSession(current)
        useLayoutEffect(() => {
          commits.push([current.query, session.searching])
        })
        return session
      },
      { initialProps: props }
    )
    act(() => result.current.onValueChange('r'))
    rerender({ ...props, query: 'r', hash: '' })
    commits.length = 0

    rerender({ ...props, query: undefined, hash: 'traffic' })
    rerender({ ...props, query: 'isolation', hash: '' })

    expect(commits).toEqual([
      [undefined, false],
      ['isolation', true],
    ])
  })

  it('writes back the hash from before a search that Forward entered, once it is cleared', () => {
    const { result, rerender, props, onQueryChange } = setup({ hash: 'traffic' })

    rerender({ ...props, query: 'isolation', hash: '' })
    act(() => result.current.clearSearch())

    expect(onQueryChange).toHaveBeenCalledWith({ query: undefined, replace: true, hash: 'traffic' })
  })

  it('writes back the hash of a link that opens on a search, once it is cleared', () => {
    const { result, onQueryChange, scrollTo, scrollTop } = setup({ query: 'isolation', hash: 'traffic' })
    scrollTo(120)

    act(() => result.current.clearSearch())

    expect(onQueryChange).toHaveBeenCalledWith({ query: undefined, replace: true, hash: 'traffic' })
    expect(scrollTop()).toBe(120)
  })

  it('leaves the scroll position alone when Back leaves a search Forward entered', () => {
    const { rerender, props, scrollTo, scrollTop } = setup()
    rerender({ ...props, query: 'isolation' })
    scrollTo(120)

    rerender({ ...props, query: undefined })

    expect(scrollTop()).toBe(120)
  })

  it('settles once typing pauses, and brings the results into view', () => {
    jest.useFakeTimers()
    const { result, results } = setup()

    act(() => result.current.onValueChange('time'))
    expect(result.current.settled).toBe(false)
    act(() => jest.advanceTimersByTime(SEARCH_PAUSE_MS - 1))
    act(() => result.current.onValueChange('timeout'))
    act(() => jest.advanceTimersByTime(SEARCH_PAUSE_MS - 1))
    expect(result.current.settled).toBe(false)
    expect(results.scrollIntoView).not.toHaveBeenCalled()

    act(() => jest.advanceTimersByTime(1))

    expect(result.current.settled).toBe(true)
    expect(results.scrollIntoView).toHaveBeenCalledTimes(1)
    expect(results.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'start' }))
  })

  it('brings nothing into view once a cleared search pauses', () => {
    jest.useFakeTimers()
    const { result, results } = setup({ query: 'timeout' })

    act(() => result.current.clearSearch())
    act(() => jest.advanceTimersByTime(SEARCH_PAUSE_MS))

    expect(results.scrollIntoView).not.toHaveBeenCalled()
  })

  it('restores the scroll position of the scroll parent once the search is cleared', () => {
    const { result, scrollTo, scrollTop } = setup()
    scrollTo(640)

    act(() => result.current.onValueChange('timeout'))
    scrollTo(0)
    act(() => result.current.clearSearch())

    expect(scrollTop()).toBe(640)
  })

  it('restores the scroll position when Back leaves the search', () => {
    const { result, rerender, props, scrollTo, scrollTop } = setup()
    scrollTo(300)
    act(() => result.current.onValueChange('t'))
    rerender({ ...props, query: 't' })
    scrollTo(0)

    rerender({ ...props, query: undefined })

    expect(scrollTop()).toBe(300)
  })
})
