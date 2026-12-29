import { useParams } from '@tanstack/react-router'
import { type OrganizationEventResponse } from 'qovery-typescript-axios'
import { match } from 'ts-pattern'
import {
  type AuditLogsScope,
  getAuditLogsScopeQueryParams,
  useFetchEvents,
} from '@qovery/domains/audit-logs/data-access'
import { Button, EmptyState, Heading, Icon, Link, Section, Skeleton, Tooltip } from '@qovery/shared/ui'
import { dateUTCString, timeAgo } from '@qovery/shared/util-dates'
import { EnvironmentWideActionsNote } from '../environment-wide-actions-note/environment-wide-actions-note'
import { formatEventName, formatSubTargetType, getEventIcon, isFailedEventType } from '../row-event/row-event'

const RECENT_ACTIVITY_PAGE_SIZE = 5

export type RecentActivityScope = Exclude<AuditLogsScope, { type: 'organization' }>

export interface RecentActivitySectionProps {
  scope: RecentActivityScope
}

function AuditLogsTabLink({ organizationId, scope }: { organizationId: string; scope: RecentActivityScope }) {
  const linkProps = {
    color: 'neutral',
    size: 'ssm',
    className: 'gap-0.5 text-neutral-subtle hover:text-neutral',
  } as const
  const content = (
    <>
      See all audit logs
      <Icon iconName="angle-right" className="text-ssm" />
    </>
  )

  return match(scope)
    .with({ type: 'project' }, ({ projectId }) => (
      <Link
        to="/organization/$organizationId/project/$projectId/audit-logs"
        params={{ organizationId, projectId }}
        {...linkProps}
      >
        {content}
      </Link>
    ))
    .with({ type: 'environment' }, ({ projectId, environmentId }) => (
      <Link
        to="/organization/$organizationId/project/$projectId/environment/$environmentId/audit-logs"
        params={{ organizationId, projectId, environmentId }}
        {...linkProps}
      >
        {content}
      </Link>
    ))
    .with({ type: 'service' }, ({ projectId, environmentId, serviceId }) => (
      <Link
        to="/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/audit-logs"
        params={{ organizationId, projectId, environmentId, serviceId }}
        {...linkProps}
      >
        {content}
      </Link>
    ))
    .exhaustive()
}

function RecentActivityRow({ event, showTarget }: { event: OrganizationEventResponse; showTarget: boolean }) {
  const eventName = event.sub_target_type
    ? `${formatEventName(event.event_type)}: ${formatSubTargetType(event.sub_target_type)}`
    : formatEventName(event.event_type)
  const target = showTarget ? event.target_name : undefined

  return (
    <li className="flex items-center gap-3 border-b border-neutral px-4 py-3 last:border-b-0">
      <span className="flex w-4 shrink-0 justify-center">{getEventIcon(event.event_type)}</span>
      <span className="min-w-0 flex-1 truncate" data-testid="recent-activity-label">
        {event.triggered_by && (
          <>
            <span className="text-neutral-subtle">{event.triggered_by}</span>
            <span className="text-neutral-subtle"> · </span>
          </>
        )}
        <span className={isFailedEventType(event.event_type) ? 'font-medium text-negative' : 'font-medium'}>
          {eventName}
        </span>
        {target && (
          <>
            <span className="text-neutral-subtle"> · </span>
            <span>{target}</span>
          </>
        )}
      </span>
      {event.timestamp && (
        <Tooltip content={dateUTCString(event.timestamp)}>
          <span className="shrink-0 text-ssm text-neutral-subtle">{timeAgo(new Date(event.timestamp))} ago</span>
        </Tooltip>
      )}
    </li>
  )
}

function RecentActivitySkeleton() {
  return (
    <ul className="flex flex-col rounded-lg border border-neutral bg-surface-neutral" aria-busy="true">
      {[0, 1, 2].map((index) => (
        <li key={index} className="flex items-center gap-3 border-b border-neutral px-4 py-3 last:border-b-0">
          <Skeleton width={16} height={16} />
          <Skeleton width={260} height={16} />
        </li>
      ))}
    </ul>
  )
}

export function RecentActivitySection({ scope }: RecentActivitySectionProps) {
  const { organizationId = '' } = useParams({ strict: false })
  const {
    data: eventsData,
    isLoading,
    isError,
    refetch,
  } = useFetchEvents(
    organizationId,
    { pageSize: RECENT_ACTIVITY_PAGE_SIZE, ...getAuditLogsScopeQueryParams(scope) },
    { toastOnError: false }
  )
  const events = eventsData?.events ?? []

  const content = match({ isLoading, isError, isEmpty: events.length === 0 })
    .with({ isLoading: true }, () => <RecentActivitySkeleton />)
    .with({ isError: true }, () => (
      <EmptyState size="sm" icon="circle-exclamation" title="Couldn't load recent activity">
        <Button type="button" variant="outline" color="neutral" size="md" onClick={() => refetch()}>
          Try again
        </Button>
      </EmptyState>
    ))
    .with({ isEmpty: true }, () => (
      <EmptyState
        size="sm"
        icon="wave-pulse"
        title="No recent activity"
        description={
          scope.type === 'service' ? (
            <EnvironmentWideActionsNote
              organizationId={organizationId}
              projectId={scope.projectId}
              environmentId={scope.environmentId}
            />
          ) : undefined
        }
      />
    ))
    .otherwise(() => (
      <ul className="flex flex-col rounded-lg border border-neutral bg-surface-neutral text-sm text-neutral">
        {events.map((event, index) => (
          <RecentActivityRow key={`${event.timestamp}-${index}`} event={event} showTarget={scope.type !== 'service'} />
        ))}
      </ul>
    ))

  return (
    <Section className="gap-3">
      <div className="flex items-center justify-between gap-2">
        <Heading>Recent activity</Heading>
        <AuditLogsTabLink organizationId={organizationId} scope={scope} />
      </div>
      {content}
    </Section>
  )
}
