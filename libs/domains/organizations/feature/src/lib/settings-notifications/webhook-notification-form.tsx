import {
  type EnvironmentModeEnum as EnvironmentModeEnumType,
  OrganizationWebhookEventEnum,
  OrganizationWebhookKindEnum,
  type OrganizationWebhookResponse,
} from 'qovery-typescript-axios'
import { forwardRef, useEffect, useImperativeHandle, useState } from 'react'
import { IconEnum } from '@qovery/shared/enums'
import { Icon, InputSelect, InputTags, InputText } from '@qovery/shared/ui'
import { useCreateWebhook } from '../hooks/use-create-webhook/use-create-webhook'
import { useEditWebhook } from '../hooks/use-edit-webhook/use-edit-webhook'
import { WebhookEvents, type WebhookEventsState } from './notification-events'
import { NotificationSection } from './notification-section'
import { ENV_TYPES, WEBHOOK_SECRET_UNCHANGED } from './notification-utils'

export interface WebhookFormHandle {
  submit: (name: string) => void
}

export interface WebhookFormState {
  canSubmit: boolean
  saving: boolean
}

export const WebhookNotificationForm = forwardRef<
  WebhookFormHandle,
  {
    organizationId: string
    editWebhook?: OrganizationWebhookResponse
    onClose: () => void
    onStateChange: (state: WebhookFormState) => void
  }
>(function WebhookNotificationForm({ organizationId, editWebhook, onClose, onStateChange }, ref) {
  const isEditing = !!editWebhook

  const [webhookUrl, setWebhookUrl] = useState(editWebhook?.target_url ?? '')
  const [webhookSecret, setWebhookSecret] = useState('')
  const [webhookKind, setWebhookKind] = useState<string>(editWebhook?.kind ?? OrganizationWebhookKindEnum.STANDARD)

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
  const secretRequired = webhookConnectionChanged && !!editWebhook?.target_secret_set && webhookSecret.trim() === ''
  const canSubmit = webhookUrl.trim() !== '' && hasWebhookEvents && !secretRequired
  const saving = isLoadingCreateWebhook || isLoadingEditWebhook

  useEffect(() => {
    onStateChange({ canSubmit, saving })
  }, [canSubmit, saving, onStateChange])

  useImperativeHandle(ref, () => ({
    submit: async (name: string) => {
      if (!canSubmit) return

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
        description: name.trim() || undefined,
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
    },
  }))

  return (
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

      <NotificationSection title="Filters">
        <InputTags
          label="Project name filter"
          tags={projectNamesTags}
          onChange={(value) => setProjectNamesTags(value)}
          placeholder="Add project name"
        />
        <p className="-mt-2 ml-3 text-xs text-neutral-subtle">
          Webhook will be triggered only for projects whose names match or start with one of the values. Press Enter to
          add.
        </p>
        <InputSelect
          portal
          label="Environment type filter"
          options={ENV_TYPES.map((t) => ({ label: t, value: t }))}
          value={webhookEnvTypes}
          onChange={(value) => setWebhookEnvTypes(value as string[])}
          isMulti
          hint="Alerts will only fire for deployments on environments matching these types."
        />
      </NotificationSection>

      <NotificationSection title="Events">
        <WebhookEvents
          events={webhookEvents}
          setEvents={(patch) => setWebhookEvents((prev) => ({ ...prev, ...patch }))}
        />
      </NotificationSection>
    </>
  )
})
