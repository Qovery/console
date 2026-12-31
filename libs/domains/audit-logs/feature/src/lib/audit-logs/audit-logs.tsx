import { useQueryClient } from '@tanstack/react-query'
import { subDays } from 'date-fns'
import { useFeatureFlagEnabled } from 'posthog-js/react'
import { type Organization, OrganizationEventOrigin, type OrganizationEventResponse } from 'qovery-typescript-axios'
import { type Dispatch, type RefObject, type SetStateAction, useEffect, useMemo, useRef, useState } from 'react'
import { type AuditLogsScope, type ValidTargetIds } from '@qovery/domains/audit-logs/data-access'
import { useBillingPaywall } from '@qovery/shared/billing/feature'
import { AUDIT_LOG_EVENT_TYPES, type AuditLogsParams, DEFAULT_PAGE_SIZE } from '@qovery/shared/router'
import {
  Button,
  Checkbox,
  Heading,
  Icon,
  Link,
  type NavigationLevel,
  Pagination,
  Section,
  type SelectedItem,
  Skeleton,
  Table,
  type TableFilterProps,
  type TableHeadProps,
  Tooltip,
} from '@qovery/shared/ui'
import { type SelectedTimestamps } from '@qovery/shared/ui'
import { queries } from '@qovery/state/util-queries'
import { EnvironmentWideActionsNote } from '../environment-wide-actions-note/environment-wide-actions-note'
import FilterSection from '../filter-section/filter-section'
import RowEventFeature from '../row-event-feature/row-event-feature'
import RowEventGroup, { type AuditEventGroup } from '../row-event-group/row-event-group'
import { getEventRowId } from '../utils/event-display'
import { type AuditEventRow, groupAuditEvents, toUngroupedAuditEventRows } from '../utils/group-audit-events'
import {
  computeDisplayByLabel,
  computeMenusToDisplay,
  computeSelectedItemsFromFilter,
  getScopeTargetTypes,
} from '../utils/target-type-selection-utils'

export interface AuditLogsProps {
  scope: AuditLogsScope
  isLoading: boolean
  isError: boolean
  onRetry: () => void
  hasFilters: boolean
  showChat: () => void
  handleClearFilter: () => void
  organizationMaxLimitReached: boolean
  events?: OrganizationEventResponse[]
  placeholderEvents?: OrganizationEventResponse[]
  onNext: () => void
  onPrevious: () => void
  nextDisabled?: boolean
  previousDisabled?: boolean
  onPageSizeChange?: (pageSize: string) => void
  pageSize?: string
  setFilter?: Dispatch<SetStateAction<TableFilterProps[]>>
  filter?: TableFilterProps[]
  organization?: Organization
  organizationId: string
  queryParams: AuditLogsParams
  targetTypeSelectedItems: SelectedItem[]
  setTargetTypeSelectedItems: Dispatch<SetStateAction<SelectedItem[]>>
  targetTypeNavigationStack?: NavigationLevel[]
  targetTypeLevel?: number
  validTargetIds?: ValidTargetIds
}

// q-core's events query window: it clamps any longer range to it, whatever the retention.
const AUDIT_LOGS_MAX_RANGE_IN_DAYS = 30

const AUDIT_RETENTION_PAYWALL_FEATURE_FLAG = 'audit-retention-paywall'
const AUDIT_RETENTION_SKU = 'audit.retention_days'

// Calculate default timestamps for display (not stored in URL)
function getDefaultTimestamps(queryParams: AuditLogsParams, retentionDays?: number): SelectedTimestamps {
  const fromTimestamp = queryParams.fromTimestamp && new Date(parseInt(queryParams.fromTimestamp, 10) * 1000)
  const toTimestamp = queryParams.toTimestamp && new Date(parseInt(queryParams.toTimestamp, 10) * 1000)

  // If timestamps are in URL, use them
  if (fromTimestamp && toTimestamp) {
    return {
      automaticallySelected: false,
      fromTimestamp,
      toTimestamp,
    }
  }

  // If organization has >30 days retention and no URL params, select 30-day old period by default
  if (retentionDays !== undefined && retentionDays > AUDIT_LOGS_MAX_RANGE_IN_DAYS) {
    const now = new Date()
    const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59)
    // Today counts as one of the window's days
    const startDate = subDays(
      new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0),
      AUDIT_LOGS_MAX_RANGE_IN_DAYS - 1
    )
    return {
      automaticallySelected: true,
      fromTimestamp: startDate,
      toTimestamp: endDate,
    }
  }

  return {
    automaticallySelected: false,
    fromTimestamp: undefined,
    toTimestamp: undefined,
  }
}

function createTableDataHead(
  timestamps: SelectedTimestamps,
  queryParams: RefObject<AuditLogsParams>,
  setTargetTypeSelectedItems: Dispatch<SetStateAction<SelectedItem[]>>,
  targetTypeSelectedItems: SelectedItem[],
  retentionDays: number | undefined,
  retentionDaysRef: RefObject<number | undefined>,
  targetTypeNavigationStack: NavigationLevel[] | undefined,
  targetTypeLevel: number | undefined,
  organizationId: string,
  scope: AuditLogsScope
): TableHeadProps<OrganizationEventResponse>[] {
  const dataHead: TableHeadProps<OrganizationEventResponse>[] = [
    {
      title: 'Timestamp',
      className: 'pl-9',
      datePickerData:
        retentionDays === undefined
          ? undefined
          : {
              maxRangeInDays: AUDIT_LOGS_MAX_RANGE_IN_DAYS,
              retentionDays,
              timestamps,
            },
    },
    {
      title: 'Event',
      filter: [
        {
          title: 'Filter by event',
          key: 'event_type',
          itemsCustom: AUDIT_LOG_EVENT_TYPES,
          hideFilterNumber: true,
          search: true,
          sortAlphabetically: true,
        },
      ],
    },
    {
      title: 'Target',
    },
    {
      title: 'Target type',
      hierarchicalFilter: {
        key: 'target_type',
        initialData: getScopeTargetTypes(scope),
        initialSelectedItems: targetTypeSelectedItems,
        initialNavigationStack: targetTypeNavigationStack,
        initialLevel: targetTypeLevel,
        onLoadMenusToDisplay: (selectedItems: SelectedItem[]) => {
          const queryParamsValue = queryParams.current ?? undefined
          return computeMenusToDisplay(organizationId, selectedItems, queryParamsValue, scope)
        },
        onSelectionChange: (selectedItems: SelectedItem[]) => {
          setTargetTypeSelectedItems(selectedItems)
        },
        computeDisplayByLabel: computeDisplayByLabel,
        onFilterChange: (filter, currentSelectedItems) => {
          return computeSelectedItemsFromFilter(filter, currentSelectedItems)
        },
        getEmptyResultText: (filterKey: string, selectedItem?: SelectedItem) => {
          const queryParamsValue = queryParams.current ?? undefined
          const targetTypeName = computeDisplayByLabel(filterKey, selectedItem)
          if (queryParamsValue?.fromTimestamp && queryParamsValue?.toTimestamp) {
            return `No ${targetTypeName} found in the selected timestamp period.`
          }

          const latestRetentionDays = retentionDaysRef.current
          if (latestRetentionDays === undefined) {
            return `No ${targetTypeName} found.`
          }
          return `No ${targetTypeName} found in the last ${Math.min(latestRetentionDays, AUDIT_LOGS_MAX_RANGE_IN_DAYS)} days.`
        },
      },
    },
    {
      title: 'User',
      filter: [
        {
          title: 'Filter by user',
          key: 'triggered_by',
          hideFilterNumber: true,
          search: true,
          sortAlphabetically: true,
        },
      ],
    },
    {
      title: 'Source',
      filter: [
        {
          title: 'Filter by source',
          key: 'origin',
          itemsCustom: Object.keys(OrganizationEventOrigin).map((item) => item),
          hideFilterNumber: true,
          search: true,
          sortAlphabetically: true,
        },
      ],
      classNameTitle: 'justify-end',
    },
  ]

  // A service's own tab: every row has the same target.
  if (scope.type === 'service') {
    return dataHead.filter(({ title }) => title !== 'Target' && title !== 'Target type')
  }
  return dataHead
}

// The organization page's filters that make sense outside the scope: never the scope's own ids.
function getOrganizationAuditLogsSearch({
  eventType,
  targetType,
  subTargetType,
  triggeredBy,
  origin,
  fromTimestamp,
  toTimestamp,
}: AuditLogsParams): AuditLogsParams {
  return { eventType, targetType, subTargetType, triggeredBy, origin, fromTimestamp, toTimestamp }
}

function AuditLogsHead({
  scope,
  organizationId,
  organizationName,
  queryParams,
}: {
  scope: AuditLogsScope
  organizationId: string
  organizationName?: string
  queryParams: AuditLogsParams
}) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-4">
          <Heading level={1}>Audit logs</Heading>
          {scope.type !== 'organization' && organizationName && (
            <Link
              as="button"
              variant="outline"
              color="neutral"
              size="md"
              className="min-w-0"
              to="/organization/$organizationId/audit-logs"
              params={{ organizationId }}
              search={getOrganizationAuditLogsSearch(queryParams)}
            >
              <span className="truncate">View all of {organizationName}</span>
            </Link>
          )}
        </div>
        {scope.type === 'service' && (
          <p className="text-sm text-neutral-subtle">
            <EnvironmentWideActionsNote
              organizationId={organizationId}
              projectId={scope.projectId}
              environmentId={scope.environmentId}
            />
          </p>
        )}
      </div>
      <hr className="w-full border-neutral" />
    </div>
  )
}

const COLUMNS_WIDTH = '18% 15% 25% 15% 15% 12%'
const SERVICE_SCOPE_COLUMNS_WIDTH = '25% 35% 25% 15%'

export function AuditLogs({
  scope,
  isLoading,
  isError,
  onRetry,
  hasFilters,
  events,
  onNext,
  onPrevious,
  onPageSizeChange,
  nextDisabled,
  previousDisabled,
  pageSize,
  placeholderEvents,
  setFilter,
  filter,
  handleClearFilter,
  organization,
  organizationId,
  showChat,
  organizationMaxLimitReached,
  queryParams,
  targetTypeSelectedItems,
  setTargetTypeSelectedItems,
  targetTypeNavigationStack,
  targetTypeLevel,
  validTargetIds,
}: AuditLogsProps) {
  const retentionDays = organization?.organization_plan?.audit_logs_retention_in_days
  const hideTargetColumns = scope.type === 'service'
  const columnsWidth = hideTargetColumns ? SERVICE_SCOPE_COLUMNS_WIDTH : COLUMNS_WIDTH
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null)
  const [groupSimilar, setGroupSimilar] = useState(true)
  // Member ids, not group ids: a group stays open when a refetch adds a new member to it.
  const [openGroupMemberIds, setOpenGroupMemberIds] = useState<ReadonlySet<string>>(() => new Set())
  const queryClient = useQueryClient()

  const isRetentionPaywallEnabled = useFeatureFlagEnabled(AUDIT_RETENTION_PAYWALL_FEATURE_FLAG) === true
  // A limit gate is read at the quantity asked for: one day more than the plan keeps.
  const paywallKeys = useMemo(
    () => ({
      skus:
        isRetentionPaywallEnabled && organizationMaxLimitReached && retentionDays !== undefined
          ? [`${AUDIT_RETENTION_SKU}:${retentionDays + 1}`]
          : [],
    }),
    [isRetentionPaywallEnabled, organizationMaxLimitReached, retentionDays]
  )
  const paywallOptions = useMemo(
    () => ({
      variant: 'page' as const,
      onContactSales: showChat,
      onDone: () => {
        queryClient.invalidateQueries({ queryKey: ['organization', organizationId, 'events'] })
        queryClient.invalidateQueries({ queryKey: queries.organizations.details({ organizationId }).queryKey })
      },
    }),
    [showChat, queryClient, organizationId]
  )
  const paywall = useBillingPaywall(organizationId, paywallKeys, paywallOptions)
  const isRetentionLocked = paywall.locked(AUDIT_RETENTION_SKU)

  // Use ref of queryParams to always have the latest filters active when filtering the target type menus
  const queryParamsRef = useRef(queryParams)
  useEffect(() => {
    queryParamsRef.current = queryParams
  }, [queryParams])

  // Use ref to avoid undefined retention days for empty results indication concerning filter hierarchy header
  const retentionDaysRef = useRef(retentionDays)
  useEffect(() => {
    retentionDaysRef.current = retentionDays
  }, [retentionDays])

  const timestamps = getDefaultTimestamps(queryParams, retentionDays)
  const dataHead = useMemo(
    () =>
      createTableDataHead(
        timestamps,
        queryParamsRef,
        setTargetTypeSelectedItems,
        targetTypeSelectedItems,
        retentionDays,
        retentionDaysRef,
        targetTypeNavigationStack,
        targetTypeLevel,
        organizationId,
        scope
      ),
    [
      timestamps,
      queryParamsRef,
      setTargetTypeSelectedItems,
      targetTypeSelectedItems,
      retentionDays,
      retentionDaysRef,
      targetTypeNavigationStack,
      targetTypeLevel,
      organizationId,
      scope,
    ]
  )

  const eventRows = useMemo(
    () => (groupSimilar ? groupAuditEvents(events ?? []) : toUngroupedAuditEventRows(events ?? [])),
    [events, groupSimilar]
  )

  const isGroupOpen = (group: AuditEventGroup) => group.memberIds.some((id) => openGroupMemberIds.has(id))

  const toggleGroup = (group: AuditEventGroup) => {
    const wasOpen = isGroupOpen(group)
    setOpenGroupMemberIds((openIds) => {
      const next = new Set(openIds)
      group.memberIds.forEach((id) => (wasOpen ? next.delete(id) : next.add(id)))
      return next
    })
    if (wasOpen && expandedEventId && group.memberIds.includes(expandedEventId)) {
      setExpandedEventId(null)
    }
  }

  const renderEventRow = (
    event: OrganizationEventResponse,
    rowId: string,
    { isPlaceholder = false, className }: { isPlaceholder?: boolean; className?: string } = {}
  ) => (
    <RowEventFeature
      key={rowId}
      rowId={rowId}
      event={event}
      columnsWidth={columnsWidth}
      isPlaceholder={isPlaceholder}
      expandedEventId={expandedEventId}
      setExpandedEventId={setExpandedEventId}
      validTargetIds={validTargetIds}
      hideTargetColumns={hideTargetColumns}
      className={className}
    />
  )

  const renderRow = (row: AuditEventRow) =>
    row.kind === 'event' ? (
      renderEventRow(row.event, row.id)
    ) : (
      <RowEventGroup
        key={row.id}
        group={row}
        columnsWidth={columnsWidth}
        hideTargetColumns={hideTargetColumns}
        isOpen={isGroupOpen(row)}
        onToggle={() => toggleGroup(row)}
        renderMember={(event, id, className) => renderEventRow(event, id, { className })}
        validTargetIds={validTargetIds}
      />
    )

  return (
    <Section className="mt-6 grow px-4 max-md:min-w-0 md:px-8">
      <AuditLogsHead
        scope={scope}
        organizationId={organizationId}
        organizationName={organization?.name}
        queryParams={queryParams}
      />
      <div className="mt-8 flex items-start gap-4">
        <FilterSection
          clearFilter={handleClearFilter}
          queryParams={queryParams}
          setFilter={setFilter}
          targetTypeSelectedItems={targetTypeSelectedItems}
        />
        <div className="ml-auto flex h-6 shrink-0 items-center gap-2 whitespace-nowrap text-sm font-medium text-neutral">
          <Checkbox
            name="group-similar-events"
            id="group-similar-events"
            color="brand"
            checked={groupSimilar}
            onCheckedChange={(checked) => setGroupSimilar(checked === true)}
          />
          <label htmlFor="group-similar-events">Group similar events</label>
          <Tooltip
            content={`Shows 3 or more events with the same event, kind of target, user and source, each within 10 minutes of the next and with no other user's event between them, as one row. Failed and refused events never group with successful ones. Only this page is grouped: each page still holds ${pageSize ?? DEFAULT_PAGE_SIZE} events.`}
          >
            <button type="button" aria-label="How grouping works" className="flex items-center text-neutral-subtle">
              <Icon iconName="circle-info" iconStyle="regular" />
            </button>
          </Tooltip>
        </div>
      </div>

      <div className="max-md:min-w-0 max-md:overflow-x-auto">
        <Table
          dataHead={dataHead}
          data={events}
          filter={filter}
          setFilter={setFilter}
          className="min-w-[1140px] rounded border border-neutral"
          classNameHead="z-dropdown rounded-t font-code top-[2.8rem] max-md:static"
          columnsWidth={columnsWidth}
        >
          <div>
            {!isLoading && isError && Boolean(events?.length) && (
              <div
                className="flex h-14 items-center justify-center gap-3 border-b border-neutral text-sm text-neutral-subtle"
                data-testid="error-banner"
              >
                <Icon iconName="circle-exclamation" className="text-negative" />
                Couldn't load the audit logs
                <Button type="button" variant="outline" color="neutral" size="sm" onClick={() => onRetry()}>
                  Try again
                </Button>
              </div>
            )}
            {isLoading ? (
              placeholderEvents?.map((event, index) =>
                renderEventRow(event, getEventRowId(event, index), { isPlaceholder: true })
              )
            ) : isError && !events?.length ? (
              <div className="flex h-[30vh] items-center justify-center px-5 py-4 text-center">
                <div className="flex flex-col items-center">
                  <Icon iconName="circle-exclamation" className="text-negative" />
                  <p className="mt-1 text-sm text-neutral-subtle" data-testid="error-result">
                    Couldn't load the audit logs
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    color="neutral"
                    size="sm"
                    className="mt-3"
                    onClick={() => onRetry()}
                  >
                    Try again
                  </Button>
                </div>
              </div>
            ) : !organizationMaxLimitReached && events?.length === 0 ? (
              <div className="flex h-[30vh] items-center justify-center px-5 py-4 text-center">
                <div>
                  <Icon iconName="wave-pulse" className="text-neutral-subtle" />
                  <p className="mt-1 text-sm text-neutral-subtle" data-testid="empty-result">
                    {hasFilters
                      ? 'No events match these filters'
                      : retentionDays === undefined
                        ? 'No events found'
                        : `No events in the last ${Math.min(retentionDays, AUDIT_LOGS_MAX_RANGE_IN_DAYS)} days`}
                  </p>
                </div>
              </div>
            ) : organizationMaxLimitReached ? (
              <div>
                {eventRows.map(renderRow)}
                <div className="flex h-14 items-center justify-center border-b border-neutral">
                  <p className="flex items-center gap-3 text-sm text-neutral">
                    {retentionDays === undefined ? 'Retention limit reached.' : `${retentionDays} days limit reached.`}
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => (isRetentionLocked ? paywall.open(AUDIT_RETENTION_SKU) : showChat())}
                    >
                      {isRetentionLocked ? 'Extend retention' : 'Talk to us'}
                    </Button>
                  </p>
                </div>
                {[...Array(3)].map((_, index) => (
                  <div
                    key={index}
                    className="flex h-14 items-center justify-between border-b border-neutral px-5 last:border-0"
                  >
                    {[...Array(hideTargetColumns ? 4 : 6)].map((_, index) => (
                      <div key={index} className="flex items-center gap-4">
                        {index === 0 ? (
                          <Icon iconName="lock-keyhole" iconStyle="regular" className="text-sm text-neutral-subtle" />
                        ) : null}
                        <Skeleton key={index} height={10} width={116} />
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              eventRows.map(renderRow)
            )}
          </div>
        </Table>
      </div>
      <Pagination
        className="pb-20 pt-4"
        onPrevious={onPrevious}
        onNext={onNext}
        nextDisabled={nextDisabled}
        previousDisabled={previousDisabled}
        pageSize={pageSize}
        onPageSizeChange={onPageSizeChange}
      />
      {paywall.element}
    </Section>
  )
}
