import { SCROLL_IDLE_MS, SCROLL_START_WAIT_MS, whenScrollLands } from './when-scroll-lands'

describe('whenScrollLands', () => {
  let scroller: HTMLElement
  const onLand = jest.fn()

  beforeEach(() => {
    jest.useFakeTimers()
    scroller = document.createElement('div')
    onLand.mockReset()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('lands soon when nothing scrolls', () => {
    whenScrollLands(scroller, onLand)

    jest.advanceTimersByTime(SCROLL_START_WAIT_MS - 1)
    expect(onLand).not.toHaveBeenCalled()
    jest.advanceTimersByTime(1)
    expect(onLand).toHaveBeenCalledTimes(1)
  })

  it('waits for the end of a scroll that started', () => {
    whenScrollLands(scroller, onLand)

    scroller.dispatchEvent(new Event('scroll'))
    jest.advanceTimersByTime(SCROLL_START_WAIT_MS)
    scroller.dispatchEvent(new Event('scroll'))
    expect(onLand).not.toHaveBeenCalled()

    scroller.dispatchEvent(new Event('scrollend'))
    expect(onLand).toHaveBeenCalledTimes(1)
    jest.advanceTimersByTime(SCROLL_IDLE_MS)
    expect(onLand).toHaveBeenCalledTimes(1)
  })

  it('lands once the scroll events stop, without `scrollend`', () => {
    whenScrollLands(scroller, onLand)

    scroller.dispatchEvent(new Event('scroll'))
    jest.advanceTimersByTime(SCROLL_IDLE_MS - 1)
    scroller.dispatchEvent(new Event('scroll'))
    jest.advanceTimersByTime(SCROLL_IDLE_MS - 1)
    expect(onLand).not.toHaveBeenCalled()

    jest.advanceTimersByTime(1)
    expect(onLand).toHaveBeenCalledTimes(1)
  })

  it('never lands once cancelled', () => {
    const cancel = whenScrollLands(scroller, onLand)

    cancel()
    scroller.dispatchEvent(new Event('scrollend'))
    jest.advanceTimersByTime(SCROLL_START_WAIT_MS)

    expect(onLand).not.toHaveBeenCalled()
  })
})
