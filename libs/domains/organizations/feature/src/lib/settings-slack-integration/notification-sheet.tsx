import { useQuery } from '@tanstack/react-query'
import {
  type EnvironmentModeEnum as EnvironmentModeEnumType,
  OrganizationWebhookEventEnum,
  OrganizationWebhookKindEnum,
  type OrganizationWebhookResponse,
} from 'qovery-typescript-axios'
import { type ReactNode, useEffect, useState } from 'react'
import { useClusters } from '@qovery/domains/clusters/feature'
import { useProjects } from '@qovery/domains/projects/feature'
import { IconEnum } from '@qovery/shared/enums'
import { type AlertRule, type AlertRulePayload } from '@qovery/shared/slack-bot/data-access'
import { useCreateSlackAlertRule, useUpdateSlackAlertRule } from '@qovery/shared/slack-bot/feature'
import {
  Button,
  Checkbox,
  Heading,
  Icon,
  InputSelect,
  InputTags,
  InputText,
  Section,
  Sheet,
} from '@qovery/shared/ui'
import { SLACK_BOT_API_URL } from '@qovery/shared/util-node-env'
import { queries } from '@qovery/state/util-queries'
import { useCreateWebhook } from '../hooks/use-create-webhook/use-create-webhook'
import { useEditWebhook } from '../hooks/use-edit-webhook/use-edit-webhook'
import { ENV_TYPES } from './types'

export type EditNotification =
  | { kind: 'slack'; rule: AlertRule }
  | { kind: 'webhook'; webhook: OrganizationWebhookResponse }

function NotificationSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 pt-4">
      <p className="text-sm font-medium leading-5 text-neutral">{title}</p>
      {children}
    </div>
  )
}

function EventRow({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex h-10 cursor-pointer items-center justify-between border-b border-neutral px-4 last:border-0">
      <span className="text-xs text-neutral">{label}</span>
      <Checkbox checked={checked} onCheckedChange={(v) => onChange(v === true)} />
    </label>
  )
}

function EventGroupHeader({
  label,
  allChecked,
  onChange,
}: {
  label: string
  allChecked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex h-10 cursor-pointer items-center justify-between border-b border-neutral bg-surface-neutral-component px-4">
      <span className="text-xs font-medium text-neutral">{label}</span>
      <Checkbox checked={allChecked} onCheckedChange={() => onChange(!allChecked)} />
    </label>
  )
}

function SlackNotConnectedBanner({ organizationId }: { organizationId: string }) {
  const connectSlack = () => {
    if (!SLACK_BOT_API_URL) return
    window.location.href = `${SLACK_BOT_API_URL}/slack/install-url?org_id=${organizationId}`
  }

  return (
    <div className="flex items-center gap-3 rounded border border-neutral p-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-neutral">
        <Icon iconName="slack" iconStyle="brands" className="text-sm" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-neutral">No Slack workspace connected</p>
        <p className="text-xs text-neutral-subtle">Connect Slack to pick a channel.</p>
      </div>
      <Button size="sm" className="shrink-0" onClick={connectSlack}>
        Connect Slack
      </Button>
    </div>
  )
}

function SlackEnvironmentEvents({
  events,
  setEvents,
}: {
  events: {
    deploymentFailed: boolean
    failureLoop: boolean
    recovered: boolean
    deploymentStarted: boolean
    deploymentCancelled: boolean
    deploymentSuccessful: boolean
  }
  setEvents: (patch: Partial<typeof events>) => void
}) {
  const allChecked =
    events.deploymentFailed &&
    events.failureLoop &&
    events.recovered &&
    events.deploymentStarted &&
    events.deploymentCancelled &&
    events.deploymentSuccessful

  return (
    <div className="flex flex-col rounded border border-neutral bg-surface-neutral text-xs text-neutral">
      <EventGroupHeader
        label="Deployment"
        allChecked={allChecked}
        onChange={(v) =>
          setEvents({
            deploymentFailed: v,
            failureLoop: v,
            recovered: v,
            deploymentStarted: v,
            deploymentCancelled: v,
            deploymentSuccessful: v,
          })
        }
      />
      <EventRow label="Deployment failed" checked={events.deploymentFailed} onChange={(v) => setEvents({ deploymentFailed: v })} />
      <EventRow label="Deployment started" checked={events.deploymentStarted} onChange={(v) => setEvents({ deploymentStarted: v })} />
      <EventRow label="Deployment cancelled" checked={events.deploymentCancelled} onChange={(v) => setEvents({ deploymentCancelled: v })} />
      <EventRow label="Deployment successful" checked={events.deploymentSuccessful} onChange={(v) => setEvents({ deploymentSuccessful: v })} />
      <EventRow label="Failure loop" checked={events.failureLoop} onChange={(v) => setEvents({ failureLoop: v })} />
      <EventRow label="Recovered" checked={events.recovered} onChange={(v) => setEvents({ recovered: v })} />
    </div>
  )
}

function SlackClusterEvents({
  events,
  setEvents,
}: {
  events: {
    deployFailed: boolean
    deploySuccessful: boolean
    credentials: boolean
    maintenance: boolean
  }
  setEvents: (patch: Partial<typeof events>) => void
}) {
  const allChecked = events.deployFailed && events.deploySuccessful && events.credentials && events.maintenance

  return (
    <div className="flex flex-col rounded border border-neutral bg-surface-neutral text-xs text-neutral">
      <EventGroupHeader
        label="Cluster"
        allChecked={allChecked}
        onChange={(v) =>
          setEvents({
            deployFailed: v,
            deploySuccessful: v,
            credentials: v,
            maintenance: v,
          })
        }
      />
      <EventRow label="Deploy failed" checked={events.deployFailed} onChange={(v) => setEvents({ deployFailed: v })} />
      <EventRow label="Deploy successful" checked={events.deploySuccessful} onChange={(v) => setEvents({ deploySuccessful: v })} />
      <EventRow label="Invalid credentials" checked={events.credentials} onChange={(v) => setEvents({ credentials: v })} />
      <EventRow label="Maintenance" checked={events.maintenance} onChange={(v) => setEvents({ maintenance: v })} />
    </div>
  )
}

function WebhookEvents({
  events,
  setEvents,
}: {
  events: { failure: boolean; started: boolean; cancelled: boolean; successful: boolean }
  setEvents: (patch: Partial<typeof events>) => void
}) {
  const allChecked = events.failure && events.started && events.cancelled && events.successful

  return (
    <div className="flex flex-col rounded border border-neutral bg-surface-neutral text-xs text-neutral">
      <EventGroupHeader
        label="Deployment"
        allChecked={allChecked}
        onChange={(v) => setEvents({ failure: v, started: v, cancelled: v, successful: v })}
      />
      <EventRow label="On failure" checked={events.failure} onChange={(v) => setEvents({ failure: v })} />
      <EventRow label="On start" checked={events.started} onChange={(v) => setEvents({ started: v })} />
      <EventRow label="On cancelled" checked={events.cancelled} onChange={(v) => setEvents({ cancelled: v })} />
      <EventRow label="On success" checked={events.successful} onChange={(v) => setEvents({ successful: v })} />
    </div>
  )
}

const SCOPE_OPTIONS = [
  { label: 'Environment', value: 'ENVIRONMENT' },
  { label: 'Cluster', value: 'CLUSTER' },
]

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

  // Notification settings
  const [notificationName, setNotificationName] = useState(
    editSlack?.name ?? editWebhook?.description ?? ''
  )
  const [notificationType, setNotificationType] = useState<string>(
    editNotification ? editNotification.kind : 'slack'
  )

  // Slack scope
  const [scope, setScope] = useState(editSlack?.scope ?? defaultScope ?? 'ENVIRONMENT')

  // Slack settings
  const [selectedChannel, setSelectedChannel] = useState(editSlack?.slack_channel_id ?? '')
  const [mentions, setMentions] = useState<string[]>(editSlack?.mentions ?? [])

  // Webhook settings
  const [webhookUrl, setWebhookUrl] = useState(editWebhook?.target_url ?? '')
  const [webhookSecret, setWebhookSecret] = useState('')
  const [webhookKind, setWebhookKind] = useState<string>(
    editWebhook?.kind ?? OrganizationWebhookKindEnum.STANDARD
  )

  // Slack environment filters
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>(editSlack?.project_ids ?? [])
  const [selectedEnvironmentIds, setSelectedEnvironmentIds] = useState<string[]>(editSlack?.environment_ids ?? [])

  // Slack cluster filters
  const [selectedClusterIds, setSelectedClusterIds] = useState<string[]>(editSlack?.cluster_ids ?? [])

  // Webhook filters
  const [projectNamesTags, setProjectNamesTags] = useState<string[]>(editWebhook?.project_names_filter ?? [])

  // Shared filter
  const [envTypes, setEnvTypes] = useState<string[]>(
    editSlack?.environment_types ?? editWebhook?.environment_types_filter ?? ['PRODUCTION', 'STAGING']
  )

  // Slack environment events
  const [slackEnvEvents, setSlackEnvEvents] = useState({
    deploymentFailed: editSlack?.alert_deployment_failed ?? true,
    failureLoop: editSlack?.alert_failure_loop ?? true,
    recovered: editSlack?.alert_recovered ?? true,
    deploymentStarted: editSlack?.alert_deployment_started ?? false,
    deploymentCancelled: editSlack?.alert_deployment_cancelled ?? false,
    deploymentSuccessful: editSlack?.alert_deployment_successful ?? false,
  })

  // Slack cluster events
  const [slackClusterEvents, setSlackClusterEvents] = useState({
    deployFailed: editSlack?.alert_cluster_deploy_failed ?? true,
    deploySuccessful: editSlack?.alert_cluster_deploy_successful ?? false,
    credentials: editSlack?.alert_cluster_credentials ?? true,
    maintenance: editSlack?.alert_cluster_maintenance ?? false,
  })

  // Webhook events
  const [webhookEvents, setWebhookEvents] = useState({
    failure: editWebhook?.events?.includes(OrganizationWebhookEventEnum.FAILURE) ?? true,
    started: editWebhook?.events?.includes(OrganizationWebhookEventEnum.STARTED) ?? false,
    cancelled: editWebhook?.events?.includes(OrganizationWebhookEventEnum.CANCELLED) ?? false,
    successful: editWebhook?.events?.includes(OrganizationWebhookEventEnum.SUCCESSFUL) ?? false,
  })

  // Slack queries
  const { data: installations = [] } = useQuery({
    ...queries.slackBot.installations({ organizationId }),
    enabled: !!SLACK_BOT_API_URL,
  })
  const activeInstallations = installations.filter((i) => i.active && !i.error_state)
  const hasInstallation = activeInstallations.length > 0
  const firstInstallation = activeInstallations[0]

  const { data: channels = [] } = useQuery({
    ...queries.slackBot.channels({ organizationId }),
    enabled: hasInstallation && notificationType === 'slack',
  })

  const { data: slackUsers = [] } = useQuery({
    ...queries.slackBot.users({ organizationId }),
    enabled: hasInstallation && notificationType === 'slack',
  })

  // Projects
  const { data: projects } = useProjects({ organizationId })

  // Clusters
  const { data: clusters } = useClusters({ organizationId })

  // Environments (only when 1 project selected, for Slack environment scope)
  const projectIdForEnvs = selectedProjectIds.length === 1 ? selectedProjectIds[0] : ''
  const { data: environments } = useQuery({
    ...queries.environments.list({ projectId: projectIdForEnvs }),
    enabled: projectIdForEnvs !== '' && notificationType === 'slack' && scope === 'ENVIRONMENT',
  })

  // Mutations
  const createSlackAlertRule = useCreateSlackAlertRule({
    organizationId,
    installationId: firstInstallation?.id ?? '',
  })

  const updateSlackAlertRule = useUpdateSlackAlertRule({
    organizationId,
    ruleId: editSlack?.id ?? '',
  })

  const { mutateAsync: createWebhook, isLoading: isLoadingCreateWebhook } = useCreateWebhook()
  const { mutateAsync: editWebhookMutation, isLoading: isLoadingEditWebhook } = useEditWebhook()

  const saving =
    createSlackAlertRule.isLoading ||
    updateSlackAlertRule.isLoading ||
    isLoadingCreateWebhook ||
    isLoadingEditWebhook

  const channelOptions = channels.map((ch) => ({
    label: `${ch.is_private ? '🔒 ' : '# '}${ch.name}`,
    value: ch.id,
  }))

  const slackUserOptions = slackUsers.map((u) => ({
    label: u.profile.display_name || u.real_name || u.name,
    value: u.id,
  }))

  const projectOptions = (projects ?? []).map((p) => ({
    label: p.name,
    value: p.id,
  }))

  const environmentOptions = (environments ?? []).map((e) => ({
    label: e.name,
    value: e.id,
  }))

  const clusterOptions = (clusters ?? []).map((c) => ({
    label: c.name,
    value: c.id,
  }))

  const handleScopeChange = (newScope: string) => {
    setScope(newScope)
    if (newScope === 'CLUSTER') {
      setSelectedProjectIds([])
      setSelectedEnvironmentIds([])
      setEnvTypes(['PRODUCTION', 'STAGING'])
      setSlackEnvEvents({
        deploymentFailed: true,
        failureLoop: true,
        recovered: true,
        deploymentStarted: false,
        deploymentCancelled: false,
        deploymentSuccessful: false,
      })
    } else {
      setSelectedClusterIds([])
      setSlackClusterEvents({
        deployFailed: false,
        deploySuccessful: false,
        credentials: false,
        maintenance: false,
      })
    }
  }

  const hasEnvEvents =
    slackEnvEvents.deploymentFailed ||
    slackEnvEvents.failureLoop ||
    slackEnvEvents.recovered ||
    slackEnvEvents.deploymentStarted ||
    slackEnvEvents.deploymentCancelled ||
    slackEnvEvents.deploymentSuccessful
  const hasClusterEvents =
    slackClusterEvents.deployFailed ||
    slackClusterEvents.deploySuccessful ||
    slackClusterEvents.credentials ||
    slackClusterEvents.maintenance
  const canSubmit =
    notificationType === 'slack'
      ? hasInstallation && selectedChannel !== '' && (scope === 'CLUSTER' ? hasClusterEvents : envTypes.length > 0 && hasEnvEvents)
      : webhookUrl.trim() !== ''

  const handleSubmit = async () => {
    if (!canSubmit) return

    if (notificationType === 'slack') {
      const isEnvScope = scope === 'ENVIRONMENT'
      const payload: AlertRulePayload = {
        name: notificationName.trim(),
        enabled: editSlack?.enabled ?? true,
        scope,
        slack_channel_id: selectedChannel,
        mentions,
        project_ids: isEnvScope ? selectedProjectIds : [],
        environment_ids: isEnvScope ? selectedEnvironmentIds : [],
        cluster_ids: !isEnvScope ? selectedClusterIds : [],
        alert_deployment_failed: isEnvScope ? slackEnvEvents.deploymentFailed : false,
        alert_failure_loop: isEnvScope ? slackEnvEvents.failureLoop : false,
        alert_recovered: isEnvScope ? slackEnvEvents.recovered : false,
        alert_deployment_started: isEnvScope ? slackEnvEvents.deploymentStarted : false,
        alert_deployment_cancelled: isEnvScope ? slackEnvEvents.deploymentCancelled : false,
        alert_deployment_successful: isEnvScope ? slackEnvEvents.deploymentSuccessful : false,
        alert_cluster_deploy_failed: !isEnvScope ? slackClusterEvents.deployFailed : false,
        alert_cluster_deploy_successful: !isEnvScope ? slackClusterEvents.deploySuccessful : false,
        alert_cluster_credentials: !isEnvScope ? slackClusterEvents.credentials : false,
        alert_cluster_maintenance: !isEnvScope ? slackClusterEvents.maintenance : false,
        environment_types: isEnvScope ? envTypes : [],
        message_template: editSlack?.message_template ?? null,
      }

      if (isEditing) {
        updateSlackAlertRule.mutate(payload, { onSuccess: onClose })
      } else {
        createSlackAlertRule.mutate(payload, { onSuccess: onClose })
      }
    } else {
      const webhookEventsList: OrganizationWebhookEventEnum[] = []
      if (webhookEvents.failure) webhookEventsList.push(OrganizationWebhookEventEnum.FAILURE)
      if (webhookEvents.started) webhookEventsList.push(OrganizationWebhookEventEnum.STARTED)
      if (webhookEvents.cancelled) webhookEventsList.push(OrganizationWebhookEventEnum.CANCELLED)
      if (webhookEvents.successful) webhookEventsList.push(OrganizationWebhookEventEnum.SUCCESSFUL)

      const webhookRequest = {
        kind: webhookKind as OrganizationWebhookKindEnum,
        target_url: webhookUrl.trim(),
        target_secret: webhookSecret || undefined,
        description: notificationName.trim() || undefined,
        enabled: editWebhook?.enabled ?? true,
        events: webhookEventsList,
        project_names_filter: projectNamesTags,
        environment_types_filter: envTypes as EnvironmentModeEnumType[],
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

  const scopeLabel = scope === 'CLUSTER' ? 'cluster' : 'service'
  const title = isEditing ? 'Edit notification' : `Add ${scopeLabel} notification`
  const submitLabel = isEditing ? 'Save' : 'Create'

  return (
    <div className="fixed inset-0 z-modal flex justify-end bg-background-overlay" onClick={onClose}>
      <div className="h-full" onClick={(event) => event.stopPropagation()}>
        <Sheet
          open
          role="dialog"
          aria-modal
          className="flex w-[520px] max-w-[calc(100vw-24px)] flex-col shadow-none"
          onClose={onClose}
        >
          <header className="flex items-start justify-between gap-4 border-b border-neutral px-5 pb-4 pt-5">
            <Section className="min-w-0 gap-1">
              <Heading level={2} className="text-xl font-medium leading-7 text-neutral">
                {title}
              </Heading>
            </Section>
            <Button type="button" variant="plain" color="neutral" size="xs" iconOnly aria-label="Close" onClick={onClose}>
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
                <>
                  {!hasInstallation ? (
                    <SlackNotConnectedBanner organizationId={organizationId} />
                  ) : (
                    <>
                      <InputSelect
                        label="Channel"
                        options={channelOptions}
                        value={selectedChannel}
                        onChange={(value) => setSelectedChannel(value as string)}
                        isSearchable
                      />
                      <InputSelect
                        label="Mentions"
                        options={slackUserOptions}
                        value={mentions}
                        onChange={(value) => setMentions(value as string[])}
                        isMulti
                        isSearchable
                        hint="Select Slack users to @mention when this rule fires."
                      />
                      {isEditing && (
                        <InputSelect
                          label="Scope"
                          options={SCOPE_OPTIONS}
                          value={scope}
                          onChange={(value) => handleScopeChange(value as string)}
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
                        ? 'Leave empty to keep the existing secret. Fill to replace it.'
                        : 'Optional. Sent in the Qovery-Signature header of every request.'
                    }
                  />
                </>
              )}
            </NotificationSection>

            {/* Filters */}
            <NotificationSection title="Filters">
              {notificationType === 'slack' && scope === 'ENVIRONMENT' && (
                <>
                  <InputSelect
                    label="Project"
                    options={projectOptions}
                    value={selectedProjectIds}
                    onChange={(value) => {
                      setSelectedProjectIds(value as string[])
                      setSelectedEnvironmentIds([])
                    }}
                    isMulti
                    isSearchable
                    hint="Leave empty to apply to all projects in the organization."
                  />
                  {selectedProjectIds.length === 1 && (
                    <InputSelect
                      label="Environment"
                      options={environmentOptions}
                      value={selectedEnvironmentIds}
                      onChange={(value) => setSelectedEnvironmentIds(value as string[])}
                      isMulti
                      isSearchable
                      hint="Leave empty to apply to all environments in the selected project."
                    />
                  )}
                </>
              )}

              {notificationType === 'slack' && scope === 'CLUSTER' && (
                <InputSelect
                  label="Clusters"
                  options={clusterOptions}
                  value={selectedClusterIds}
                  onChange={(value) => setSelectedClusterIds(value as string[])}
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

              {(notificationType !== 'slack' || scope === 'ENVIRONMENT') && (
                <InputSelect
                  label="Environment type filter"
                  options={ENV_TYPES.map((t) => ({ label: t, value: t }))}
                  value={envTypes}
                  onChange={(value) => setEnvTypes(value as string[])}
                  isMulti
                  hint="Alerts will only fire for deployments on environments matching these types."
                />
              )}
            </NotificationSection>

            {/* Events */}
            <NotificationSection title="Events">
              {notificationType === 'slack' && scope === 'ENVIRONMENT' ? (
                <SlackEnvironmentEvents
                  events={slackEnvEvents}
                  setEvents={(patch) => setSlackEnvEvents((prev) => ({ ...prev, ...patch }))}
                />
              ) : notificationType === 'slack' && scope === 'CLUSTER' ? (
                <SlackClusterEvents
                  events={slackClusterEvents}
                  setEvents={(patch) => setSlackClusterEvents((prev) => ({ ...prev, ...patch }))}
                />
              ) : (
                <WebhookEvents
                  events={webhookEvents}
                  setEvents={(patch) => setWebhookEvents((prev) => ({ ...prev, ...patch }))}
                />
              )}
            </NotificationSection>
          </div>

          <div className="flex justify-end gap-2 border-t border-neutral p-4">
            <Button type="button" variant="plain" color="neutral" size="md" onClick={onClose}>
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
