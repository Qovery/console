import { useQuery } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import posthog from 'posthog-js'
import { type Dispatch, type SetStateAction, useMemo, useState } from 'react'
import { useClusters } from '@qovery/domains/clusters/feature'
import { useProjects } from '@qovery/domains/projects/feature'
import { EmailPreferencesPanel, usePricingClient } from '@qovery/shared/billing/feature'
import { SettingsHeading } from '@qovery/shared/console-shared'
import {
  Button,
  Checkbox,
  DropdownMenu,
  EmptyState,
  Icon,
  InputSearch,
  SETTINGS_HEADER_ACTION_CLASS_NAME,
  Section,
  Skeleton,
  Table,
  type TableFilterProps,
  type TableHeadProps,
} from '@qovery/shared/ui'
import { useDocumentTitle } from '@qovery/shared/util-hooks'
import { SLACK_BOT_API_URL } from '@qovery/shared/util-node-env'
import { queries } from '@qovery/state/util-queries'
import { useWebhooks } from '../hooks/use-webhooks/use-webhooks'
import { COLUMNS_WIDTH, NotificationRow } from './notification-row'
import { type EditNotification, NotificationSheet } from './notification-sheet'
import {
  type UnifiedNotification,
  getDestination,
  getName,
  getNotificationId,
  getTarget,
  getType,
} from './notification-utils'
import { NotificationsActionBar } from './notifications-action-bar'
import { SlackWorkspaceBanner } from './slack-workspace-banner'

function NotificationTable({
  organizationId,
  filter,
  setFilter,
  onEditNotification,
}: {
  organizationId: string
  filter: TableFilterProps[]
  setFilter: Dispatch<SetStateAction<TableFilterProps[]>>
  onEditNotification: (n: EditNotification) => void
}) {
  const { data: projects } = useProjects({ organizationId })
  const { data: clusters } = useClusters({ organizationId })
  const {
    data: webhooks = [],
    isLoading: isLoadingWebhooks,
    isError: isErrorWebhooks,
    refetch: refetchWebhooks,
  } = useWebhooks({ organizationId })

  const {
    data: alertRules = [],
    isLoading: isLoadingAlertRules,
    isError: isErrorAlertRules,
    refetch: refetchAlertRules,
  } = useQuery({
    ...queries.slackBot.alertRules({ organizationId }),
    enabled: !!SLACK_BOT_API_URL,
  })

  const { data: channels = [] } = useQuery({
    ...queries.slackBot.channels({ organizationId }),
    enabled: !!SLACK_BOT_API_URL,
  })

  const isLoading = isLoadingWebhooks || (!!SLACK_BOT_API_URL && isLoadingAlertRules)

  const channelNameMap = useMemo(() => new Map(channels.map((ch) => [ch.id, ch.name])), [channels])
  const [search, setSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  const notifications: UnifiedNotification[] = useMemo(() => {
    let items: UnifiedNotification[] = [
      ...alertRules.map((rule) => ({
        kind: 'slack' as const,
        rule,
        channelName: channelNameMap.get(rule.slack_channel_id),
      })),
      ...webhooks.map((webhook) => ({ kind: 'webhook' as const, webhook })),
    ]

    const typeFilter = filter.find((f) => f.key === 'type')?.value
    if (typeFilter && typeFilter !== 'ALL') {
      items = items.filter((n) => getType(n) === typeFilter)
    }

    const targetFilter = filter.find((f) => f.key === 'target')?.value
    if (targetFilter && targetFilter !== 'ALL') {
      items = items.filter((n) => getTarget(n) === targetFilter)
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase()
      items = items.filter((n) => {
        const name = getName(n).toLowerCase()
        const dest = getDestination(n).toLowerCase()
        const type = getType(n).toLowerCase()
        return name.includes(q) || dest.includes(q) || type.includes(q)
      })
    }

    return items
  }, [alertRules, webhooks, channelNameMap, filter, search])

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const selectedNotifications = useMemo(
    () => notifications.filter((n) => selectedIds.has(getNotificationId(n))),
    [notifications, selectedIds]
  )

  const dataHead: TableHeadProps<UnifiedNotification>[] = useMemo(
    () => [
      { title: '', className: 'w-10' },
      { title: 'Name', className: 'px-4' },
      {
        title: 'Type',
        className: 'px-4',
        menuWidth: 150,
        filter: [
          {
            key: 'type',
            title: 'Filter by type',
            itemsCustom: ['Slack', 'Webhook'],
            hideFilterNumber: true,
          },
        ],
      },
      { title: 'Destination', className: 'px-4' },
      {
        title: 'Target',
        className: 'px-4',
        menuWidth: 150,
        filter: [
          {
            key: 'target',
            title: 'Filter by target',
            itemsCustom: ['Services', 'Clusters'],
            hideFilterNumber: true,
          },
        ],
      },
      { title: 'Filters', className: 'px-4' },
      { title: 'Events', className: 'px-4' },
      { title: 'Actions', className: 'px-4', classNameTitle: 'justify-end' },
    ],
    []
  )

  if (isLoading) {
    return <TableSkeleton />
  }

  if (!isErrorWebhooks && !isErrorAlertRules && alertRules.length === 0 && webhooks.length === 0) {
    return (
      <EmptyState
        icon="bell"
        title="No notifications configured yet"
        description="Add a notification to get alerted on deployment events."
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {(isErrorWebhooks || isErrorAlertRules) && (
        <div className="flex items-center gap-2 rounded border border-yellow-500/30 bg-yellow-500/10 px-4 py-3 text-sm">
          <Icon iconName="triangle-exclamation" className="text-yellow-600" />
          <span className="flex-1">
            {isErrorWebhooks && isErrorAlertRules
              ? 'Failed to load notifications.'
              : isErrorWebhooks
                ? SLACK_BOT_API_URL
                  ? 'Failed to load webhook notifications. Showing Slack notifications only.'
                  : 'Failed to load webhook notifications.'
                : 'Failed to load Slack notifications. Showing webhook notifications only.'}
          </span>
          <Button
            type="button"
            size="xs"
            variant="outline"
            color="neutral"
            onClick={() => {
              if (isErrorWebhooks) refetchWebhooks()
              if (isErrorAlertRules) refetchAlertRules()
            }}
          >
            <Icon iconName="arrow-rotate-right" />
            Retry
          </Button>
        </div>
      )}
      <div className="flex items-center justify-between">
        <span className="text-base font-medium text-neutral">
          Active notifications ({alertRules.length + webhooks.length})
        </span>
        <InputSearch
          placeholder="Search..."
          className="w-60"
          onChange={(value) => setSearch(value)}
          isEmpty={search.trim().length > 0 && notifications.length === 0}
        />
      </div>
      <div className="relative">
        <div className="absolute left-0 top-0 z-10 flex h-11 w-[4%] items-center justify-center">
          <Checkbox
            checked={
              notifications.length > 0 && notifications.every((n) => selectedIds.has(getNotificationId(n)))
                ? true
                : notifications.some((n) => selectedIds.has(getNotificationId(n)))
                  ? 'indeterminate'
                  : false
            }
            onCheckedChange={(checked) => {
              if (checked === 'indeterminate') return
              if (checked) {
                setSelectedIds((prev) => {
                  const next = new Set(prev)
                  for (const n of notifications) next.add(getNotificationId(n))
                  return next
                })
              } else {
                setSelectedIds((prev) => {
                  const next = new Set(prev)
                  for (const n of notifications) next.delete(getNotificationId(n))
                  return next
                })
              }
            }}
          />
        </div>
        <Table
          dataHead={dataHead}
          data={notifications}
          filter={filter}
          setFilter={setFilter}
          columnsWidth={COLUMNS_WIDTH}
          className="rounded border border-neutral"
          classNameHead="rounded-t font-code"
        >
          <div>
            {notifications.length > 0 ? (
              notifications.map((n) => {
                const id = getNotificationId(n)
                return (
                  <NotificationRow
                    key={id}
                    notification={n}
                    organizationId={organizationId}
                    projects={projects ?? []}
                    clusters={clusters ?? []}
                    selected={selectedIds.has(id)}
                    onToggleSelect={() => toggleSelect(id)}
                    onEdit={onEditNotification}
                  />
                )
              })
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <Icon iconName="magnifying-glass" className="text-xl text-neutral-subtle" />
                <p className="mt-2 text-sm font-medium text-neutral">No matching notifications</p>
                <p className="text-sm text-neutral-subtle">Try adjusting your filters or search.</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  color="neutral"
                  className="mt-3"
                  onClick={() => {
                    setSearch('')
                    setFilter([])
                  }}
                >
                  Clear filters
                </Button>
              </div>
            )}
          </div>
        </Table>
      </div>
      <NotificationsActionBar
        selectedNotifications={selectedNotifications}
        organizationId={organizationId}
        totalCount={notifications.length}
        onReset={() => setSelectedIds(new Set())}
        onSelectAll={() => setSelectedIds(new Set(notifications.map(getNotificationId)))}
      />
    </div>
  )
}

const TableSkeleton = () => (
  <div className="flex flex-col gap-4">
    <Skeleton width={200} height={20} show />
    <div className="rounded border border-neutral">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-4 border-b border-neutral p-4 last:border-0">
          <Skeleton width={150} height={16} show />
          <Skeleton width={60} height={16} show />
          <Skeleton width={120} height={16} show />
          <Skeleton width={60} height={16} show />
        </div>
      ))}
    </div>
  </div>
)

export function SettingsNotifications() {
  useDocumentTitle('Notifications - Organization settings')
  const { organizationId = '' } = useParams({ strict: false })
  const [sheetState, setSheetState] = useState<{ open: boolean; edit?: EditNotification; defaultScope?: string }>({
    open: false,
  })
  const [filter, setFilter] = useState<TableFilterProps[]>([])
  const pricingClient = usePricingClient()

  const addToSlack = () => {
    if (!SLACK_BOT_API_URL) return
    posthog.capture('slack-workspace-connect-clicked', { organization_id: organizationId })
    window.location.href = `${SLACK_BOT_API_URL}/slack/install-url?org_id=${organizationId}`
  }

  return (
    <div className="w-full">
      <Section className="px-4 pb-8 pt-6 md:px-8">
        <div className="relative">
          <SettingsHeading
            title="Notifications"
            description="Get alerted when your deployments, services or clusters need attention, and when they recover."
          />
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <Button className={SETTINGS_HEADER_ACTION_CLASS_NAME} size="md">
                <Icon iconName="circle-plus" iconStyle="regular" />
                Add notification
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Content align="end">
              {SLACK_BOT_API_URL && (
                <DropdownMenu.Item
                  icon={<Icon iconName="cube" />}
                  onSelect={() => setSheetState({ open: true, defaultScope: 'CLUSTER' })}
                >
                  Clusters
                </DropdownMenu.Item>
              )}
              <DropdownMenu.Item
                icon={<Icon iconName="layer-group" />}
                onSelect={() => setSheetState({ open: true, defaultScope: 'ENVIRONMENT' })}
              >
                Services
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Root>
        </div>

        <div>
          <div className="flex flex-col gap-6">
            {SLACK_BOT_API_URL && <SlackWorkspaceBanner organizationId={organizationId} onConnectSlack={addToSlack} />}
            <NotificationTable
              organizationId={organizationId}
              filter={filter}
              setFilter={setFilter}
              onEditNotification={(n) => setSheetState({ open: true, edit: n })}
            />
            <EmailPreferencesPanel organizationId={organizationId} client={pricingClient} />
          </div>
        </div>
      </Section>
      {sheetState.open && (
        <NotificationSheet
          organizationId={organizationId}
          editNotification={sheetState.edit}
          defaultScope={sheetState.defaultScope}
          onClose={() => setSheetState({ open: false })}
        />
      )}
    </div>
  )
}
