import clsx from 'clsx'
import { type MouseEvent, type ReactNode } from 'react'
import { Navbar } from '../navbar/navbar'

export interface NavItem {
  id: string
  label: ReactNode
  count: number
  /** Still focusable and announced, but a click does nothing. */
  disabled?: boolean
}

export interface NavProps {
  ariaLabel: string
  items: NavItem[]
  currentId?: string
  onItemClick?: (id: string, event: MouseEvent<HTMLAnchorElement>) => void
  /** `'true'` when the tabs narrow the list rather than scroll to a section. */
  itemAriaCurrent?: 'location' | 'true'
}

export function Nav({ ariaLabel, items, currentId, onItemClick, itemAriaCurrent = 'location' }: NavProps) {
  return (
    <div className="border-b border-neutral">
      <Navbar.Root ariaLabel={ariaLabel} activeId={currentId} className="-mb-px">
        {items.map(({ id, label, count, disabled = false }) => (
          <Navbar.Item
            key={id}
            id={id}
            href={`#${id}`}
            aria-current={itemAriaCurrent}
            aria-disabled={disabled || undefined}
            className={clsx(disabled && 'cursor-default text-neutral-disabled hover:text-neutral-disabled')}
            onClick={(event) => {
              if (disabled) {
                event.preventDefault()
                return
              }
              onItemClick?.(id, event)
            }}
          >
            {label}
            <span className="sr-only">, </span>
            <span className={disabled ? undefined : 'text-neutral-subtle'}>
              {count}
              <span className="sr-only">{count === 1 ? ' setting' : ' settings'}</span>
            </span>
          </Navbar.Item>
        ))}
      </Navbar.Root>
    </div>
  )
}
