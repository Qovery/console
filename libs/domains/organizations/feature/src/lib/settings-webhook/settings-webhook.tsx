import { useParams } from '@tanstack/react-router'
import { OrganizationWebhookKindEnum, type OrganizationWebhookResponse } from 'qovery-typescript-axios'
import { Suspense } from 'react'
import { SettingsHeading } from '@qovery/shared/console-shared'
import { IconEnum } from '@qovery/shared/enums'
import { SETTINGS_HEADER_ACTION_CLASS_NAME, useModal, useModalConfirmation } from '@qovery/shared/ui'
import { BlockContent, Button, Icon, InputToggle, Section, Skeleton, Tooltip, Truncate } from '@qovery/shared/ui'
import { dateUTCString, timeAgo } from '@qovery/shared/util-dates'
import { useDocumentTitle } from '@qovery/shared/util-hooks'
import { upperCaseFirstLetter } from '@qovery/shared/util-js'
import { useDeleteWebhook } from '../hooks/use-delete-webhook/use-delete-webhook'
import { useEditWebhook } from '../hooks/use-edit-webhook/use-edit-webhook'
import { useWebhooks } from '../hooks/use-webhooks/use-webhooks'
import WebhookCrudModal from './webhook-crud-modal/webhook-crud-modal'

const WEBHOOK_SECRET_UNCHANGED = 'SECRET_VALUE_UNCHANGED'

const WebhookSkeleton = () => (
  <BlockContent title="Webhook" classNameContent="p-0">
    {[0, 1, 2].map((index) => (
      <div key={index} className="flex items-center justify-between border-b border-neutral p-4 last:border-0">
        <div className="flex flex-col gap-1">
          <Skeleton width={320} height={16} show={true} />
          <Skeleton width={220} height={16} show={true} />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton width={32} height={18} show={true} />
          <Skeleton width={32} height={32} show={true} />
          <Skeleton width={32} height={32} show={true} />
        </div>
      </div>
    ))}
  </BlockContent>
)

const WebhookList = ({ organizationId }: { organizationId: string }) => {
  const fetchWebhooks = useWebhooks({ organizationId, suspense: true })
  const { mutateAsync: deleteWebhook } = useDeleteWebhook()
  const { openModal, closeModal } = useModal()
  const { openModalConfirmation } = useModalConfirmation()
  const { mutateAsync: editWebhook } = useEditWebhook()
  const webhooks = fetchWebhooks.data ?? []

  const openEdit = (webhook: OrganizationWebhookResponse) => {
    openModal({
      content: <WebhookCrudModal organizationId={organizationId} webhook={webhook} closeModal={closeModal} />,
    })
  }

  const onDelete = (webhook: OrganizationWebhookResponse) => {
    openModalConfirmation({
      title: 'Delete webhook',
      confirmationMethod: 'action',
      name: webhook.target_url || '',
      action: () => {
        try {
          deleteWebhook({ organizationId, webhookId: webhook.id })
        } catch (error) {
          console.error(error)
        }
      },
    })
  }

  const toggleWebhook = async (webhookId: string, enabled: boolean) => {
    const webhook = fetchWebhooks.data?.find((webhook) => webhook.id === webhookId)
    // The api-doc marks these fields optional on the response but required on the request
    if (!webhook?.kind || !webhook.target_url || !webhook.events) return

    try {
      await editWebhook({
        organizationId,
        webhookId,
        webhookRequest: {
          kind: webhook.kind,
          target_url: webhook.target_url,
          // The API never returns the secret: ask core to keep the stored one (only accepted when target_url and kind are unchanged)
          target_secret: webhook.target_secret_set ? WEBHOOK_SECRET_UNCHANGED : undefined,
          description: webhook.description,
          enabled,
          events: webhook.events,
          project_names_filter: webhook.project_names_filter,
          environment_types_filter: webhook.environment_types_filter,
        },
      })
    } catch (error) {
      console.error(error)
    }
  }

  return (
    <BlockContent title="Webhook" classNameContent="p-0">
      {webhooks.length > 0 ? (
        <ul className="flex flex-col">
          {webhooks.map((webhook) => (
            <li
              key={webhook.id}
              data-testid="webhook-row"
              className="flex items-center justify-between gap-x-4 gap-y-3 border-b border-neutral p-4 last:border-0 max-md:flex-wrap"
            >
              <div className="flex min-w-0 flex-col">
                <div className="mb-1 flex text-xs font-medium text-neutral max-md:break-all">
                  <Truncate truncateLimit={58} text={webhook.target_url || ''} />
                  {webhook.description && (
                    <Tooltip content={webhook.description}>
                      <div className="ml-1 cursor-pointer">
                        <Icon iconName="circle-info" iconStyle="regular" />
                      </div>
                    </Tooltip>
                  )}
                </div>
                <div className="flex gap-3 text-xs text-neutral-subtle">
                  <span className="flex gap-2">
                    <Icon
                      name={webhook.kind === OrganizationWebhookKindEnum.STANDARD ? IconEnum.QOVERY : IconEnum.SLACK}
                      className="h-4 w-4"
                    />{' '}
                    {upperCaseFirstLetter(webhook.kind)}
                  </span>
                  {webhook.updated_at && (
                    <span title={dateUTCString(webhook.updated_at)}>
                      Last updated {timeAgo(new Date(webhook.updated_at))} ago
                    </span>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <InputToggle
                  title={`${webhook.enabled ? 'Enabled' : 'Disabled'}`}
                  className={`${webhook.enabled ? 'mr-5' : 'mr-4'}`}
                  value={webhook.enabled}
                  small
                  onChange={(e) => toggleWebhook(webhook.id, e)}
                />
                <Button
                  data-testid="edit-webhook"
                  variant="outline"
                  iconOnly
                  color="neutral"
                  size="md"
                  onClick={() => openEdit(webhook)}
                >
                  <Icon iconName="gear" iconStyle="regular" />
                </Button>
                <Button
                  data-testid="delete-webhook"
                  variant="outline"
                  iconOnly
                  color="neutral"
                  size="md"
                  onClick={() => onDelete(webhook)}
                >
                  <Icon iconName="trash-can" iconStyle="regular" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="p-4 text-center">
          <Icon iconName="wave-pulse" className="text-neutral-subtle" />
          <p className="mt-1 text-xs font-medium text-neutral-subtle" data-testid="empty-webhook">
            No webhook found. <br /> Please add one.
          </p>
        </div>
      )}
    </BlockContent>
  )
}

export function SettingsWebhook() {
  useDocumentTitle('Webhooks - Organization settings')
  const { organizationId = '' } = useParams({ strict: false })
  const { openModal, closeModal } = useModal()

  const openAddNew = () => {
    openModal({
      content: <WebhookCrudModal organizationId={organizationId} closeModal={closeModal} />,
    })
  }

  return (
    <div className="w-full">
      <Section className="px-4 pb-8 pt-6 md:px-8">
        <div className="relative">
          <SettingsHeading
            title="Webhook"
            description="Qovery allows you to create webhooks at organization-level so that, when an event happens on an
              environment within your organization, you can get notified on external applications (for instance, Slack)."
          />
          <Button size="md" className={SETTINGS_HEADER_ACTION_CLASS_NAME} onClick={openAddNew}>
            <Icon iconName="circle-plus" iconStyle="regular" />
            Add new
          </Button>
        </div>
        <div className="max-w-content-with-navigation-left">
          <Suspense fallback={<WebhookSkeleton />}>
            <WebhookList organizationId={organizationId} />
          </Suspense>
        </div>
      </Section>
    </div>
  )
}
