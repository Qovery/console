import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { slackBot } from '@qovery/shared/slack-bot/data-access'
import {
  Badge,
  Button,
  Checkbox,
  DropdownMenu,
  Icon,
  Tooltip,
  Truncate,
  toast,
  useModalConfirmation,
} from '@qovery/shared/ui'
import { upperCaseFirstLetter } from '@qovery/shared/util-js'
import { queries } from '@qovery/state/util-queries'
import { type EditNotification } from './notification-sheet'
import {
  ENV_TYPES,
  type UnifiedNotification,
  deleteNotification,
  getDestination,
  getEventLabels,
  getFilters,
  getName,
  getTarget,
  getType,
  setNotificationEnabled,
} from './notification-utils'

const ENV_TYPE_SET = new Set<string>(ENV_TYPES)

const ENV_TYPE_BADGE: Record<string, { letter: string; color: 'red' | 'neutral' | 'purple' }> = {
  PRODUCTION: { letter: 'P', color: 'red' },
  STAGING: { letter: 'S', color: 'neutral' },
  DEVELOPMENT: { letter: 'D', color: 'neutral' },
  PREVIEW: { letter: 'E', color: 'purple' },
}

function FilterLabel({ filter }: { filter: string }) {
  const envBadge = ENV_TYPE_SET.has(filter) ? ENV_TYPE_BADGE[filter] : undefined
  if (envBadge) {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-neutral">
        <Badge
          size="sm"
          variant="outline"
          color={envBadge.color}
          className="h-4 w-4 justify-center rounded p-0 font-semibold"
        >
          {envBadge.letter}
        </Badge>
        {upperCaseFirstLetter(filter.toLowerCase())}
      </span>
    )
  }
  return <Badge size="sm">{filter}</Badge>
}

function FiltersBadge({ filters }: { filters: string[] }) {
  if (filters.length === 0) {
    return <Badge size="sm">All</Badge>
  }

  if (filters.length === 1) {
    return <FilterLabel filter={filters[0]} />
  }

  return (
    <Tooltip
      content={
        <ul className="flex flex-col gap-1">
          {filters.map((f) => (
            <li key={f}>{ENV_TYPE_SET.has(f) ? upperCaseFirstLetter(f.toLowerCase()) : f}</li>
          ))}
        </ul>
      }
    >
      <Badge size="sm">{filters.length} filters</Badge>
    </Tooltip>
  )
}

function EventsBadge({ events }: { events: string[] }) {
  const label = events.length === 0 ? 'None' : events.length === 1 ? events[0] : `${events.length} events`

  if (events.length <= 1) {
    return <Badge size="sm">{label}</Badge>
  }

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
      <Badge size="sm">{label}</Badge>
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
  const queryClient = useQueryClient()
  const [actionPending, setActionPending] = useState(false)

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: queries.organizations.webhooks({ organizationId }).queryKey })
    queryClient.invalidateQueries({ queryKey: slackBot.alertRules({ organizationId }).queryKey })
  }

  const name = getName(notification)
  const destination = getDestination(notification)
  const filters = getFilters(notification, projects, clusters)
  const eventLabels = getEventLabels(notification)
  const isSlack = notification.kind === 'slack'
  const isEnabled = isSlack ? notification.rule.enabled ?? true : notification.webhook.enabled

  const handleEdit = () => {
    if (isSlack) {
      onEdit({ kind: 'slack', rule: notification.rule })
    } else {
      onEdit({ kind: 'webhook', webhook: notification.webhook })
    }
  }

  const handleTogglePause = async () => {
    setActionPending(true)
    try {
      const outcome = await setNotificationEnabled({ notification, organizationId, enabled: !isEnabled })
      invalidateAll()
      if (outcome.status === 'success') {
        toast('success', `Notification ${!isEnabled ? 'resumed' : 'paused'}`)
      } else if (outcome.status === 'skipped') {
        toast('warning', outcome.reason)
      } else {
        toast('error', `Failed to ${!isEnabled ? 'resume' : 'pause'} notification`)
      }
    } finally {
      setActionPending(false)
    }
  }

  const handleDelete = () => {
    if (isSlack) {
      // Slack rules don't need confirmation — the action is easily reversible (re-create)
      setActionPending(true)
      deleteNotification({ notification, organizationId }).then((outcome) => {
        invalidateAll()
        if (outcome.status === 'success') {
          toast('success', 'Alert rule deleted')
        } else {
          toast('error', 'Failed to delete alert rule')
        }
        setActionPending(false)
      })
    } else {
      openModalConfirmation({
        title: 'Delete webhook',
        confirmationMethod: 'action',
        name: notification.webhook.target_url || '',
        action: async () => {
          const outcome = await deleteNotification({ notification, organizationId })
          invalidateAll()
          if (outcome.status === 'success') {
            toast('success', 'Webhook deleted')
          } else {
            toast('error', 'Failed to delete webhook')
          }
        },
      })
    }
  }

  return (
    <div
      className="grid h-14 items-center border-b border-neutral text-sm text-neutral last:border-b-0 hover:bg-surface-neutral-subtle"
      style={{ gridTemplateColumns: COLUMNS_WIDTH }}
    >
      <div className="flex items-center justify-center self-stretch border-r border-neutral">
        <Checkbox checked={selected} onCheckedChange={() => onToggleSelect()} />
      </div>
      <div className="flex min-w-0 items-center gap-2 self-stretch border-r border-neutral px-4">
        <span className="truncate font-medium">
          <Truncate truncateLimit={24} text={name} />
        </span>
        <Tooltip content={isEnabled ? 'Notification active' : 'Notification paused'}>
          <span className="shrink-0">
            {isEnabled ? (
              <Icon iconName="circle-check" className="text-xs text-positive" />
            ) : (
              <Icon iconName="circle-pause" className="text-xs text-neutral-subtle" />
            )}
          </span>
        </Tooltip>
      </div>
      <div className="flex min-w-0 items-center gap-2 self-stretch border-r border-neutral px-4">
        {isSlack ? (
          <Icon iconName="slack" iconStyle="brands" className="shrink-0 text-sm" />
        ) : (
          <Icon iconName="webhook" className="shrink-0 text-sm" />
        )}
        <span className="truncate">{getType(notification)}</span>
      </div>
      <div className="flex min-w-0 items-center self-stretch truncate border-r border-neutral px-4 text-neutral-subtle">
        <Truncate truncateLimit={24} text={destination} />
      </div>
      <div className="flex min-w-0 items-center self-stretch border-r border-neutral px-4 text-neutral-subtle">
        {getTarget(notification)}
      </div>
      <div className="flex min-w-0 items-center self-stretch border-r border-neutral px-4">
        <FiltersBadge filters={filters} />
      </div>
      <div className="flex min-w-0 items-center self-stretch border-r border-neutral px-4">
        <EventsBadge events={eventLabels} />
      </div>
      <div className="flex items-center justify-end gap-1 self-stretch px-4">
        <Button
          variant="outline"
          iconOnly
          color="neutral"
          size="sm"
          aria-label="Edit"
          disabled={actionPending}
          onClick={handleEdit}
        >
          <Icon iconName="pen" iconStyle="regular" />
        </Button>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <Button
              variant="outline"
              iconOnly
              color="neutral"
              size="sm"
              aria-label="More actions"
              disabled={actionPending}
            >
              <Icon iconName="ellipsis" />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end">
            <DropdownMenu.Item
              icon={<Icon iconName={isEnabled ? 'circle-pause' : 'circle-play'} />}
              onSelect={handleTogglePause}
              disabled={actionPending}
            >
              {isEnabled ? 'Pause notification' : 'Resume notification'}
            </DropdownMenu.Item>
            <DropdownMenu.Item
              color="red"
              icon={<Icon iconName="trash" />}
              onSelect={handleDelete}
              disabled={actionPending}
            >
              Delete
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Root>
      </div>
    </div>
  )
}
