import {
  type EnvironmentModeEnum as EnvironmentModeEnumType,
  OrganizationWebhookEventEnum,
  OrganizationWebhookKindEnum,
  type OrganizationWebhookResponse,
} from 'qovery-typescript-axios'
import { type ReactNode, useEffect, useState } from 'react'
import { IconEnum } from '@qovery/shared/enums'
import { type AlertRule } from '@qovery/shared/slack-bot/data-access'
import { Button, Heading, Icon, InputSelect, InputTags, InputText, InputTextArea, Section, Sheet } from '@qovery/shared/ui'
import { SLACK_BOT_API_URL } from '@qovery/shared/util-node-env'
import { useCreateWebhook } from '../hooks/use-create-webhook/use-create-webhook'
import { useEditWebhook } from '../hooks/use-edit-webhook/use-edit-webhook'
import { useSlackNotificationForm } from '../hooks/use-slack-notification-form/use-slack-notification-form'
import {
  SlackClusterEvents,
  SlackEnvironmentEvents,
  WebhookEvents,
  type WebhookEventsState,
} from './notification-events'
import { WEBHOOK_SECRET_UNCHANGED } from './notification-utils'
import { ENV_TYPES, SCOPE_OPTIONS } from './types'
import { VariableDropdown } from './variable-dropdown'

export type EditNotification =
  | { kind: 'slack'; rule: AlertRule }
  | { kind: 'webhook'; webhook: OrganizationWebhookResponse }

function NotificationSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 pt-6">
      <Heading level={3} className="text-sm font-medium leading-5 text-neutral">
        {title}
      </Heading>
      {children}
    </div>
  )
}

function SlackNotConnectedBanner({ organizationId }: { organizationId: string }) {
  const connectSlack = () => {
    if (!SLACK_BOT_API_URL) return
    window.location.href = `${SLACK_BOT_API_URL}/slack/install-url?org_id=${organizationId}`
  }

  return (
    <div className="flex items-center gap-4 rounded-lg border border-neutral bg-surface-neutral px-5 py-4">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-neutral">
        <Icon name={IconEnum.SLACK} className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-neutral">No Slack workspace connected</p>
        <p className="text-sm text-neutral-subtle">Connect Slack to pick a channel.</p>
      </div>
      <Button
        size="sm"
        variant="outline"
        color="neutralInverted"
        className="shrink-0 rounded-lg p-4"
        onClick={connectSlack}
      >
        <Icon name={IconEnum.SLACK} className="h-4 w-4" />
        Connect Slack
      </Button>
    </div>
  )
}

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

  // Shared name — owned by the sheet, passed to both Slack and Webhook submit
  const [notificationName, setNotificationName] = useState(editSlack?.name ?? editWebhook?.description ?? '')

  // Type selector
  const [notificationType, setNotificationType] = useState<string>(editNotification ? editNotification.kind : 'slack')

  // Slack form (hook)
  const slack = useSlackNotificationForm({
    organizationId,
    existingRule: editSlack,
    defaultScope,
    onSuccess: onClose,
  })

  // Webhook state
  const [webhookUrl, setWebhookUrl] = useState(editWebhook?.target_url ?? '')
  const [webhookSecret, setWebhookSecret] = useState('')
  const [webhookKind, setWebhookKind] = useState<string>(editWebhook?.kind ?? OrganizationWebhookKindEnum.STANDARD)

  // Track whether URL or kind changed — API rejects the "keep secret" sentinel when either changes
  const webhookConnectionChanged =
    isEditing && editWebhook
      ? webhookUrl.trim() !== (editWebhook.target_url ?? '') || webhookKind !== (editWebhook.kind ?? '')
      : false
  const [projectNamesTags, setProjectNamesTags] = useState<string[]>(editWebhook?.project_names_filter ?? [])
  const [webhookEnvTypes, setWebhookEnvTypes] = useState<string[]>(
    editWebhook ? editWebhook.environment_types_filter ?? [] : []
  )
  const [webhookEvents, setWebhookEvents] = useState<WebhookEventsState>({
    failure: editWebhook?.events?.includes(OrganizationWebhookEventEnum.FAILURE) ?? true,
    started: editWebhook?.events?.includes(OrganizationWebhookEventEnum.STARTED) ?? false,
    cancelled: editWebhook?.events?.includes(OrganizationWebhookEventEnum.CANCELLED) ?? false,
    successful: editWebhook?.events?.includes(OrganizationWebhookEventEnum.SUCCESSFUL) ?? false,
  })

  const { mutateAsync: createWebhook, isLoading: isLoadingCreateWebhook } = useCreateWebhook()
  const { mutateAsync: editWebhookMutation, isLoading: isLoadingEditWebhook } = useEditWebhook()

  const hasWebhookEvents =
    webhookEvents.failure || webhookEvents.started || webhookEvents.cancelled || webhookEvents.successful
  const canSubmit = notificationType === 'slack' ? slack.canSubmit : webhookUrl.trim() !== '' && hasWebhookEvents

  const saving = notificationType === 'slack' ? slack.saving : isLoadingCreateWebhook || isLoadingEditWebhook

  const handleSubmit = async () => {
    if (!canSubmit) return

    if (notificationType === 'slack') {
      slack.handleSubmit(notificationName)
    } else {
      const webhookEventsList: OrganizationWebhookEventEnum[] = []
      if (webhookEvents.failure) webhookEventsList.push(OrganizationWebhookEventEnum.FAILURE)
      if (webhookEvents.started) webhookEventsList.push(OrganizationWebhookEventEnum.STARTED)
      if (webhookEvents.cancelled) webhookEventsList.push(OrganizationWebhookEventEnum.CANCELLED)
      if (webhookEvents.successful) webhookEventsList.push(OrganizationWebhookEventEnum.SUCCESSFUL)

      const secretValue = webhookSecret
        ? webhookSecret
        : editWebhook?.target_secret_set && !webhookConnectionChanged
          ? WEBHOOK_SECRET_UNCHANGED
          : undefined

      const webhookRequest = {
        kind: webhookKind as OrganizationWebhookKindEnum,
        target_url: webhookUrl.trim(),
        target_secret: secretValue,
        description: notificationName.trim() || undefined,
        enabled: editWebhook?.enabled ?? true,
        events: webhookEventsList,
        project_names_filter: projectNamesTags,
        environment_types_filter: webhookEnvTypes as EnvironmentModeEnumType[],
      }

      try {
        if (isEditing && editWebhook) {
          await editWebhookMutation({
            organizationId,
            webhookId: editWebhook.id,
            webhookRequest,
          })
        } else {
          await createWebhook({ organizationId, webhookRequest })
        }
        onClose()
      } catch {
        // error handled by the hook's toast
      }
    }
  }

  const scopeLabel = slack.scope === 'CLUSTER' ? 'cluster' : 'service'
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

          <div className="flex flex-1 flex-col overflow-auto px-5 pb-5">
            {/* Notification settings */}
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
                disabled={isEditing || slack.scope === 'CLUSTER'}
                hint={slack.scope === 'CLUSTER' ? 'Cluster notifications are only available via Slack.' : undefined}
              />

              {notificationType === 'slack' && (
                <>
                  {!slack.hasInstallation ? (
                    <SlackNotConnectedBanner organizationId={organizationId} />
                  ) : (
                    <>
                      <InputSelect
                        portal
                        label="Channel"
                        options={slack.channelOptions}
                        value={slack.selectedChannel}
                        onChange={(value) => slack.setSelectedChannel(value as string)}
                        isSearchable
                      />
                      <InputSelect
                        portal
                        label="Mentions"
                        options={slack.slackUserOptions}
                        value={slack.mentions}
                        onChange={(value) => slack.setMentions(value as string[])}
                        isMulti
                        isSearchable
                        hint="Select Slack users to @mention when this rule fires."
                      />
                      {isEditing && (
                        <InputSelect
                          portal
                          label="Scope"
                          options={SCOPE_OPTIONS}
                          value={slack.scope}
                          onChange={(value) => slack.handleScopeChange(value as string)}
                          hint="Choose whether this rule monitors environments (services) or clusters."
                        />
                      )}
                    </>
                  )}
                </>
              )}

              {notificationType === 'webhook' && (
                <>
                  <InputText
                    label="URL"
                    name="webhook_url"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.currentTarget.value)}
                  />
                  <InputSelect
                    portal
                    label="Kind"
                    options={[
                      {
                        label: 'Standard',
                        value: OrganizationWebhookKindEnum.STANDARD,
                        icon: <Icon name={IconEnum.QOVERY} className="h-4 w-4" />,
                      },
                      {
                        label: 'Slack',
                        value: OrganizationWebhookKindEnum.SLACK,
                        icon: <Icon name={IconEnum.SLACK} className="h-4 w-4" />,
                      },
                    ]}
                    value={webhookKind}
                    onChange={(value) => setWebhookKind(value as string)}
                  />
                  <InputText
                    label="Secret"
                    name="webhook_secret"
                    type="password"
                    value={webhookSecret}
                    onChange={(e) => setWebhookSecret(e.currentTarget.value)}
                    hint={
                      isEditing && editWebhook?.target_secret_set
                        ? webhookConnectionChanged
                          ? 'URL or kind changed — please re-enter the secret.'
                          : 'Leave empty to keep the existing secret. Fill to replace it.'
                        : 'Optional. Sent in the Qovery-Signature header of every request.'
                    }
                  />
                </>
              )}
            </NotificationSection>

            {/* Filters */}
            <NotificationSection title="Filters">
              {notificationType === 'slack' && slack.scope === 'ENVIRONMENT' && (
                <>
                  <InputSelect
                    portal
                    label="Project"
                    options={slack.projectOptions}
                    value={slack.selectedProjectIds}
                    onChange={(value) => {
                      slack.setSelectedProjectIds(value as string[])
                      slack.setSelectedEnvironmentIds([])
                    }}
                    isMulti
                    isSearchable
                    hint="Leave empty to apply to all projects in the organization."
                  />
                  {slack.selectedProjectIds.length === 1 && (
                    <InputSelect
                      portal
                      label="Environment"
                      options={slack.environmentOptions}
                      value={slack.selectedEnvironmentIds}
                      onChange={(value) => slack.setSelectedEnvironmentIds(value as string[])}
                      isMulti
                      isSearchable
                      hint="Leave empty to apply to all environments in the selected project."
                    />
                  )}
                </>
              )}

              {notificationType === 'slack' && slack.scope === 'CLUSTER' && (
                <InputSelect
                  portal
                  label="Clusters"
                  options={slack.clusterOptions}
                  value={slack.selectedClusterIds}
                  onChange={(value) => slack.setSelectedClusterIds(value as string[])}
                  isMulti
                  isSearchable
                  hint="Leave empty to apply to all clusters in the organization."
                />
              )}

              {notificationType === 'webhook' && (
                <>
                  <InputTags
                    label="Project name filter"
                    tags={projectNamesTags}
                    onChange={(value) => setProjectNamesTags(value)}
                    placeholder="Add project name"
                  />
                  <p className="-mt-2 ml-3 text-xs text-neutral-subtle">
                    Webhook will be triggered only for projects whose names match or start with one of the values. Press
                    Enter to add.
                  </p>
                </>
              )}

              {notificationType === 'slack' && slack.scope === 'ENVIRONMENT' && (
                <InputSelect
                  portal
                  label="Environment type filter"
                  options={ENV_TYPES.map((t) => ({ label: t, value: t }))}
                  value={slack.envTypes}
                  onChange={(value) => slack.setEnvTypes(value as string[])}
                  isMulti
                  hint="Alerts will only fire for deployments on environments matching these types."
                />
              )}

              {notificationType === 'webhook' && (
                <InputSelect
                  portal
                  label="Environment type filter"
                  options={ENV_TYPES.map((t) => ({ label: t, value: t }))}
                  value={webhookEnvTypes}
                  onChange={(value) => setWebhookEnvTypes(value as string[])}
                  isMulti
                  hint="Alerts will only fire for deployments on environments matching these types."
                />
              )}
            </NotificationSection>

            {/* Events */}
            <NotificationSection title="Events">
              {notificationType === 'slack' && slack.scope === 'ENVIRONMENT' ? (
                <SlackEnvironmentEvents events={slack.slackEnvEvents} setEvents={slack.setSlackEnvEvents} />
              ) : notificationType === 'slack' && slack.scope === 'CLUSTER' ? (
                <SlackClusterEvents events={slack.slackClusterEvents} setEvents={slack.setSlackClusterEvents} />
              ) : (
                <WebhookEvents
                  events={webhookEvents}
                  setEvents={(patch) => setWebhookEvents((prev) => ({ ...prev, ...patch }))}
                />
              )}
            </NotificationSection>

            {notificationType === 'slack' && slack.scope === 'ENVIRONMENT' && (
              <NotificationSection title="Failure event message">
                <div className="relative">
                  <InputTextArea
                    label="Custom message (optional)"
                    name="custom_message"
                    value={slack.customMessage}
                    onChange={(e) => slack.setCustomMessage(e.currentTarget.value)}
                    ref={slack.textareaRef}
                    className="pr-12"
                  />
                  <VariableDropdown onInsert={slack.insertVariable} />
                </div>
                <p className="-mt-2 ml-3 text-xs text-neutral-subtle">
                  Customize the message sent when a deployment fails. Use the wand button to insert variables.
                </p>
              </NotificationSection>
            )}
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
