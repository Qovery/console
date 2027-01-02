import clsx from 'clsx'
import { useEffect, useRef } from 'react'
import { Badge } from '@qovery/shared/ui'

export interface NumberOptionRowProps {
  id: string
  title: string
  explanation?: string
  value?: string
  badges: string[]
  active: boolean
  onActivate: () => void
  onPick: () => void
}

export function NumberOptionRow({
  id,
  title,
  explanation,
  value,
  badges,
  active,
  onActivate,
  onPick,
}: NumberOptionRowProps) {
  const rowRef = useRef<HTMLLIElement>(null)

  useEffect(() => {
    if (active) rowRef.current?.scrollIntoView({ block: 'nearest' })
  }, [active])

  return (
    <li
      ref={rowRef}
      id={id}
      role="option"
      aria-selected={active}
      className={clsx('flex cursor-pointer items-start gap-3 px-3 py-2', active && 'bg-surface-brand-component')}
      onMouseDown={(event) => event.preventDefault()}
      onMouseMove={() => {
        if (!active) onActivate()
      }}
      onClick={onPick}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={clsx('text-sm font-medium', active ? 'text-brand' : 'text-neutral')}>{title}</span>
          {badges.map((badge) => (
            <Badge key={badge} size="sm" variant="surface" color="neutral" className="font-medium">
              {badge}
            </Badge>
          ))}
        </div>
        {explanation && <p className="text-ssm text-neutral-subtle">{explanation}</p>}
      </div>
      {value && <span className="max-w-[45%] shrink-0 break-all font-code text-ssm text-neutral-subtle">{value}</span>}
    </li>
  )
}
