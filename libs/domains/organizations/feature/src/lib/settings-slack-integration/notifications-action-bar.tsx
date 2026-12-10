import { useQueryClient } from '@tanstack/react-query'
import posthog from 'posthog-js'
import { useState } from 'react'
import { mutations } from '@qovery/domains/organizations/data-access'
import { slackBot, slackBotMutations } from '@qovery/shared/slack-bot/data-access'
import { Button, Icon, toast, useModalConfirmation } from '@qovery/shared/ui'
import { pluralize, twMerge } from '@qovery/shared/util-js'
import { queries } from '@qovery/state/util-queries'
import { type UnifiedNotification, buildSlackPayload, buildWebhookPayload } from './notification-utils'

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

  const invalidateWebhooks = () =>
    queryClient.invalidateQueries({ queryKey: queries.organizations.webhooks({ organizationId }).queryKey })

  const invalidateSlackRules = () =>
    queryClient.invalidateQueries({ queryKey: slackBot.alertRules({ organizationId }).queryKey })

  const handleBulkSetEnabled = async (enabled: boolean) => {
    setBulkPending(true)
    try {
      const results = await Promise.allSettled(
        selectedNotifications.map((n) => {
          if (n.kind === 'slack') {
            return slackBotMutations.updateAlertRule({
              organizationId,
              ruleId: n.rule.id,
              payload: buildSlackPayload(n.rule, enabled),
            })
          }
          const webhookRequest = buildWebhookPayload(n.webhook, enabled)
          if (!webhookRequest) return Promise.resolve()
          return mutations.editWebhook({
            organizationId,
            webhookId: n.webhook.id,
            webhookRequest,
          })
        })
      )
      const failedCount = results.filter((r) => r.status === 'rejected').length
      invalidateSlackRules()
      invalidateWebhooks()
      if (failedCount > 0) {
        toast('error', `Failed to update ${failedCount} ${pluralize(failedCount, 'notification')}`)
      } else {
        toast(
          'success',
          `${selectedNotifications.length} ${pluralize(selectedNotifications.length, 'notification')} ${enabled ? 'resumed' : 'paused'}`
        )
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
        const results = await Promise.allSettled(
          selectedNotifications.map((n) => {
            if (n.kind === 'slack') {
              return slackBotMutations.deleteAlertRule({ organizationId, ruleId: n.rule.id })
            }
            return mutations.deleteWebhook({ organizationId, webhookId: n.webhook.id })
          })
        )
        const failedCount = results.filter((r) => r.status === 'rejected').length
        invalidateSlackRules()
        invalidateWebhooks()
        if (failedCount > 0) {
          toast('error', `Failed to delete ${failedCount} ${pluralize(failedCount, 'notification')}`)
        } else {
          toast(
            'success',
            `${selectedNotifications.length} ${pluralize(selectedNotifications.length, 'notification')} deleted`
          )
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
