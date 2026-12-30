import {
  type AlertReceiverCreationRequest,
  type AlertReceiverEditRequest,
  type AlertReceiverResponse,
  type EmailAlertReceiverCreationRequest,
  type EmailAlertReceiverEditRequest,
  type EmailAlertReceiverResponse,
  type SlackAlertReceiverCreationRequest,
  type SlackAlertReceiverEditRequest,
  type WebhookAlertReceiverCreationRequest,
  type WebhookAlertReceiverEditRequest,
} from 'qovery-typescript-axios'
import { Controller, FormProvider, useForm } from 'react-hook-form'
import { match } from 'ts-pattern'
import { Button, ExternalLink, InputSelect, InputText, InputToggle, ModalCrud } from '@qovery/shared/ui'
import { useCreateAlertReceiver } from '../../hooks/use-create-alert-receiver/use-create-alert-receiver'
import { useEditAlertReceiver } from '../../hooks/use-edit-alert-receiver/use-edit-alert-receiver'
import { useValidateAlertReceiver } from '../../hooks/use-validate-alert-receiver/use-validate-alert-receiver'

interface NotificationChannelModalProps {
  onClose: () => void
  organizationId: string
  alertReceiver?: AlertReceiverResponse
  type?: ChannelType
}

const CHANNEL_TYPE_OPTIONS = [
  { value: 'SLACK', label: 'Slack' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'WEBHOOK', label: 'Webhook' },
]
const DEFAULT_CHANNEL_NAME_BY_TYPE = {
  SLACK: 'Input slack channel',
  EMAIL: 'Email notifications',
  WEBHOOK: 'Webhook notifications',
} as const

const FAKE_PLACEHOLDER = 'fakewebhookurl'
const WEBHOOK_URL_MAX_LENGTH = 2048

type SlackFormData = {
  type: 'SLACK'
  name: string
  webhook_url?: string
  send_resolved: boolean
}

type EmailFormData = {
  type: 'EMAIL'
  name: string
  to: string
  from: string
  smarthost: string
  auth_username?: string
  auth_password?: string
  require_tls: boolean
  send_resolved: boolean
}

type WebhookFormData = {
  type: 'WEBHOOK'
  name: string
  webhook_url?: string
  send_resolved: boolean
}

type AlertReceiverFormData = SlackFormData | EmailFormData | WebhookFormData
type ChannelType = AlertReceiverFormData['type']

const validateWebhookUrl = (value: string | undefined, isEdit: boolean): true | string => {
  const url = value?.trim() ?? ''
  if (!url) {
    return isEdit || 'Please enter a webhook URL.'
  }
  if (!/^https:\/\//i.test(url)) {
    return 'Please enter an https:// URL.'
  }
  return url.length <= WEBHOOK_URL_MAX_LENGTH || `The URL must be ${WEBHOOK_URL_MAX_LENGTH} characters or fewer.`
}

const buildCreationPayload = (
  type: ChannelType,
  formData: AlertReceiverFormData,
  organizationId: string
): AlertReceiverCreationRequest => {
  return match(type)
    .with('SLACK', (): AlertReceiverCreationRequest => {
      const data = formData as SlackFormData
      const slackPayload: SlackAlertReceiverCreationRequest = {
        type: 'SLACK',
        name: data.name,
        description: 'Webhook for Qovery alerts',
        organization_id: organizationId,
        send_resolved: data.send_resolved,
        webhook_url: data.webhook_url ?? '',
      }
      return slackPayload as AlertReceiverCreationRequest
    })
    .with('EMAIL', (): AlertReceiverCreationRequest => {
      const data = formData as EmailFormData
      const emailPayload: EmailAlertReceiverCreationRequest = {
        type: 'EMAIL',
        name: data.name,
        description: 'Email notifications for Qovery alerts',
        organization_id: organizationId,
        send_resolved: data.send_resolved,
        to: data.to,
        from: data.from,
        smarthost: data.smarthost,
        auth_username: data.auth_username || null,
        auth_password: data.auth_password ?? '',
        require_tls: data.require_tls,
      }
      return emailPayload as AlertReceiverCreationRequest
    })
    .with('WEBHOOK', (): AlertReceiverCreationRequest => {
      const data = formData as WebhookFormData
      const webhookPayload: WebhookAlertReceiverCreationRequest = {
        type: 'WEBHOOK',
        name: data.name,
        description: 'Webhook notifications for Qovery alerts',
        organization_id: organizationId,
        send_resolved: data.send_resolved,
        webhook_url: data.webhook_url?.trim() ?? '',
      }
      return webhookPayload as AlertReceiverCreationRequest
    })
    .exhaustive()
}

const buildEditPayload = (
  type: ChannelType,
  formData: AlertReceiverFormData,
  alertReceiver: AlertReceiverResponse,
  secretValue?: string
): AlertReceiverEditRequest => {
  const existingDescription = alertReceiver.description ?? 'Notifications for Qovery alerts'
  // The API clears the labels missing from an edit request
  const existingLabels = {
    ...(alertReceiver.owner != null ? { owner: alertReceiver.owner } : {}),
    ...(alertReceiver.severity != null ? { severity: alertReceiver.severity } : {}),
  }

  return match(type)
    .with('SLACK', (): AlertReceiverEditRequest => {
      const data = formData as SlackFormData
      const slackPayload: SlackAlertReceiverEditRequest = {
        type: 'SLACK',
        name: data.name,
        description: existingDescription,
        send_resolved: data.send_resolved,
        ...existingLabels,
        ...(secretValue && secretValue.trim() !== '' ? { webhook_url: secretValue } : {}),
      }
      return slackPayload as AlertReceiverEditRequest
    })
    .with('EMAIL', (): AlertReceiverEditRequest => {
      const data = formData as EmailFormData
      const emailPayload: EmailAlertReceiverEditRequest = {
        type: 'EMAIL',
        name: data.name,
        description: existingDescription,
        send_resolved: data.send_resolved,
        to: data.to,
        from: data.from,
        smarthost: data.smarthost,
        auth_username: data.auth_username || null,
        require_tls: data.require_tls,
        ...existingLabels,
        ...(secretValue && secretValue !== FAKE_PLACEHOLDER ? { auth_password: secretValue } : {}),
      }
      return emailPayload as AlertReceiverEditRequest
    })
    .with('WEBHOOK', (): AlertReceiverEditRequest => {
      const data = formData as WebhookFormData
      const webhookPayload: WebhookAlertReceiverEditRequest = {
        type: 'WEBHOOK',
        name: data.name,
        description: existingDescription,
        send_resolved: data.send_resolved,
        ...existingLabels,
        ...(secretValue ? { webhook_url: secretValue } : {}),
      }
      return webhookPayload as AlertReceiverEditRequest
    })
    .exhaustive()
}

export function NotificationChannelModal({
  type,
  onClose,
  organizationId,
  alertReceiver,
}: NotificationChannelModalProps) {
  const isEdit = Boolean(alertReceiver)
  const { mutateAsync: editAlertReceiver, isLoading: isLoadingEditAlertReceiver } = useEditAlertReceiver({
    organizationId,
  })
  const { mutateAsync: createAlertReceiver, isLoading: isLoadingCreateAlertReceiver } = useCreateAlertReceiver({
    organizationId,
  })
  const { mutate: validateAlertReceiver, isLoading: isLoadingValidateAlertReceiver } = useValidateAlertReceiver()

  const receiverType: ChannelType = alertReceiver?.type ?? type ?? 'SLACK'

  const defaultValues = match(receiverType)
    .with('SLACK', () => ({
      type: 'SLACK' as const,
      name: alertReceiver?.name ?? DEFAULT_CHANNEL_NAME_BY_TYPE.SLACK,
      send_resolved: alertReceiver?.send_resolved ?? true,
      webhook_url: isEdit ? FAKE_PLACEHOLDER : undefined,
    }))
    .with('EMAIL', () => {
      const emailReceiver = alertReceiver as EmailAlertReceiverResponse | undefined
      return {
        type: 'EMAIL' as const,
        name: emailReceiver?.name ?? DEFAULT_CHANNEL_NAME_BY_TYPE.EMAIL,
        send_resolved: emailReceiver?.send_resolved ?? true,
        to: emailReceiver?.to ?? '',
        from: emailReceiver?.from ?? '',
        smarthost: emailReceiver?.smarthost ?? '',
        auth_username: emailReceiver?.auth_username ?? '',
        auth_password: isEdit ? FAKE_PLACEHOLDER : '',
        require_tls: emailReceiver?.require_tls ?? true,
      }
    })
    .with('WEBHOOK', () => ({
      type: 'WEBHOOK' as const,
      name: alertReceiver?.name ?? DEFAULT_CHANNEL_NAME_BY_TYPE.WEBHOOK,
      send_resolved: alertReceiver?.send_resolved ?? true,
      webhook_url: '',
    }))
    .exhaustive()

  const methods = useForm<AlertReceiverFormData>({
    mode: 'onChange',
    defaultValues,
  })
  const selectedReceiverType = type ?? methods.watch('type') ?? receiverType

  const handleSubmit = methods.handleSubmit(async (data) => {
    try {
      if (isEdit && alertReceiver) {
        const secretValue = match(selectedReceiverType)
          .with('SLACK', () => {
            const slackData = data as SlackFormData
            return slackData.webhook_url === FAKE_PLACEHOLDER ? undefined : slackData.webhook_url
          })
          .with('EMAIL', () => {
            const emailData = data as EmailFormData
            return emailData.auth_password === FAKE_PLACEHOLDER ? undefined : emailData.auth_password
          })
          .with('WEBHOOK', () => (data as WebhookFormData).webhook_url?.trim())
          .exhaustive()

        const payload = buildEditPayload(selectedReceiverType, data, alertReceiver, secretValue)

        await editAlertReceiver({ alertReceiverId: alertReceiver.id, payload })
      } else {
        const payload = buildCreationPayload(selectedReceiverType, data, organizationId)
        await createAlertReceiver({ payload })
      }

      onClose()
    } catch {
      // Never log or rethrow: the error holds the request body, with the webhook URL or SMTP password
    }
  })

  const handleSendTest = () =>
    match(selectedReceiverType)
      .with('SLACK', 'EMAIL', (channelType) => {
        if (isEdit && alertReceiver?.id) {
          validateAlertReceiver({
            alertReceiverId: alertReceiver.id,
            payload: {},
          })
        } else {
          const formData = methods.getValues()
          const payload = buildCreationPayload(channelType, formData, organizationId)
          validateAlertReceiver({
            payload: {
              alert_receiver: payload,
            },
          })
        }
      })
      .with('WEBHOOK', () => undefined)
      .exhaustive()

  const modalContent = match(selectedReceiverType)
    .with('SLACK', () => ({
      title: isEdit ? 'Edit channel' : 'New channel',
      description: isEdit ? undefined : (
        <>
          Select the Slack channel you want to add as a selectable notification channel for your alerts.{' '}
          <ExternalLink href="https://www.qovery.com/docs/configuration/integrations/slack" size="sm">
            How to configure it
          </ExternalLink>
        </>
      ),
    }))
    .with('EMAIL', () => ({
      title: isEdit ? 'Edit email' : 'New email',
      description: isEdit ? undefined : (
        <>
          Enter the email address you want to add as a selectable notification channel for your alerts.{' '}
          <ExternalLink href="https://www.qovery.com/docs/configuration/integrations/email" size="sm">
            How to configure it
          </ExternalLink>
        </>
      ),
    }))
    .with('WEBHOOK', () => ({
      title: isEdit ? 'Edit webhook' : 'New webhook',
      description: (
        <>
          Enter the HTTPS URL your alerts are sent to. Your clusters use it from their next deployment. Qovery can't
          send a test to a webhook: the first alert after that deployment shows it works.{' '}
          <ExternalLink href="https://www.qovery.com/docs/configuration/integrations/webhook" size="sm">
            How to configure it
          </ExternalLink>
        </>
      ),
    }))
    .exhaustive()

  return (
    <FormProvider {...methods}>
      <ModalCrud
        title={modalContent.title}
        description={modalContent.description}
        onClose={onClose}
        onSubmit={handleSubmit}
        loading={isLoadingEditAlertReceiver || isLoadingCreateAlertReceiver}
        isEdit={isEdit}
        submitLabel={isEdit ? 'Save' : 'Confirm creation'}
        bottomButtons={
          selectedReceiverType !== 'WEBHOOK' && (
            <Button
              type="button"
              onClick={handleSendTest}
              loading={isLoadingValidateAlertReceiver}
              className="mr-auto"
              variant="outline"
              color="neutral"
              size="lg"
            >
              Send test notification
            </Button>
          )
        }
      >
        <div className="flex flex-col gap-5">
          {!type && !isEdit && (
            <Controller
              name="type"
              control={methods.control}
              render={({ field, fieldState: { error } }) => (
                <InputSelect
                  label="Channel type"
                  value={field.value}
                  options={CHANNEL_TYPE_OPTIONS}
                  onChange={(nextValue) => {
                    if (Array.isArray(nextValue)) {
                      return
                    }

                    const previousType = field.value as ChannelType
                    const nextType = nextValue as ChannelType
                    const currentName = methods.getValues('name')
                    const previousDefaultName = DEFAULT_CHANNEL_NAME_BY_TYPE[previousType]

                    field.onChange(nextType)
                    methods.resetField('webhook_url', { defaultValue: '' })
                    methods.resetField('send_resolved')

                    if (!currentName || currentName === previousDefaultName) {
                      methods.setValue('name', DEFAULT_CHANNEL_NAME_BY_TYPE[nextType], {
                        shouldValidate: true,
                      })
                    }
                  }}
                  error={error?.message}
                />
              )}
            />
          )}
          <Controller
            name="name"
            control={methods.control}
            rules={{
              required: 'Please enter a display name.',
            }}
            render={({ field, fieldState: { error } }) => (
              <InputText
                className="mb-1"
                name={field.name}
                onChange={field.onChange}
                value={field.value}
                label="Display name"
                error={error?.message}
                hint="How it will be displayed on your Qovery interface"
              />
            )}
          />
          {match(selectedReceiverType)
            .with('SLACK', () => (
              <Controller
                key="webhook_url"
                name="webhook_url"
                control={methods.control}
                rules={{
                  required: !isEdit ? 'Please enter a webhook URL.' : false,
                  // react-hook-form merges rules on re-register: drop the webhook channel's after a type switch
                  validate: undefined,
                }}
                render={({ field, fieldState: { error } }) => (
                  <InputText
                    className="mb-1 [&_.absolute]:hidden"
                    name={field.name}
                    onChange={field.onChange}
                    value={field.value ?? ''}
                    type={isEdit ? 'password' : 'text'}
                    label="Webhook URL"
                    error={error?.message}
                  />
                )}
              />
            ))
            .with('EMAIL', () => (
              <>
                <Controller
                  key="to"
                  name="to"
                  control={methods.control}
                  rules={{
                    required: 'Please enter at least one email address.',
                    validate: (value) => {
                      const emails = value.split(',').map((e) => e.trim())
                      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
                      const allValid = emails.every((email) => emailRegex.test(email))
                      return allValid || 'Please enter valid email addresses'
                    },
                  }}
                  render={({ field, fieldState: { error } }) => (
                    <InputText
                      className="mb-1"
                      name={field.name}
                      label="To email"
                      value={field.value}
                      onChange={field.onChange}
                      error={error?.message}
                      placeholder="user@example.com"
                    />
                  )}
                />

                <Controller
                  key="from"
                  name="from"
                  control={methods.control}
                  rules={{
                    required: 'Please enter sender email address.',
                    pattern: {
                      value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                      message: 'Please enter a valid sender email',
                    },
                  }}
                  render={({ field, fieldState: { error } }) => (
                    <InputText
                      className="mb-1"
                      name={field.name}
                      label="From email"
                      hint="Email address that will appear as sender"
                      value={field.value}
                      onChange={field.onChange}
                      error={error?.message}
                      placeholder="alerts@yourcompany.com"
                    />
                  )}
                />

                <Controller
                  key="smarthost"
                  name="smarthost"
                  control={methods.control}
                  rules={{
                    required: 'Please enter SMTP server.',
                    pattern: {
                      value: /^[^:]+:\d+$/,
                      message: 'Format must be host:port (e.g., smtp.gmail.com:587)',
                    },
                  }}
                  render={({ field, fieldState: { error } }) => (
                    <InputText
                      className="mb-1"
                      name={field.name}
                      label="SMTP Server"
                      hint="Format: host:port"
                      value={field.value}
                      onChange={field.onChange}
                      error={error?.message}
                      placeholder="smtp.gmail.com:587"
                    />
                  )}
                />

                <Controller
                  key="auth_username"
                  name="auth_username"
                  control={methods.control}
                  render={({ field }) => (
                    <InputText
                      className="mb-1"
                      name={field.name}
                      label="SMTP Username"
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      placeholder="username@example.com"
                    />
                  )}
                />

                <Controller
                  key="auth_password"
                  name="auth_password"
                  control={methods.control}
                  rules={{ required: !isEdit ? 'Please enter SMTP password.' : false }}
                  render={({ field, fieldState: { error } }) => (
                    <InputText
                      className="mb-1"
                      name={field.name}
                      type="password"
                      label="SMTP Password"
                      hint={isEdit ? 'Leave empty to keep existing password' : undefined}
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      error={error?.message}
                    />
                  )}
                />

                <Controller
                  key="require_tls"
                  name="require_tls"
                  control={methods.control}
                  render={({ field }) => (
                    <InputToggle
                      name={field.name}
                      value={field.value}
                      onChange={field.onChange}
                      title="Require TLS"
                      description="Force TLS encryption for SMTP connection"
                      align="top"
                      small
                    />
                  )}
                />
              </>
            ))
            .with('WEBHOOK', () => (
              <>
                <Controller
                  key="webhook_url"
                  name="webhook_url"
                  control={methods.control}
                  rules={{ validate: (value) => validateWebhookUrl(value, isEdit) }}
                  render={({ field, fieldState: { error } }) => (
                    <InputText
                      className="ph-no-capture mb-1"
                      name={field.name}
                      type="text"
                      label="Webhook URL"
                      hint={
                        isEdit
                          ? "Leave empty to keep the saved URL. A new URL applies from each cluster's next deployment."
                          : 'HTTPS only. Qovery never shows it again.'
                      }
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      error={error?.message}
                      placeholder={isEdit ? undefined : 'https://hooks.example.com/alerts'}
                    />
                  )}
                />

                <Controller
                  key="send_resolved"
                  name="send_resolved"
                  control={methods.control}
                  render={({ field }) => (
                    <InputToggle
                      name={field.name}
                      value={field.value}
                      onChange={field.onChange}
                      title="Notify when resolved"
                      description="Also send a notification when the alert stops firing"
                      align="top"
                      small
                    />
                  )}
                />
              </>
            ))
            .exhaustive()}
        </div>
      </ModalCrud>
    </FormProvider>
  )
}

export default NotificationChannelModal
