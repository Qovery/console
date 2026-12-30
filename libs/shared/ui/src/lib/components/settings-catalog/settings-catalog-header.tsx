import { type ReactNode, forwardRef, useCallback, useLayoutEffect, useRef } from 'react'

export interface HeaderProps {
  children: ReactNode
}

const HEADER_HEIGHT_VARIABLE = '--header-h'

export const Header = forwardRef<HTMLDivElement, HeaderProps>(function Header({ children }, forwardedRef) {
  const headerRef = useRef<HTMLDivElement | null>(null)

  const setRefs = useCallback(
    (node: HTMLDivElement | null) => {
      headerRef.current = node
      if (typeof forwardedRef === 'function') {
        forwardedRef(node)
      } else if (forwardedRef) {
        forwardedRef.current = node
      }
    },
    [forwardedRef]
  )

  // The categories are the header's siblings: their scroll margin reads the variable from the shared parent.
  useLayoutEffect(() => {
    const header = headerRef.current
    const parent = header?.parentElement
    if (!header || !parent) return

    const previousValue = parent.style.getPropertyValue(HEADER_HEIGHT_VARIABLE)
    const previousPriority = parent.style.getPropertyPriority(HEADER_HEIGHT_VARIABLE)
    const writeHeight = () => parent.style.setProperty(HEADER_HEIGHT_VARIABLE, `${header.offsetHeight}px`)
    writeHeight()
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(writeHeight)
    observer?.observe(header)

    return () => {
      observer?.disconnect()
      if (previousValue) {
        parent.style.setProperty(HEADER_HEIGHT_VARIABLE, previousValue, previousPriority)
      } else {
        parent.style.removeProperty(HEADER_HEIGHT_VARIABLE)
      }
    }
  }, [])

  return (
    <div ref={setRefs} className="sticky top-[calc(2.75rem+1px)] z-header bg-background">
      {children}
    </div>
  )
})
