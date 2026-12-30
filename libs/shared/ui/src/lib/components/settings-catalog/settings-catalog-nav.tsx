import { type MouseEvent, type ReactNode } from 'react'
import { Navbar } from '../navbar/navbar'

export interface NavItem {
  id: string
  label: ReactNode
  count: number
}

export interface NavProps {
  ariaLabel: string
  items: NavItem[]
  currentId?: string
  onItemClick?: (id: string, event: MouseEvent<HTMLAnchorElement>) => void
}

export function Nav({ ariaLabel, items, currentId, onItemClick }: NavProps) {
  return (
    <div className="border-b border-neutral">
      <Navbar.Root ariaLabel={ariaLabel} activeId={currentId} className="-mb-px">
        {items.map(({ id, label, count }) => (
          <Navbar.Item
            key={id}
            id={id}
            href={`#${id}`}
            aria-current="location"
            onClick={(event) => onItemClick?.(id, event)}
          >
            {label}
            <span className="sr-only">, </span>
            <span className="text-neutral-subtle">
              {count}
              <span className="sr-only">{count === 1 ? ' setting' : ' settings'}</span>
            </span>
          </Navbar.Item>
        ))}
      </Navbar.Root>
    </div>
  )
}
