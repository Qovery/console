import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { Tooltip } from '@qovery/shared/ui'

interface OverflowTooltipProps {
  children: ReactNode
  labels: string[]
  className: string
  hasHiddenRoles?: boolean
}

export function OverflowTooltip({ children, labels, className, hasHiddenRoles = false }: OverflowTooltipProps) {
  const trigger = useRef<HTMLSpanElement>(null)
  const details = useRef<HTMLDivElement>(null)
  const [clipped, setClipped] = useState(false)
  const [open, setOpen] = useState(false)
  const enabled = hasHiddenRoles || clipped
  const labelKey = JSON.stringify(labels)

  useLayoutEffect(() => {
    const group = trigger.current
    if (hasHiddenRoles || !group) return
    const measure = () => {
      const elements = Array.from(group.querySelectorAll<HTMLElement>('.truncate'))
      const isClipped = elements.some((label) => label.scrollWidth > label.clientWidth)
      setClipped(isClipped)
      if (!isClipped) setOpen(false)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(group)
    return () => observer.disconnect()
  }, [labelKey, hasHiddenRoles])

  return (
    <Tooltip
      open={enabled && open}
      onOpenChange={(nextOpen) => {
        // Tabbing across the scrollable table can scroll the focused trigger into view.
        if (enabled && (nextOpen || !trigger.current?.matches(':focus-visible'))) setOpen(nextOpen)
      }}
      classNameContent="max-w-[min(20rem,calc(100vw-32px))]"
      content={
        <div
          ref={details}
          className="max-h-[min(50vh,var(--radix-tooltip-content-available-height))] overflow-y-auto [overflow-wrap:anywhere]"
        >
          <ul>
            {labels.map((label, index) => (
              <li key={index}>{label}</li>
            ))}
          </ul>
        </div>
      }
    >
      <span
        ref={trigger}
        className={className}
        tabIndex={enabled ? 0 : undefined}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false)
          const list = details.current
          if (!list || list.scrollHeight <= list.clientHeight) return
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            list.scrollTop += event.key === 'ArrowDown' ? 32 : -32
          }
        }}
      >
        {children}
      </span>
    </Tooltip>
  )
}
