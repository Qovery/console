import { type OrganizationWebhookResponse } from 'qovery-typescript-axios'
import { useCallback, useEffect, useRef, useState } from 'react'
import { type AlertRule } from '@qovery/shared/slack-bot/data-access'
import { Button, Heading, Icon, InputSelect, InputText, Section, Sheet } from '@qovery/shared/ui'
import { NotificationSection } from './notification-section'
import { type SlackFormHandle, type SlackFormState, SlackNotificationForm } from './slack-notification-form'
import { type WebhookFormHandle, type WebhookFormState, WebhookNotificationForm } from './webhook-notification-form'

export type EditNotification =
  | { kind: 'slack'; rule: AlertRule }
  | { kind: 'webhook'; webhook: OrganizationWebhookResponse }

export function NotificationSheet({
  organizationId,
  editNotification,
  defaultScope,
  onClose,
}: {
  organizationId: string
  editNotification?: EditNotification
  defaultScope?: string
  onClose: () => void
}) {
  const isEditing = !!editNotification
  const editSlack = editNotification?.kind === 'slack' ? editNotification.rule : undefined
  const editWebhook = editNotification?.kind === 'webhook' ? editNotification.webhook : undefined

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [])

  const [notificationName, setNotificationName] = useState(editSlack?.name ?? editWebhook?.description ?? '')
  const [notificationType, setNotificationType] = useState<string>(editNotification ? editNotification.kind : 'slack')

  // Form state reported by the active form
  const [slackState, setSlackState] = useState<SlackFormState>({
    canSubmit: false,
    saving: false,
    scope: defaultScope ?? 'ENVIRONMENT',
  })
  const [webhookState, setWebhookState] = useState<WebhookFormState>({ canSubmit: false, saving: false })

  const slackRef = useRef<SlackFormHandle>(null)
  const webhookRef = useRef<WebhookFormHandle>(null)

  const handleSlackStateChange = useCallback((state: SlackFormState) => setSlackState(state), [])
  const handleWebhookStateChange = useCallback((state: WebhookFormState) => setWebhookState(state), [])

  const canSubmit = notificationType === 'slack' ? slackState.canSubmit : webhookState.canSubmit
  const saving = notificationType === 'slack' ? slackState.saving : webhookState.saving
  const scope = slackState.scope

  const handleSubmit = () => {
    if (!canSubmit) return
    if (notificationType === 'slack') {
      slackRef.current?.submit(notificationName)
    } else {
      webhookRef.current?.submit(notificationName)
    }
  }

  const scopeLabel = scope === 'CLUSTER' ? 'cluster' : 'service'
  const title = isEditing ? 'Edit notification' : `Add ${scopeLabel} notification`
  const submitLabel = isEditing ? 'Save' : 'Create'

  const guardedClose = () => {
    if (!saving) onClose()
  }

  return (
    <div className="fixed inset-0 z-modal flex justify-end bg-background-overlay" onClick={guardedClose}>
      <div className="h-full" onClick={(event) => event.stopPropagation()}>
        <Sheet
          open
          role="dialog"
          aria-modal
          aria-label={title}
          className="flex w-[520px] max-w-[calc(100vw-24px)] flex-col shadow-none"
          onClose={guardedClose}
        >
          <header className="flex items-start justify-between gap-4 border-b border-neutral px-5 pb-4 pt-5">
            <Section className="min-w-0 gap-1">
              <Heading level={2} className="text-xl font-medium leading-7 text-neutral">
                {title}
              </Heading>
            </Section>
            <Button
              type="button"
              variant="plain"
              color="neutral"
              size="xs"
              iconOnly
              aria-label="Close"
              disabled={saving}
              onClick={guardedClose}
            >
              <Icon iconName="xmark" />
            </Button>
          </header>

          <div
            className="flex flex-1 flex-col overflow-auto px-5 pb-5"
            onScroll={() => {
              if (document.activeElement instanceof HTMLElement) {
                document.activeElement.blur()
              }
            }}
          >
            <NotificationSection title="Notification settings">
              <InputText
                label="Notification name"
                name="notification_name"
                value={notificationName}
                onChange={(e) => setNotificationName(e.currentTarget.value)}
              />

              <InputSelect
                portal
                label="Type"
                options={[
                  { label: 'Slack', value: 'slack' },
                  { label: 'Webhook', value: 'webhook' },
                ]}
                value={notificationType}
                onChange={(value) => setNotificationType(value as string)}
                disabled={isEditing || scope === 'CLUSTER'}
                hint={scope === 'CLUSTER' ? 'Cluster notifications are only available via Slack.' : undefined}
              />

              {notificationType === 'slack' && (
                <SlackNotificationForm
                  ref={slackRef}
                  organizationId={organizationId}
                  existingRule={editSlack}
                  defaultScope={defaultScope}
                  isEditing={isEditing}
                  onClose={onClose}
                  onStateChange={handleSlackStateChange}
                />
              )}

              {notificationType === 'webhook' && (
                <WebhookNotificationForm
                  ref={webhookRef}
                  organizationId={organizationId}
                  editWebhook={editWebhook}
                  onClose={onClose}
                  onStateChange={handleWebhookStateChange}
                />
              )}
            </NotificationSection>
          </div>

          <div className="flex justify-end gap-2 border-t border-neutral p-4">
            <Button type="button" variant="plain" color="neutral" size="md" disabled={saving} onClick={guardedClose}>
              Cancel
            </Button>
            <Button type="button" size="md" disabled={!canSubmit} loading={saving} onClick={handleSubmit}>
              {submitLabel}
            </Button>
          </div>
        </Sheet>
      </div>
    </div>
  )
}
