import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { type OrganizationWebhookResponse, OrganizationWebhookKindEnum } from 'qovery-typescript-axios'
import posthog from 'posthog-js'
import { type Dispatch, type SetStateAction, useMemo, useState } from 'react'
import { useClusters } from '@qovery/domains/clusters/feature'
import { useProjects } from '@qovery/domains/projects/feature'
import { SettingsHeading } from '@qovery/shared/console-shared'
import { type AlertRule, type AlertRulePayload, slackBot, slackBotMutations } from '@qovery/shared/slack-bot/data-access'
import { useDeleteSlackAlertRule, useUpdateSlackAlertRule } from '@qovery/shared/slack-bot/feature'
import {
  Button,
  Checkbox,
  DropdownMenu,
  Icon,
  InputSearch,
  SETTINGS_HEADER_ACTION_CLASS_NAME,
  Section,
  Skeleton,
  Table,
  type TableFilterProps,
  type TableHeadProps,
  Tooltip,
  Truncate,
  useModalConfirmation,
} from '@qovery/shared/ui'
import { useDocumentTitle } from '@qovery/shared/util-hooks'
import { EmailPreferencesPanel, usePricingClient } from '@qovery/shared/billing/feature'
import { pluralize, twMerge } from '@qovery/shared/util-js'
import { SLACK_BOT_API_URL } from '@qovery/shared/util-node-env'
import { queries } from '@qovery/state/util-queries'
import { useDeleteWebhook } from '../hooks/use-delete-webhook/use-delete-webhook'
import { useEditWebhook } from '../hooks/use-edit-webhook/use-edit-webhook'
import { useWebhooks } from '../hooks/use-webhooks/use-webhooks'
import { type EditNotification, NotificationSheet } from './notification-sheet'
import { SlackWorkspaceBanner } from './slack-workspace-banner'

type UnifiedNotification =
  | { kind: 'slack'; rule: AlertRule; channelName?: string }
  | { kind: 'webhook'; webhook: OrganizationWebhookResponse }

function getNotificationId(n: UnifiedNotification): string {
  return n.kind === 'slack' ? `slack-${n.rule.id}` : `wh-${n.webhook.id}`
}

function getName(n: UnifiedNotification): string {
  if (n.kind === 'slack') return n.rule.name || (n.channelName ? `#${n.channelName}` : n.rule.slack_channel_id)
  return n.webhook.description || n.webhook.target_url || ''
}

function getType(n: UnifiedNotification): string {
  return n.kind === 'slack' ? 'Slack' : 'Webhook'
}

function getDestination(n: UnifiedNotification): string {
  if (n.kind === 'slack') return n.channelName ? `#${n.channelName}` : n.rule.slack_channel_id
  return n.webhook.target_url || ''
}

function getTarget(n: UnifiedNotification): string {
  if (n.kind === 'slack') return n.rule.scope === 'CLUSTER' ? 'Clusters' : 'Services'
  return 'Services'
}

function getEventCount(n: UnifiedNotification): number {
  if (n.kind === 'slack') {
    if (n.rule.scope === 'CLUSTER') {
      return [
        n.rule.alert_cluster_deploy_failed,
        n.rule.alert_cluster_deploy_successful,
        n.rule.alert_cluster_credentials,
        n.rule.alert_cluster_maintenance,
      ].filter(Boolean).length
    }
    return [
      n.rule.alert_deployment_failed,
      n.rule.alert_failure_loop,
      n.rule.alert_recovered,
      n.rule.alert_deployment_started,
      n.rule.alert_deployment_cancelled,
      n.rule.alert_deployment_successful,
    ].filter(Boolean).length
  }
  return n.webhook.events?.length ?? 0
}

function getFilters(n: UnifiedNotification, projects: { id: string; name: string }[], clusters?: { id: string; name: string }[]): string[] {
  if (n.kind === 'slack') {
    const filters: string[] = []
    if (n.rule.scope === 'CLUSTER') {
      if (n.rule.cluster_ids?.length > 0) {
        const names = (clusters ?? []).filter((c) => n.rule.cluster_ids.includes(c.id)).map((c) => c.name)
        filters.push(...(names.length > 0 ? names : [`${n.rule.cluster_ids.length} clusters`]))
      }
      return filters
    }
    if (n.rule.project_ids?.length > 0) {
      const names = projects.filter((p) => n.rule.project_ids.includes(p.id)).map((p) => p.name)
      filters.push(...(names.length > 0 ? names : [`${n.rule.project_ids.length} projects`]))
    }
    if (n.rule.environment_types?.length > 0) {
      filters.push(...n.rule.environment_types)
    }
    return filters
  }
  const filters: string[] = []
  if (n.webhook.project_names_filter && n.webhook.project_names_filter.length > 0) {
    filters.push(...n.webhook.project_names_filter)
  }
  if (n.webhook.environment_types_filter && n.webhook.environment_types_filter.length > 0) {
    filters.push(...n.webhook.environment_types_filter)
  }
  return filters
}

function FiltersBadge({ filters }: { filters: string[] }) {
  const label = filters.length === 0 ? 'All' : filters.length === 1 ? filters[0] : `${filters.length} filters`

  const button = (
    <Button type="button" variant="outline" color="neutral" size="xs" className="cursor-default whitespace-nowrap">
      {label}
    </Button>
  )

  if (filters.length <= 1) return button

  return (
    <Tooltip
      content={
        <ul className="flex flex-col gap-1">
          {filters.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      }
    >
      {button}
    </Tooltip>
  )
}

const columnsWidth = '4% 20% 10% 20% 12% 16% 10% 8%'

function NotificationRow({
  notification,
  organizationId,
  projects,
  clusters,
  selected,
  onToggleSelect,
  onEdit,
}: {
  notification: UnifiedNotification
  organizationId: string
  projects: { id: string; name: string }[]
  clusters: { id: string; name: string }[]
  selected: boolean
  onToggleSelect: () => void
  onEdit: (n: EditNotification) => void
}) {
  const { openModalConfirmation } = useModalConfirmation()
  const deleteAlertRule = useDeleteSlackAlertRule({ organizationId })
  const { mutateAsync: deleteWebhook } = useDeleteWebhook()
  const { mutateAsync: editWebhook } = useEditWebhook()
  const updateSlackRule = useUpdateSlackAlertRule({
    organizationId,
    ruleId: notification.kind === 'slack' ? notification.rule.id : '',
  })

  const name = getName(notification)
  const destination = getDestination(notification)
  const filters = getFilters(notification, projects, clusters)
  const eventCount = getEventCount(notification)
  const isSlack = notification.kind === 'slack'

  const handleEdit = () => {
    if (isSlack) {
      onEdit({ kind: 'slack', rule: notification.rule })
    } else {
      onEdit({ kind: 'webhook', webhook: notification.webhook })
    }
  }

  const onDelete = () => {
    if (isSlack) {
      deleteAlertRule.mutate({ ruleId: notification.rule.id })
    } else {
      openModalConfirmation({
        title: 'Delete webhook',
        confirmationMethod: 'action',
        name: notification.webhook.target_url || '',
        action: () => deleteWebhook({ organizationId, webhookId: notification.webhook.id }),
      })
    }
  }

  const onTogglePause = () => {
    if (isSlack) {
      updateSlackRule.mutate(buildSlackPayload(notification.rule, !isEnabled))
    } else {
      const w = notification.webhook
      editWebhook({
        organizationId,
        webhookId: w.id,
        webhookRequest: {
          kind: w.kind ?? OrganizationWebhookKindEnum.STANDARD,
          target_url: w.target_url ?? '',
          description: w.description,
          enabled: !w.enabled,
          events: w.events ?? [],
          project_names_filter: w.project_names_filter ?? [],
          environment_types_filter: w.environment_types_filter ?? [],
        },
      })
    }
  }

  const isEnabled = isSlack ? (notification.rule.enabled ?? true) : notification.webhook.enabled

  return (
    <div
      className="grid h-14 items-center border-b border-neutral text-sm text-neutral last:border-b-0 hover:bg-surface-neutral-subtle"
      style={{ gridTemplateColumns: columnsWidth }}
    >
      <div className="flex items-center justify-center">
        <Checkbox checked={selected} onCheckedChange={() => onToggleSelect()} />
      </div>
      <div className="flex min-w-0 items-center gap-2 px-4">
        <span className="truncate font-medium">
          <Truncate truncateLimit={24} text={name} />
        </span>
        {isEnabled ? (
          <Icon iconName="circle-check" className="shrink-0 text-xs text-green-500" />
        ) : (
          <Icon iconName="circle-pause" className="shrink-0 text-xs text-neutral-subtle" />
        )}
      </div>
      <div className="flex min-w-0 items-center gap-2 px-4">
        {isSlack ? (
          <Icon iconName="slack" iconStyle="brands" className="shrink-0 text-sm" />
        ) : (
          <Icon iconName="webhook" className="shrink-0 text-sm" />
        )}
        <span className="truncate">{getType(notification)}</span>
      </div>
      <div className="min-w-0 truncate px-4 text-neutral-subtle">
        <Truncate truncateLimit={24} text={destination} />
      </div>
      <div className="min-w-0 px-4 text-neutral-subtle">{getTarget(notification)}</div>
      <div className="min-w-0 px-4">
        <FiltersBadge filters={filters} />
      </div>
      <div className="min-w-0 px-4 text-neutral-subtle">{eventCount} events</div>
      <div className="flex items-center justify-end gap-1 px-4">
        <Button variant="outline" iconOnly color="neutral" size="sm" aria-label="Edit" onClick={handleEdit}>
          <Icon iconName="pen" iconStyle="regular" />
        </Button>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <Button variant="outline" iconOnly color="neutral" size="sm" aria-label="More actions">
              <Icon iconName="ellipsis" />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end">
            <DropdownMenu.Item
              icon={<Icon iconName={isEnabled ? 'circle-pause' : 'circle-play'} />}
              onSelect={onTogglePause}
            >
              {isEnabled ? 'Pause notification' : 'Resume notification'}
            </DropdownMenu.Item>
            <DropdownMenu.Item color="red" icon={<Icon iconName="trash" />} onSelect={onDelete}>
              Delete
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Root>
      </div>
    </div>
  )
}

function buildSlackPayload(rule: AlertRule, enabled: boolean): AlertRulePayload {
  return {
    name: rule.name,
    enabled,
    scope: rule.scope ?? 'ENVIRONMENT',
    slack_channel_id: rule.slack_channel_id,
    mentions: rule.mentions ?? [],
    project_ids: rule.project_ids,
    environment_ids: rule.environment_ids,
    cluster_ids: rule.cluster_ids ?? [],
    alert_deployment_failed: rule.alert_deployment_failed,
    alert_failure_loop: rule.alert_failure_loop,
    alert_recovered: rule.alert_recovered,
    alert_deployment_started: rule.alert_deployment_started ?? false,
    alert_deployment_cancelled: rule.alert_deployment_cancelled ?? false,
    alert_deployment_successful: rule.alert_deployment_successful ?? false,
    alert_cluster_deploy_failed: rule.alert_cluster_deploy_failed ?? false,
    alert_cluster_deploy_successful: rule.alert_cluster_deploy_successful ?? false,
    alert_cluster_credentials: rule.alert_cluster_credentials ?? false,
    alert_cluster_maintenance: rule.alert_cluster_maintenance ?? false,
    environment_types: rule.environment_types,
    message_template: rule.message_template,
  }
}

function NotificationsActionBar({
  selectedNotifications,
  organizationId,
  totalCount,
  onReset,
  onSelectAll,
}: {
  selectedNotifications: UnifiedNotification[]
  organizationId: string
  totalCount: number
  onReset: () => void
  onSelectAll: () => void
}) {
  const hasSelection = selectedNotifications.length > 0
  const { openModalConfirmation } = useModalConfirmation()
  const queryClient = useQueryClient()
  const { mutateAsync: deleteWebhook } = useDeleteWebhook()
  const { mutateAsync: editWebhook } = useEditWebhook()

  const invalidateSlackRules = () =>
    queryClient.invalidateQueries({ queryKey: slackBot.alertRules({ organizationId }).queryKey })

  const handleBulkSetEnabled = async (enabled: boolean) => {
    await Promise.allSettled(
      selectedNotifications.map((n) => {
        if (n.kind === 'slack') {
          return slackBotMutations.updateAlertRule({
            organizationId,
            ruleId: n.rule.id,
            payload: buildSlackPayload(n.rule, enabled),
          })
        }
        const w = n.webhook
        return editWebhook({
          organizationId,
          webhookId: w.id,
          webhookRequest: {
            kind: w.kind ?? OrganizationWebhookKindEnum.STANDARD,
            target_url: w.target_url ?? '',
            description: w.description,
            enabled,
            events: w.events ?? [],
            project_names_filter: w.project_names_filter ?? [],
            environment_types_filter: w.environment_types_filter ?? [],
          },
        })
      })
    )
    invalidateSlackRules()
    onReset()
  }

  const handleBulkDelete = () => {
    openModalConfirmation({
      title: `Delete ${selectedNotifications.length} ${pluralize(selectedNotifications.length, 'notification')}`,
      description: 'To confirm the deletion of your notifications, please type:',
      confirmationMethod: 'action',
      confirmationAction: 'delete',
      name: 'these notifications',
      action: async () => {
        await Promise.allSettled(
          selectedNotifications.map((n) => {
            if (n.kind === 'slack') {
              return slackBotMutations.deleteAlertRule({ organizationId, ruleId: n.rule.id })
            }
            return deleteWebhook({ organizationId, webhookId: n.webhook.id })
          })
        )
        invalidateSlackRules()
        onReset()
      },
    })
  }

  return (
    <div className="sticky bottom-4">
      <div className="relative">
        <div
          className={twMerge(
            'absolute bottom-4 left-1/2 w-[560px] -translate-x-1/2',
            hasSelection ? '' : 'h-0 overflow-hidden'
          )}
        >
          <div
            className={twMerge(
              'flex h-14 items-center justify-between rounded border border-neutral bg-surface-neutral pl-4 pr-3 text-sm font-medium text-neutral shadow-xl',
              hasSelection ? 'animate-action-bar-fade-in' : 'animate-action-bar-fade-out'
            )}
          >
            <span>
              {selectedNotifications.length} selected {pluralize(selectedNotifications.length, 'notification')}
            </span>
            <div className="flex items-center gap-2">
              {selectedNotifications.length < totalCount ? (
                <button className="px-2 text-ssm underline" type="button" onClick={onSelectAll}>
                  Select all
                </button>
              ) : (
                <button className="px-2 text-ssm underline" type="button" onClick={onReset}>
                  Unselect
                </button>
              )}
              <div className="flex gap-3">
                <Button size="md" variant="outline" className="items-center" onClick={() => handleBulkSetEnabled(true)}>
                  <Icon iconName="circle-play" />
                  Resume
                </Button>
                <Button size="md" variant="outline" className="items-center" onClick={() => handleBulkSetEnabled(false)}>
                  <Icon iconName="circle-pause" />
                  Pause
                </Button>
                <Button
                  size="md"
                  variant="outline"
                  className="items-center text-negative"
                  onClick={handleBulkDelete}
                >
                  <Icon iconName="trash" />
                  Delete
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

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
  const { data: webhooks = [] } = useWebhooks({ organizationId })

  const { data: alertRules = [] } = useQuery({
    ...queries.slackBot.alertRules({ organizationId }),
    enabled: !!SLACK_BOT_API_URL,
  })

  const { data: channels = [] } = useQuery({
    ...queries.slackBot.channels({ organizationId }),
    enabled: !!SLACK_BOT_API_URL,
  })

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

    // Apply type filter
    const typeFilter = filter.find((f) => f.key === 'type')?.value
    if (typeFilter) {
      items = items.filter((n) => getType(n) === typeFilter)
    }

    // Apply target filter
    const targetFilter = filter.find((f) => f.key === 'target')?.value
    if (targetFilter) {
      items = items.filter((n) => getTarget(n) === targetFilter)
    }

    // Apply search
    if (search.trim()) {
      const q = search.toLowerCase()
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

  if (alertRules.length === 0 && webhooks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center overflow-hidden rounded border border-dashed border-neutral bg-surface-neutral p-10 text-center">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-dashed border-neutral">
          <Icon iconName="bell" className="text-xl text-neutral-subtle" />
        </div>
        <p className="font-medium">No notifications configured yet</p>
        <p className="text-sm text-neutral-subtle">Add a notification to get alerted on deployment events.</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-neutral">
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
              notifications.length > 0 && selectedIds.size === notifications.length
                ? true
                : selectedIds.size > 0
                  ? 'indeterminate'
                  : false
            }
            onCheckedChange={(checked) => {
              if (checked === 'indeterminate') return
              if (checked) {
                setSelectedIds(new Set(notifications.map(getNotificationId)))
              } else {
                setSelectedIds(new Set())
              }
            }}
          />
        </div>
        <Table
          dataHead={dataHead}
          data={notifications}
          filter={filter}
          setFilter={setFilter}
          columnsWidth={columnsWidth}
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
          ) : null}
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

export function SettingsSlackIntegration() {
  useDocumentTitle('Notifications - Organization settings')
  const { organizationId = '' } = useParams({ strict: false })
  const [sheetState, setSheetState] = useState<{ open: boolean; edit?: EditNotification; defaultScope?: string }>({ open: false })
  const [filter, setFilter] = useState<TableFilterProps[]>([])
  const pricingClient = usePricingClient()

  const { data: installations = [] } = useQuery({
    ...queries.slackBot.installations({ organizationId }),
    enabled: !!SLACK_BOT_API_URL,
  })
  const hasSlackInstallation = installations.some((i) => i.active && !i.error_state)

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
          {hasSlackInstallation && (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <Button className={SETTINGS_HEADER_ACTION_CLASS_NAME} size="md">
                  <Icon iconName="circle-plus" iconStyle="regular" />
                  Add notification
                </Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Content align="end">
                <DropdownMenu.Item
                  icon={<Icon iconName="cube" />}
                  onSelect={() => setSheetState({ open: true, defaultScope: 'CLUSTER' })}
                >
                  Clusters
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  icon={<Icon iconName="layer-group" />}
                  onSelect={() => setSheetState({ open: true, defaultScope: 'ENVIRONMENT' })}
                >
                  Services
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Root>
          )}
        </div>

        <div>
          <div className="flex flex-col gap-6">
            {SLACK_BOT_API_URL && (
              <SlackWorkspaceBanner organizationId={organizationId} onConnectSlack={addToSlack} />
            )}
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
