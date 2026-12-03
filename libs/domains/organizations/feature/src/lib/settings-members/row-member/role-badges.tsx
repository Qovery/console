import { useLayoutEffect, useRef, useState } from 'react'
import { Badge } from '@qovery/shared/ui'
import { type getMemberRoles } from '../member-roles'
import { OverflowTooltip } from '../overflow-tooltip'

const MAX_VISIBLE = 3
const badgeClass = 'whitespace-nowrap text-[11px] font-medium'

export function RoleBadges({ roles }: { roles: ReturnType<typeof getMemberRoles> }) {
  const container = useRef<HTMLDivElement>(null)
  const measurements = useRef<HTMLSpanElement>(null)
  const [capacity, setCapacity] = useState(MAX_VISIBLE)
  const candidates = roles.slice(0, MAX_VISIBLE)
  const visible = candidates.slice(0, capacity)
  const hidden = roles.length - visible.length

  useLayoutEffect(() => {
    const cell = container.current
    const probes = measurements.current
    if (!cell || !probes || roles.length < 2) return
    const measure = () => {
      const width = cell.getBoundingClientRect().width
      if (!width) return
      const gap = parseFloat(getComputedStyle(probes).columnGap)
      let used = 0
      let fits = 1
      for (let i = 0; i < probes.children.length; i += 2) {
        const count = i / 2 + 1
        used += probes.children[i].getBoundingClientRect().width + (i ? gap : 0)
        const counter = count < roles.length ? gap + probes.children[i + 1].getBoundingClientRect().width : 0
        if (used + counter <= width) fits = count
      }
      setCapacity(fits)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(cell)
    observer.observe(probes)
    return () => observer.disconnect()
  }, [roles])

  return (
    <div ref={container} className="relative">
      {roles.length > 1 && (
        <span aria-hidden="true" className="pointer-events-none invisible absolute inset-0 overflow-hidden">
          <span ref={measurements} className="flex w-max gap-1">
            {candidates.flatMap((role, index) =>
              [role.name, '+' + (roles.length - index - 1)].map((label, part) => (
                <Badge
                  key={index + '-' + part}
                  size="sm"
                  variant="surface"
                  data-label={label}
                  className={badgeClass + ' before:content-[attr(data-label)]'}
                />
              ))
            )}
          </span>
        </span>
      )}
      <OverflowTooltip
        hasHiddenRoles={hidden > 0}
        className="flex w-fit max-w-full items-center gap-1"
        labels={roles.map((role) => role.name)}
      >
        {visible.map((role) => (
          <Badge key={role.id || role.name} size="sm" variant="surface" className={badgeClass + ' min-w-0 shrink'}>
            <span className="truncate">{role.name}</span>
          </Badge>
        ))}
        {hidden > 0 && (
          <Badge size="sm" variant="surface" className={badgeClass}>
            +{hidden}
          </Badge>
        )}
      </OverflowTooltip>
    </div>
  )
}
