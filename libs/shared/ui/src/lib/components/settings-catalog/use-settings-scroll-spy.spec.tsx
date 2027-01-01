import { useRef } from 'react'
import { act, render, renderWithProviders, screen } from '@qovery/shared/util-tests'
import { CLICK_SCROLL_TIMEOUT_MS, scrollParentOf, useSettingsScrollSpy } from './use-settings-scroll-spy'

const IDS = ['networking', 'security', 'other']
const HEADER_TOP = 45
const HEADER_HEIGHT = 45
// Sticky top + header height + the 1.5rem scroll gap (16px root font size in jsdom)
const LINE = HEADER_TOP + HEADER_HEIGHT + 24

class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = []
  readonly observed: Element[] = []

  constructor(
    readonly callback: IntersectionObserverCallback,
    readonly options: IntersectionObserverInit = {}
  ) {
    FakeIntersectionObserver.instances.push(this)
  }

  observe(element: Element) {
    this.observed.push(element)
  }

  disconnect() {
    FakeIntersectionObserver.instances = FakeIntersectionObserver.instances.filter((instance) => instance !== this)
  }

  unobserve() {
    return undefined
  }

  takeRecords() {
    return []
  }
}

function Harness() {
  const headerRef = useRef<HTMLDivElement>(null)
  const { currentId, setCurrentId } = useSettingsScrollSpy({ ids: IDS, headerRef })

  return (
    <div data-testid="scroller" style={{ overflowY: 'auto' }}>
      <div ref={headerRef} style={{ top: `${HEADER_TOP}px` }}>
        <output aria-label="Current tab">{currentId}</output>
        <button type="button" onClick={() => setCurrentId('other')}>
          Go to other
        </button>
      </div>
      {IDS.map((id) => (
        <section key={id} id={id} />
      ))}
    </div>
  )
}

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = []
  readonly observed: Element[] = []

  constructor(readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this)
  }

  observe(element: Element) {
    this.observed.push(element)
  }

  disconnect() {
    FakeResizeObserver.instances = FakeResizeObserver.instances.filter((instance) => instance !== this)
  }

  unobserve() {
    return undefined
  }
}

// The page draws the skeleton first: no categories and no header until the data loads.
function LateHeaderHarness({ loaded }: { loaded: boolean }) {
  const headerRef = useRef<HTMLDivElement>(null)
  const ids = loaded ? IDS : []
  useSettingsScrollSpy({ ids, headerRef })

  return (
    <div style={{ overflowY: 'auto' }}>
      {loaded && <div ref={headerRef} style={{ top: `${HEADER_TOP}px` }} />}
      {ids.map((id) => (
        <section key={id} id={id} />
      ))}
    </div>
  )
}

// The categories are drawn before the header, with the same ids.
function HeaderToggleHarness({ showHeader }: { showHeader: boolean }) {
  const headerRef = useRef<HTMLDivElement>(null)
  useSettingsScrollSpy({ ids: IDS, headerRef })

  return (
    <div style={{ overflowY: 'auto' }}>
      {showHeader && <div ref={headerRef} style={{ top: `${HEADER_TOP}px` }} />}
      {IDS.map((id) => (
        <section key={id} id={id} />
      ))}
    </div>
  )
}

function DocumentScrollHarness() {
  const headerRef = useRef<HTMLDivElement>(null)
  const { currentId, setCurrentId } = useSettingsScrollSpy({ ids: IDS, headerRef })

  return (
    <div>
      <div ref={headerRef} style={{ top: `${HEADER_TOP}px` }}>
        <output aria-label="Current tab">{currentId}</output>
        <button type="button" onClick={() => setCurrentId('other')}>
          Go to other
        </button>
      </div>
      {IDS.map((id) => (
        <section key={id} id={id} />
      ))}
    </div>
  )
}

function placeSections(tops: Record<string, number>, height = 300) {
  for (const id of IDS) {
    const top = tops[id]
    jest
      .spyOn(document.getElementById(id) as HTMLElement, 'getBoundingClientRect')
      .mockReturnValue({ top, bottom: top + height } as DOMRect)
  }
}

// The scroller is shorter than the jsdom viewport (768px), as the layout's scroll container under the navigation.
function setScroll(scrollTop: number, { clientHeight = 600, scrollHeight = 3000 } = {}) {
  const scroller = screen.getByTestId('scroller')
  for (const [property, value] of Object.entries({ scrollTop, clientHeight, scrollHeight })) {
    Object.defineProperty(scroller, property, { configurable: true, value })
  }
}

function reportIntersections() {
  act(() => {
    FakeIntersectionObserver.instances.forEach((instance) =>
      instance.callback([], instance as unknown as IntersectionObserver)
    )
  })
}

function currentTab() {
  return screen.getByLabelText('Current tab')
}

describe('useSettingsScrollSpy', () => {
  const realIntersectionObserver = window.IntersectionObserver

  beforeEach(() => {
    FakeIntersectionObserver.instances = []
    window.IntersectionObserver = FakeIntersectionObserver as unknown as typeof IntersectionObserver
    jest.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(HEADER_HEIGHT)
  })

  afterEach(() => {
    window.IntersectionObserver = realIntersectionObserver
    jest.useRealTimers()
    // `resetMocks` would leave a spied `addEventListener` as a no-op for the next tests.
    jest.restoreAllMocks()
  })

  it('observes the sections against the viewport, on a line under the sticky header', () => {
    renderWithProviders(<Harness />)

    const lineObserver = FakeIntersectionObserver.instances.find((instance) => instance.observed.length === IDS.length)
    expect(lineObserver?.options.root).toBeUndefined()
    expect(lineObserver?.options.rootMargin).toBe(`-${LINE}px 0px -${window.innerHeight - LINE - 1}px 0px`)
    expect(lineObserver?.observed.map(({ id }) => id)).toEqual(IDS)
  })

  it('makes the first tab current before the first category, even when the last one is in view', () => {
    renderWithProviders(<Harness />)
    setScroll(0)
    placeSections({ networking: 200, security: 340, other: 480 }, 100)

    reportIntersections()

    expect(currentTab()).toHaveTextContent('networking')
  })

  it('makes current the last category whose top passed the header', () => {
    renderWithProviders(<Harness />)
    setScroll(800)
    placeSections({ networking: -700, security: LINE - 10, other: 500 }, 600)

    reportIntersections()

    expect(currentTab()).toHaveTextContent('security')
  })

  it('makes the last tab current at the very bottom, even when its top has not reached the header', () => {
    renderWithProviders(<Harness />)
    setScroll(2400)
    placeSections({ networking: -900, security: -300, other: 400 }, 300)

    reportIntersections()

    expect(currentTab()).toHaveTextContent('other')
  })

  it('makes the last tab current when a scroll settles at the bottom of the scroll container', () => {
    renderWithProviders(<Harness />)
    setScroll(800)
    placeSections({ networking: -700, security: LINE - 10, other: 500 }, 600)
    reportIntersections()
    expect(currentTab()).toHaveTextContent('security')

    // The last 32px of a wheel scroll cross no observer threshold: only the container's scrollend reports them.
    setScroll(2400)
    placeSections({ networking: -900, security: -300, other: 400 }, 300)
    act(() => {
      screen.getByTestId('scroller').dispatchEvent(new Event('scrollend'))
    })

    expect(currentTab()).toHaveTextContent('other')
  })

  it('updates the current tab on the scroll container scroll events, once per frame, where scrollend is missing', () => {
    jest.useFakeTimers()
    renderWithProviders(<Harness />)
    setScroll(0)
    placeSections({ networking: 200, security: 600, other: 1000 })
    reportIntersections()
    expect(currentTab()).toHaveTextContent('networking')

    setScroll(800)
    placeSections({ networking: -700, security: LINE - 10, other: 500 }, 600)
    const scroller = screen.getByTestId('scroller')
    const requestAnimationFrame = jest.spyOn(window, 'requestAnimationFrame')
    // An update reads every section's position once.
    const readLastSection = jest.spyOn(document.getElementById('other') as HTMLElement, 'getBoundingClientRect')
    readLastSection.mockClear()
    act(() => {
      scroller.dispatchEvent(new Event('scroll'))
      scroller.dispatchEvent(new Event('scroll'))
    })
    expect(requestAnimationFrame).toHaveBeenCalledTimes(1)
    expect(currentTab()).toHaveTextContent('networking')

    act(() => {
      jest.advanceTimersByTime(16)
    })
    expect(currentTab()).toHaveTextContent('security')
    expect(readLastSection).toHaveBeenCalledTimes(1)
  })

  it('stops listening to the scroll container on unmount', () => {
    const { unmount } = renderWithProviders(<Harness />)
    const removeEventListener = jest.spyOn(screen.getByTestId('scroller'), 'removeEventListener')

    unmount()

    expect(removeEventListener.mock.calls.map(([type]) => type)).toEqual(
      expect.arrayContaining(['scroll', 'scrollend'])
    )
  })

  it('reads the bottom from the scroll container, not the viewport', () => {
    renderWithProviders(<Harness />)
    setScroll(800, { clientHeight: 400, scrollHeight: 2000 })
    placeSections({ networking: -700, security: LINE - 10, other: 500 }, 200)

    reportIntersections()

    expect(currentTab()).toHaveTextContent('security')
  })

  it('pauses during a click scroll until the scroll container fires scrollend', async () => {
    const { userEvent } = renderWithProviders(<Harness />)
    setScroll(0)
    placeSections({ networking: 200, security: 600, other: 1000 })

    await userEvent.click(screen.getByRole('button', { name: 'Go to other' }))
    reportIntersections()
    expect(currentTab()).toHaveTextContent('other')

    // userEvent has no scroll API: the browser fires scrollend once a smooth scroll settles.
    act(() => {
      screen.getByTestId('scroller').dispatchEvent(new Event('scrollend'))
    })
    reportIntersections()
    expect(currentTab()).toHaveTextContent('networking')
  })

  it('recomputes the current tab when the pause ends, for crossings reported during it', async () => {
    const { userEvent } = renderWithProviders(<Harness />)
    setScroll(800)
    placeSections({ networking: -700, security: LINE - 10, other: 500 }, 600)

    await userEvent.click(screen.getByRole('button', { name: 'Go to other' }))
    reportIntersections()
    expect(currentTab()).toHaveTextContent('other')

    act(() => {
      screen.getByTestId('scroller').dispatchEvent(new Event('scrollend'))
    })
    expect(currentTab()).toHaveTextContent('security')
  })

  it('resumes after a timeout when no scrollend comes', async () => {
    jest.useFakeTimers()
    const { userEvent } = renderWithProviders(<Harness />)
    setScroll(0)
    placeSections({ networking: 200, security: 600, other: 1000 })

    await userEvent.click(screen.getByRole('button', { name: 'Go to other' }))
    act(() => {
      jest.advanceTimersByTime(CLICK_SCROLL_TIMEOUT_MS - 1)
    })
    reportIntersections()
    expect(currentTab()).toHaveTextContent('other')

    act(() => {
      jest.advanceTimersByTime(1)
    })
    reportIntersections()
    expect(currentTab()).toHaveTextContent('networking')
  })

  it('never listens to window scroll events', () => {
    const addEventListener = jest.spyOn(window, 'addEventListener')

    renderWithProviders(<Harness />)

    expect(addEventListener.mock.calls.map(([type]) => type)).not.toContain('scroll')
  })

  describe('when the header mounts after a skeleton', () => {
    let realResizeObserver: typeof ResizeObserver

    beforeEach(() => {
      realResizeObserver = window.ResizeObserver
      FakeResizeObserver.instances = []
      window.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver
    })

    afterEach(() => {
      window.ResizeObserver = realResizeObserver
    })

    it('uses the new height of the header when it resizes', () => {
      // Plain render: renderWithProviders remounts on rerender and replaces ResizeObserver.
      const { rerender } = render(<LateHeaderHarness loaded={false} />)
      rerender(<LateHeaderHarness loaded />)

      const resizedHeight = 90
      jest.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(resizedHeight)
      act(() => {
        FakeResizeObserver.instances.forEach((instance) => instance.callback([], instance as unknown as ResizeObserver))
      })

      const line = HEADER_TOP + resizedHeight + 24
      const lineObserver = FakeIntersectionObserver.instances.find(
        (instance) => instance.observed.length === IDS.length
      )
      expect(lineObserver?.options.rootMargin).toBe(`-${line}px 0px -${window.innerHeight - line - 1}px 0px`)
    })

    it('measures a header that mounts after the categories, with the same ids', () => {
      const { rerender } = render(<HeaderToggleHarness showHeader={false} />)
      rerender(<HeaderToggleHarness showHeader />)

      const resizedHeight = 90
      jest.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(resizedHeight)
      act(() => {
        FakeResizeObserver.instances.forEach((instance) => instance.callback([], instance as unknown as ResizeObserver))
      })

      const line = HEADER_TOP + resizedHeight + 24
      const lineObserver = FakeIntersectionObserver.instances.find(
        (instance) => instance.observed.length === IDS.length
      )
      expect(lineObserver?.options.rootMargin).toBe(`-${line}px 0px -${window.innerHeight - line - 1}px 0px`)
    })
  })

  describe('when no container scrolls, the document does', () => {
    const root = document.documentElement

    function setDocumentScroll(scrollTop: number, { clientHeight = 600, scrollHeight = 3000 } = {}) {
      for (const [property, value] of Object.entries({ scrollTop, clientHeight, scrollHeight })) {
        Object.defineProperty(root, property, { configurable: true, value })
      }
    }

    function dispatchDocumentScrollend() {
      act(() => {
        document.dispatchEvent(new Event('scrollend'))
      })
    }

    beforeEach(() => {
      // jsdom has no `document.scrollingElement`.
      Object.defineProperty(document, 'scrollingElement', { configurable: true, value: root })
    })

    afterEach(() => {
      for (const property of ['scrollTop', 'clientHeight', 'scrollHeight']) {
        delete (root as unknown as Record<string, unknown>)[property]
      }
      delete (document as unknown as Record<string, unknown>)['scrollingElement']
    })

    it('listens to scroll and scrollend on the document, never on window', () => {
      const documentAddEventListener = jest.spyOn(document, 'addEventListener')
      const windowAddEventListener = jest.spyOn(window, 'addEventListener')

      renderWithProviders(<DocumentScrollHarness />)

      expect(documentAddEventListener.mock.calls.map(([type]) => type)).toEqual(
        expect.arrayContaining(['scroll', 'scrollend'])
      )
      const windowEvents = windowAddEventListener.mock.calls.map(([type]) => type)
      expect(windowEvents).not.toContain('scroll')
      expect(windowEvents).not.toContain('scrollend')
    })

    it('makes the last tab current when a document scroll settles at the bottom', () => {
      renderWithProviders(<DocumentScrollHarness />)
      setDocumentScroll(2400)
      placeSections({ networking: -900, security: -300, other: 400 }, 300)

      dispatchDocumentScrollend()

      expect(currentTab()).toHaveTextContent('other')
    })

    it('resumes on a document scrollend after a click scroll, then follows the scroll again', async () => {
      const { userEvent } = renderWithProviders(<DocumentScrollHarness />)
      setDocumentScroll(800)
      placeSections({ networking: -700, security: LINE - 10, other: 500 }, 600)

      await userEvent.click(screen.getByRole('button', { name: 'Go to other' }))
      reportIntersections()
      expect(currentTab()).toHaveTextContent('other')

      dispatchDocumentScrollend()
      expect(currentTab()).toHaveTextContent('security')

      setDocumentScroll(0)
      placeSections({ networking: 200, security: 600, other: 1000 })
      reportIntersections()
      expect(currentTab()).toHaveTextContent('networking')
    })
  })
})

describe('scrollParentOf', () => {
  it('finds the nearest ancestor that scrolls vertically', () => {
    render(
      <div data-testid="outer" style={{ overflowY: 'auto' }}>
        <div data-testid="inner" style={{ overflowY: 'scroll' }}>
          <div style={{ overflowX: 'auto' }}>
            <p>Row</p>
          </div>
        </div>
      </div>
    )

    expect(scrollParentOf(screen.getByText('Row'))).toBe(screen.getByTestId('inner'))
  })

  it('returns nothing when the page itself scrolls', () => {
    render(<p>Row</p>)

    expect(scrollParentOf(screen.getByText('Row'))).toBeUndefined()
    expect(scrollParentOf(null)).toBeUndefined()
  })
})
