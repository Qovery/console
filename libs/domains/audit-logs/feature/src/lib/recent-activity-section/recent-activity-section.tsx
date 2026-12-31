import { useParams } from '@tanstack/react-router'
import { useFeatureFlagEnabled } from 'posthog-js/react'
import { type OrganizationEventResponse } from 'qovery-typescript-axios'
import { type PropsWithChildren } from 'react'
import { match } from 'ts-pattern'
import {
  type AuditLogsScope,
  getAuditLogsScopeQueryParams,
  useFetchEvents,
} from '@qovery/domains/audit-logs/data-access'
import { Button, EmptyState, Heading, Icon, Link, Section, Skeleton, Tooltip } from '@qovery/shared/ui'
import { dateUTCString, timeAgo } from '@qovery/shared/util-dates'
import { EnvironmentWideActionsNote } from '../environment-wide-actions-note/environment-wide-actions-note'
import {
  EventIcon,
  formatEventName,
  formatSubTargetType,
  getEventRowId,
  isEventResultNegative,
} from '../utils/event-display'

const RECENT_ACTIVITY_PAGE_SIZE = 5

export type RecentActivityScope = Exclude<AuditLogsScope, { type: 'organization' }>

export interface RecentActivitySectionProps {
  scope: RecentActivityScope
}

interface AuditLogsTabLinkProps extends PropsWithChildren {
  organizationId: string
  scope: RecentActivityScope
  size: 'sm' | 'ssm'
  className: string
}

function AuditLogsTabLink({ organizationId, scope, size, className, children }: AuditLogsTabLinkProps) {
  const linkProps = { color: 'neutral', size, className } as const

  return match(scope)
    .with({ type: 'project' }, ({ projectId }) => (
      <Link
        to="/organization/$organizationId/project/$projectId/audit-logs"
        params={{ organizationId, projectId }}
        {...linkProps}
      >
        {children}
      </Link>
    ))
    .with({ type: 'environment' }, ({ projectId, environmentId }) => (
      <Link
        to="/organization/$organizationId/project/$projectId/environment/$environmentId/audit-logs"
        params={{ organizationId, projectId, environmentId }}
        {...linkProps}
      >
        {children}
      </Link>
    ))
    .with({ type: 'service' }, ({ projectId, environmentId, serviceId }) => (
      <Link
        to="/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/audit-logs"
        params={{ organizationId, projectId, environmentId, serviceId }}
        {...linkProps}
      >
        {children}
      </Link>
    ))
    .exhaustive()
}

interface RecentActivityRowProps {
  event: OrganizationEventResponse
  organizationId: string
  scope: RecentActivityScope
}

function RecentActivityRow({ event, organizationId, scope }: RecentActivityRowProps) {
  const eventName = event.sub_target_type
    ? `${formatEventName(event.event_type)}: ${formatSubTargetType(event.sub_target_type)}`
    : formatEventName(event.event_type)
  const target = scope.type === 'service' ? undefined : event.target_name

  return (
    <li className="border-b border-neutral last:border-b-0">
      <AuditLogsTabLink
        organizationId={organizationId}
        scope={scope}
        size="sm"
        className="flex w-full items-center gap-3 px-4 py-3 font-normal transition-colors hover:bg-surface-neutral-subtle hover:text-neutral"
      >
        <span className="flex w-4 shrink-0 justify-center">
          <EventIcon eventType={event.event_type} />
        </span>
        <span className="min-w-0 flex-1 truncate" data-testid="recent-activity-label">
          {event.triggered_by && (
            <>
              <span className="text-neutral-subtle">{event.triggered_by}</span>
              <span className="text-neutral-subtle"> · </span>
            </>
          )}
          <span className={isEventResultNegative(event.event_type) ? 'text-negative' : undefined}>{eventName}</span>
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
      </AuditLogsTabLink>
    </li>
  )
}

function RecentActivitySkeleton() {
  return (
    <ul className="flex flex-col rounded-lg border border-neutral bg-surface-neutral" aria-busy="true">
      {Array.from({ length: RECENT_ACTIVITY_PAGE_SIZE }, (_, index) => (
        <li key={index} className="flex items-center gap-3 border-b border-neutral px-4 py-3 last:border-b-0">
          <Skeleton width={16} height={16} />
          <div className="min-w-0 flex-1">
            <Skeleton width={260} height={16} />
          </div>
          <Skeleton width={60} height={12} />
        </li>
      ))}
    </ul>
  )
}

export function RecentActivitySection(props: RecentActivitySectionProps) {
  const isScopedAuditLogsEnabled = Boolean(useFeatureFlagEnabled('scoped-audit-logs'))
  return isScopedAuditLogsEnabled ? <RecentActivity {...props} /> : null
}

function RecentActivity({ scope }: RecentActivitySectionProps) {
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

  // A failed refresh keeps the events already loaded.
  const content = match({ isLoading, hasFailed: isError && !eventsData, isEmpty: events.length === 0 })
    .with({ isLoading: true }, () => <RecentActivitySkeleton />)
    .with({ hasFailed: true }, () => (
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
      <ul className="flex flex-col overflow-hidden rounded-lg border border-neutral bg-surface-neutral text-neutral">
        {events.map((event, index) => (
          <RecentActivityRow
            key={getEventRowId(event, index)}
            event={event}
            organizationId={organizationId}
            scope={scope}
          />
        ))}
      </ul>
    ))

  return (
    <Section className="gap-3">
      <div className="flex items-center justify-between gap-2">
        <Heading>Recent activity</Heading>
        <AuditLogsTabLink
          organizationId={organizationId}
          scope={scope}
          size="ssm"
          className="gap-0.5 text-neutral-subtle hover:text-neutral"
        >
          See all audit logs
          <Icon iconName="angle-right" className="text-ssm" />
        </AuditLogsTabLink>
      </div>
      {content}
    </Section>
  )
}
