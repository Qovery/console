import clsx from 'clsx'
import { type OrganizationEventResponse } from 'qovery-typescript-axios'
import { type ReactNode } from 'react'
import { type ValidTargetIds } from '@qovery/domains/audit-logs/data-access'
import { Badge, Button, Icon, Tooltip, Truncate } from '@qovery/shared/ui'
import { dateFullFormat, dateUTCString } from '@qovery/shared/util-dates'
import { EventSource, EventTarget } from '../row-event/row-event'
import { EventIcon, formatEventName, formatSubTargetType, isEventResultNegative } from '../utils/event-display'
import { type AuditEventGroupSummary, type AuditEventRow } from '../utils/group-audit-events'

export type AuditEventGroup = Extract<AuditEventRow, { kind: 'group' }>

export interface RowEventGroupProps {
  group: AuditEventGroup
  columnsWidth: string
  isOpen: boolean
  onToggle: () => void
  renderMember: (event: OrganizationEventResponse, id: string, className: string) => ReactNode
  validTargetIds?: ValidTargetIds
  hideTargetColumns?: boolean
}

const MEMBER_ROW_CLASSNAME = 'bg-surface-neutral-subtle hover:bg-surface-neutral-component [&>*:first-child]:pl-6'

const dayOf = (timestamp: string) => dateFullFormat(timestamp, undefined, 'yyyy-MM-dd')

const formatSpan = (oldest: string, newest: string) => {
  const end = dateFullFormat(newest, undefined, dayOf(oldest) === dayOf(newest) ? 'HH:mm' : 'dd MMM, HH:mm')
  return `${dateFullFormat(oldest, undefined, 'dd MMM, HH:mm')}–${end}`
}

const formatSpanDuration = (oldest: string, newest: string) => {
  const totalSeconds = Math.round((Date.parse(newest) - Date.parse(oldest)) / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const parts = [hours > 0 && `${hours} h`, minutes > 0 && `${minutes} min`, seconds > 0 && `${seconds} s`]
  return parts.filter(Boolean).join(' ') || '0 s'
}

function GroupSpan({ oldestTimestamp, newestTimestamp }: AuditEventGroupSummary) {
  if (!oldestTimestamp || !newestTimestamp) return null
  return (
    <Tooltip
      content={
        <div>
          From: {dateUTCString(oldestTimestamp)}
          <br />
          To: {dateUTCString(newestTimestamp)}
          <br />
          Over {formatSpanDuration(oldestTimestamp, newestTimestamp)}
        </div>
      }
    >
      <span className="truncate">{formatSpan(oldestTimestamp, newestTimestamp)}</span>
    </Tooltip>
  )
}

const MAX_TARGETS_SHOWN = 3

function GroupTargets({ targets, projectName, environmentName }: AuditEventGroupSummary) {
  const hidden = targets.length - MAX_TARGETS_SHOWN
  const shown = targets
    .slice(0, MAX_TARGETS_SHOWN)
    .map(({ label }) => label)
    .join(', ')
  return (
    <Tooltip
      content={
        <div>
          {projectName && <div>Project: {projectName}</div>}
          {environmentName && <div>Environment: {environmentName}</div>}
          {targets.map((target) => {
            const location = [!projectName && target.projectName, !environmentName && target.environmentName]
              .filter(Boolean)
              .join(' / ')
            return <div key={target.key}>{location ? `${target.name} · ${location}` : target.label}</div>
          })}
        </div>
      }
    >
      <span className="block truncate pr-2" data-testid="group-targets">
        {shown}
        {hidden > 0 && ` +${hidden}`}
      </span>
    </Tooltip>
  )
}

export function RowEventGroup({
  group,
  columnsWidth,
  isOpen,
  onToggle,
  renderMember,
  validTargetIds,
  hideTargetColumns = false,
}: RowEventGroupProps) {
  const { summary, events, memberIds } = group
  const [first] = events
  const eventName = formatEventName(first.event_type)
  const subTargetType = first.sub_target_type && formatSubTargetType(first.sub_target_type)
  const membersId = `${group.id}-members`

  return (
    <div data-testid="row-event-group" className="[&:last-child>*:last-child]:border-b-0">
      <div
        className="group grid h-12 cursor-pointer items-center border-b border-neutral py-2.5 text-sm font-normal text-neutral hover:bg-surface-neutral-subtle"
        style={{ gridTemplateColumns: columnsWidth }}
        onClick={onToggle}
      >
        <div className="flex min-w-0 items-center justify-between gap-3 pl-2">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              variant="plain"
              color="neutral"
              size="xs"
              iconOnly
              className="-mx-1.5 shrink-0"
              aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${summary.count} ${eventName} events`}
              aria-expanded={isOpen}
              aria-controls={isOpen ? membersId : undefined}
              onClick={(event) => {
                event.stopPropagation()
                onToggle()
              }}
            >
              <Icon iconName="chevron-down" className={clsx('block text-neutral-subtle', isOpen && 'rotate-180')} />
            </Button>
            <GroupSpan {...summary} />
          </div>
          <EventIcon eventType={first.event_type} />
        </div>
        <div className="flex min-w-0 items-center gap-2 px-5">
          <span className="truncate whitespace-nowrap">
            <span className={isEventResultNegative(first.event_type) ? 'text-negative' : 'text-brand'}>
              {eventName}
            </span>
            {subTargetType && <span className="text-neutral"> : {subTargetType}</span>}
          </span>
          <Badge size="sm" variant="surface" color="neutral" className="shrink-0 font-medium">
            {summary.count} times
          </Badge>
        </div>
        {!hideTargetColumns && (
          <>
            <div
              className="min-w-0 px-4"
              onClick={(event) => {
                // The target link navigates; it must not also toggle the group.
                if (event.target instanceof Element && event.target.closest('a')) event.stopPropagation()
              }}
            >
              {summary.targets.length === 1 ? (
                <EventTarget event={first} validTargetIds={validTargetIds} />
              ) : (
                <GroupTargets {...summary} />
              )}
            </div>
            <div className="min-w-0 truncate px-4 text-neutral-subtle">{summary.targetTypeLabels.join(', ')}</div>
          </>
        )}
        <div className="min-w-0 truncate px-4 text-neutral-subtle">
          <Truncate truncateLimit={40} text={first.triggered_by ?? ''} />
        </div>
        <div className="flex min-w-0 justify-end px-4">
          <EventSource origin={first.origin} userAgent={summary.userAgent} />
        </div>
      </div>
      {isOpen && (
        <div id={membersId} className="border-b border-neutral [&>*:last-child]:border-b-0">
          {events.map((event, index) => renderMember(event, memberIds[index], MEMBER_ROW_CLASSNAME))}
        </div>
      )}
    </div>
  )
}

export default RowEventGroup
