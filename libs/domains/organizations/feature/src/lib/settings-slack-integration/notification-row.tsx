import { useDeleteSlackAlertRule, useUpdateSlackAlertRule } from '@qovery/shared/slack-bot/feature'
import { Button, Checkbox, DropdownMenu, Icon, Tooltip, Truncate, useModalConfirmation } from '@qovery/shared/ui'
import { useDeleteWebhook } from '../hooks/use-delete-webhook/use-delete-webhook'
import { useEditWebhook } from '../hooks/use-edit-webhook/use-edit-webhook'
import { type EditNotification } from './notification-sheet'
import {
  type UnifiedNotification,
  buildSlackPayload,
  buildWebhookPayload,
  getDestination,
  getEventLabels,
  getFilters,
  getName,
  getTarget,
  getType,
} from './notification-utils'

function FiltersBadge({ filters }: { filters: string[] }) {
  const label = filters.length === 0 ? 'All' : filters.length === 1 ? filters[0] : `${filters.length} filters`

  const tag = (
    <span className="inline-flex items-center whitespace-nowrap rounded border border-neutral px-2 py-0.5 text-xs text-neutral">
      {label}
    </span>
  )

  if (filters.length <= 1) return tag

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
      {tag}
    </Tooltip>
  )
}

function EventsBadge({ events }: { events: string[] }) {
  const label = events.length === 0 ? 'None' : events.length === 1 ? events[0] : `${events.length} events`

  const tag = (
    <span className="inline-flex items-center whitespace-nowrap rounded border border-neutral px-2 py-0.5 text-xs text-neutral">
      {label}
    </span>
  )

  if (events.length <= 1) return tag

  return (
    <Tooltip
      content={
        <ul className="flex flex-col gap-1">
          {events.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      }
    >
      {tag}
    </Tooltip>
  )
}

export const COLUMNS_WIDTH = '4% 20% 10% 20% 12% 16% 10% 8%'

export function NotificationRow({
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
  const { mutate: editWebhook } = useEditWebhook()
  const updateSlackRule = useUpdateSlackAlertRule({
    organizationId,
    ruleId: notification.kind === 'slack' ? notification.rule.id : '',
  })

  const name = getName(notification)
  const destination = getDestination(notification)
  const filters = getFilters(notification, projects, clusters)
  const eventLabels = getEventLabels(notification)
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
      const webhookRequest = buildWebhookPayload(notification.webhook, !isEnabled)
      if (!webhookRequest) return
      editWebhook({
        organizationId,
        webhookId: notification.webhook.id,
        webhookRequest,
      })
    }
  }

  const isEnabled = isSlack ? notification.rule.enabled ?? true : notification.webhook.enabled

  return (
    <div
      className="grid h-14 items-center border-b border-neutral text-sm text-neutral last:border-b-0 hover:bg-surface-neutral-subtle"
      style={{ gridTemplateColumns: COLUMNS_WIDTH }}
    >
      <div className="flex items-center justify-center border-r border-neutral">
        <Checkbox checked={selected} onCheckedChange={() => onToggleSelect()} />
      </div>
      <div className="flex min-w-0 items-center gap-2 border-r border-neutral px-4">
        <span className="truncate font-medium">
          <Truncate truncateLimit={24} text={name} />
        </span>
        {isEnabled ? (
          <Icon iconName="circle-check" className="shrink-0 text-xs text-green-500" />
        ) : (
          <Icon iconName="circle-pause" className="shrink-0 text-xs text-neutral-subtle" />
        )}
      </div>
      <div className="flex min-w-0 items-center gap-2 border-r border-neutral px-4">
        {isSlack ? (
          <Icon iconName="slack" iconStyle="brands" className="shrink-0 text-sm" />
        ) : (
          <Icon iconName="webhook" className="shrink-0 text-sm" />
        )}
        <span className="truncate">{getType(notification)}</span>
      </div>
      <div className="min-w-0 truncate border-r border-neutral px-4 text-neutral-subtle">
        <Truncate truncateLimit={24} text={destination} />
      </div>
      <div className="min-w-0 border-r border-neutral px-4 text-neutral-subtle">{getTarget(notification)}</div>
      <div className="min-w-0 border-r border-neutral px-4">
        <FiltersBadge filters={filters} />
      </div>
      <div className="min-w-0 border-r border-neutral px-4">
        <EventsBadge events={eventLabels} />
      </div>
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
