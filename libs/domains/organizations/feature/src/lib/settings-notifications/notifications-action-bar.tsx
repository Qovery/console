import { useQueryClient } from '@tanstack/react-query'
import posthog from 'posthog-js'
import { useState } from 'react'
import { slackBot } from '@qovery/shared/slack-bot/data-access'
import { Button, Icon, toast, useModalConfirmation } from '@qovery/shared/ui'
import { pluralize, twMerge } from '@qovery/shared/util-js'
import { queries } from '@qovery/state/util-queries'
import {
  type UnifiedNotification,
  deleteNotification,
  setNotificationEnabled,
  summarizeOutcomes,
} from './notification-utils'

function buildBulkToast(outcomes: ReturnType<typeof summarizeOutcomes>, action: string, pastTense: string) {
  if (outcomes.failed > 0 && outcomes.succeeded === 0 && outcomes.skipped === 0) {
    return {
      type: 'error' as const,
      message: `Failed to ${action} ${outcomes.failed} ${pluralize(outcomes.failed, 'notification')}`,
    }
  }
  const parts: string[] = []
  if (outcomes.succeeded > 0) parts.push(`${outcomes.succeeded} ${pastTense}`)
  if (outcomes.skipped > 0) parts.push(`${outcomes.skipped} skipped`)
  if (outcomes.failed > 0) parts.push(`${outcomes.failed} failed`)
  const hasAnyFailure = outcomes.failed > 0 || outcomes.skipped > 0
  return { type: (hasAnyFailure ? 'warning' : 'success') as 'warning' | 'success', message: parts.join(', ') }
}

export function NotificationsActionBar({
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
  const [bulkPending, setBulkPending] = useState(false)

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: queries.organizations.webhooks({ organizationId }).queryKey })
    queryClient.invalidateQueries({ queryKey: slackBot.alertRules({ organizationId }).queryKey })
  }

  const handleBulkSetEnabled = async (enabled: boolean) => {
    setBulkPending(true)
    try {
      const outcomes = await Promise.all(
        selectedNotifications.map((notification) => setNotificationEnabled({ notification, organizationId, enabled }))
      )
      invalidateAll()
      const summary = summarizeOutcomes(outcomes)
      const { type, message } = buildBulkToast(summary, enabled ? 'resume' : 'pause', enabled ? 'resumed' : 'paused')
      toast(type, message)
      if (summary.failed === 0 && summary.skipped === 0) {
        posthog.capture('bulk-notifications-updated', {
          organization_id: organizationId,
          enabled,
          count: selectedNotifications.length,
        })
        onReset()
      }
    } finally {
      setBulkPending(false)
    }
  }

  const handleBulkDelete = () => {
    openModalConfirmation({
      title: `Delete ${selectedNotifications.length} ${pluralize(selectedNotifications.length, 'notification')}`,
      description: 'To confirm the deletion of your notifications, please type:',
      confirmationMethod: 'action',
      confirmationAction: 'delete',
      name: 'these notifications',
      action: async () => {
        const outcomes = await Promise.all(
          selectedNotifications.map((notification) => deleteNotification({ notification, organizationId }))
        )
        invalidateAll()
        const summary = summarizeOutcomes(outcomes)
        const { type, message } = buildBulkToast(summary, 'delete', 'deleted')
        toast(type, message)
        if (summary.failed === 0) {
          posthog.capture('bulk-notifications-deleted', {
            organization_id: organizationId,
            count: selectedNotifications.length,
          })
          onReset()
        }
      },
    })
  }

  return (
    <div className="sticky bottom-4">
      <div className="relative">
        <div
          className={twMerge(
            'absolute bottom-4 left-1/2 w-full max-w-[560px] -translate-x-1/2 px-4',
            hasSelection ? '' : 'h-0 overflow-hidden'
          )}
        >
          <div
            className={twMerge(
              'flex flex-wrap items-center justify-between gap-2 rounded border border-neutral bg-surface-neutral px-4 py-3 text-sm font-medium text-neutral shadow-xl',
              hasSelection ? 'animate-action-bar-fade-in' : 'animate-action-bar-fade-out'
            )}
          >
            <span>
              {selectedNotifications.length} selected {pluralize(selectedNotifications.length, 'notification')}
            </span>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {selectedNotifications.length < totalCount ? (
                <button className="px-2 text-ssm underline" type="button" onClick={onSelectAll}>
                  Select all
                </button>
              ) : (
                <button className="px-2 text-ssm underline" type="button" onClick={onReset}>
                  Unselect
                </button>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  size="md"
                  variant="outline"
                  className="items-center"
                  disabled={bulkPending}
                  onClick={() => handleBulkSetEnabled(true)}
                >
                  <Icon iconName="circle-play" />
                  Resume
                </Button>
                <Button
                  size="md"
                  variant="outline"
                  className="items-center"
                  disabled={bulkPending}
                  onClick={() => handleBulkSetEnabled(false)}
                >
                  <Icon iconName="circle-pause" />
                  Pause
                </Button>
                <Button
                  size="md"
                  variant="outline"
                  className="items-center text-negative"
                  disabled={bulkPending}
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
