import { type ReactNode } from 'react'
import { twMerge } from '@qovery/shared/util-js'

export interface OrganizationDomainRouteItemProps {
  // The paths the service serves on this domain.
  paths: string[]
  // `project/environment/service`
  service: string
  // The ports of those paths, `null` for a path without one. Left out to hide the ports.
  ports?: (number | null)[]
  removed?: boolean
  error?: string
  actions?: ReactNode
}

export function OrganizationDomainRouteItem({
  paths,
  service,
  ports,
  removed = false,
  error,
  actions,
}: OrganizationDomainRouteItemProps) {
  const uniquePorts = ports ? [...new Set(ports)] : undefined
  return (
    <li className="border-b border-neutral px-4 py-3 text-ssm last:border-b-0">
      <div className="flex items-center justify-between gap-3">
        <div className={twMerge('min-w-0', removed && 'opacity-50')}>
          {/* Every path stays readable before the domain is removed from the service: long lists wrap. */}
          <p className={twMerge('break-words font-medium text-neutral', removed && 'line-through')}>
            {paths.join(', ')}
          </p>
          <p className="mt-1 flex flex-wrap gap-x-2 text-neutral-subtle">
            <span className="min-w-0 truncate">Service: {service}</span>
            {uniquePorts ? (
              <span className="break-words">
                {uniquePorts.length > 1
                  ? // Paths on different ports: say which path goes to which port.
                    `Ports: ${paths.map((path, index) => `${path} → ${ports?.[index] ?? 'none'}`).join(', ')}`
                  : `Port: ${uniquePorts[0] ?? 'none'}`}
              </span>
            ) : null}
          </p>
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-xs text-negative">
          {error}
        </p>
      ) : null}
    </li>
  )
}

export default OrganizationDomainRouteItem
