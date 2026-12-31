import { type ComponentProps, type ReactNode } from 'react'
import { DeploymentAction, StatusChip } from '@qovery/shared/ui'
import { timeAgo } from '@qovery/shared/util-dates'

interface LastOperationProps {
  action: ComponentProps<typeof DeploymentAction>['status']
  status: ComponentProps<typeof StatusChip>['status']
  date?: string | null
  hasError: boolean
  wrapLink?: (content: ReactNode) => ReactNode
  diagnostic?: ReactNode
}

export function NoOperations() {
  return <span className="text-sm font-normal text-neutral-subtle">No operations yet</span>
}

export function LastOperation({ action, status, date, hasError, wrapLink, diagnostic }: LastOperationProps) {
  const summary = (
    <div className={wrapLink ? 'group flex items-center gap-2' : 'flex items-center gap-2'}>
      <DeploymentAction
        status={action}
        iconClassName="text-neutral-subtle"
        textClassName={wrapLink ? 'group-hover:underline' : undefined}
      />
      {date && (
        <span
          className={
            wrapLink
              ? 'font-normal text-neutral-subtle group-hover:text-neutral-subtle group-hover:underline'
              : 'text-neutral-subtle'
          }
        >
          {timeAgo(new Date(date))} ago
        </span>
      )}
    </div>
  )
  const chip = <StatusChip presentation="deployment" status={status} variant={hasError ? 'default' : 'monochrome'} />

  return (
    <div
      className={
        wrapLink
          ? 'flex w-full items-center justify-between gap-4'
          : 'flex w-full min-w-0 items-center justify-between gap-4 text-sm'
      }
    >
      {wrapLink ? wrapLink(summary) : summary}
      {wrapLink ? (
        <div>
          <div className="flex items-center gap-2">
            {diagnostic}
            {wrapLink(chip)}
          </div>
        </div>
      ) : (
        chip
      )}
    </div>
  )
}
