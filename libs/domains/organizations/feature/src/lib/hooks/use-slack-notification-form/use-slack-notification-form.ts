import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useClusters } from '@qovery/domains/clusters/feature'
import { useProjects } from '@qovery/domains/projects/feature'
import { type AlertRule, type AlertRulePayload } from '@qovery/shared/slack-bot/data-access'
import { useCreateSlackAlertRule, useUpdateSlackAlertRule } from '@qovery/shared/slack-bot/feature'
import { SLACK_BOT_API_URL } from '@qovery/shared/util-node-env'
import { queries } from '@qovery/state/util-queries'
import { type SlackClusterEventsState, type SlackEnvEvents } from '../../settings-slack-integration/notification-events'

export function useSlackNotificationForm({
  organizationId,
  existingRule,
  defaultScope,
  onSuccess,
}: {
  organizationId: string
  existingRule?: AlertRule
  defaultScope?: string
  onSuccess: () => void
}) {
  const DEFAULT_MESSAGE =
    '🚨 Deployment failed on {{environment_name}} ({{environment_type}}) in {{project_name}}. Failed services: {{failed_services}}. Triggered by {{triggered_by}}.'

  const [scope, setScope] = useState(existingRule?.scope ?? defaultScope ?? 'ENVIRONMENT')

  const [selectedChannel, setSelectedChannel] = useState(existingRule?.slack_channel_id ?? '')
  const customTextBlock = existingRule?.message_template?.find((b) => b.block_type === 'custom_text')
  const [customMessage, setCustomMessage] = useState(customTextBlock?.custom_text ?? DEFAULT_MESSAGE)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [mentions, setMentions] = useState<string[]>(existingRule?.mentions ?? [])

  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>(existingRule?.project_ids ?? [])
  const [selectedEnvironmentIds, setSelectedEnvironmentIds] = useState<string[]>(existingRule?.environment_ids ?? [])
  const [envTypes, setEnvTypes] = useState<string[]>(existingRule?.environment_types ?? ['PRODUCTION', 'STAGING'])

  const [selectedClusterIds, setSelectedClusterIds] = useState<string[]>(existingRule?.cluster_ids ?? [])

  const [slackEnvEvents, setSlackEnvEvents] = useState<SlackEnvEvents>({
    deploymentFailed: existingRule?.alert_deployment_failed ?? true,
    failureLoop: existingRule?.alert_failure_loop ?? true,
    recovered: existingRule?.alert_recovered ?? true,
    deploymentStarted: existingRule?.alert_deployment_started ?? false,
    deploymentCancelled: existingRule?.alert_deployment_cancelled ?? false,
    deploymentSuccessful: existingRule?.alert_deployment_successful ?? false,
  })

  const [slackClusterEvents, setSlackClusterEvents] = useState<SlackClusterEventsState>({
    deployFailed: existingRule?.alert_cluster_deploy_failed ?? true,
    deploySuccessful: existingRule?.alert_cluster_deploy_successful ?? false,
    credentials: existingRule?.alert_cluster_credentials ?? true,
    maintenance: existingRule?.alert_cluster_maintenance ?? false,
  })

  const { data: installations = [] } = useQuery({
    ...queries.slackBot.installations({ organizationId }),
    enabled: !!SLACK_BOT_API_URL,
  })
  const activeInstallations = installations.filter((i) => i.active && !i.error_state)
  const hasInstallation = activeInstallations.length > 0
  const firstInstallation = activeInstallations[0]

  const { data: channels = [] } = useQuery({
    ...queries.slackBot.channels({ organizationId }),
    enabled: hasInstallation,
  })

  const { data: slackUsers = [] } = useQuery({
    ...queries.slackBot.users({ organizationId }),
    enabled: hasInstallation,
  })

  const { data: projects } = useProjects({ organizationId })
  const { data: clusters } = useClusters({ organizationId })

  const projectIdForEnvs = selectedProjectIds.length === 1 ? selectedProjectIds[0] : ''
  const { data: environments } = useQuery({
    ...queries.environments.list({ projectId: projectIdForEnvs }),
    enabled: projectIdForEnvs !== '' && scope === 'ENVIRONMENT',
  })

  const createMutation = useCreateSlackAlertRule({
    organizationId,
    installationId: firstInstallation?.id ?? '',
  })
  const updateMutation = useUpdateSlackAlertRule({
    organizationId,
    ruleId: existingRule?.id ?? '',
  })

  const saving = createMutation.isLoading || updateMutation.isLoading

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
      setSlackClusterEvents({
        deployFailed: true,
        deploySuccessful: false,
        credentials: true,
        maintenance: false,
      })
    } else {
      setSelectedClusterIds([])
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
    hasInstallation &&
    selectedChannel !== '' &&
    (scope === 'CLUSTER' ? hasClusterEvents : envTypes.length > 0 && hasEnvEvents)

  const handleSubmit = (name: string) => {
    if (!canSubmit) return

    const isEnvScope = scope === 'ENVIRONMENT'
    const payload: AlertRulePayload = {
      name: name.trim(),
      enabled: existingRule?.enabled ?? true,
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
      message_template:
        isEnvScope && customMessage.trim()
          ? [
              { block_type: 'custom_text', enabled: true, custom_text: customMessage.trim() },
              { block_type: 'actions', enabled: true },
            ]
          : null,
    }

    if (existingRule) {
      updateMutation.mutate(payload, { onSuccess })
    } else {
      createMutation.mutate(payload, { onSuccess })
    }
  }

  const insertVariable = (variable: string) => {
    const textarea = textareaRef.current
    if (!textarea) {
      setCustomMessage((prev) => `${prev}{{${variable}}}`)
      return
    }
    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const insertion = `{{${variable}}}`
    const next = customMessage.slice(0, start) + insertion + customMessage.slice(end)
    setCustomMessage(next)
    requestAnimationFrame(() => {
      textarea.focus()
      const cursor = start + insertion.length
      textarea.setSelectionRange(cursor, cursor)
    })
  }

  return {
    scope,
    selectedChannel,
    setSelectedChannel,
    mentions,
    setMentions,
    selectedProjectIds,
    setSelectedProjectIds,
    selectedEnvironmentIds,
    setSelectedEnvironmentIds,
    envTypes,
    setEnvTypes,
    selectedClusterIds,
    setSelectedClusterIds,
    slackEnvEvents,
    setSlackEnvEvents: (patch: Partial<SlackEnvEvents>) => setSlackEnvEvents((prev) => ({ ...prev, ...patch })),
    slackClusterEvents,
    setSlackClusterEvents: (patch: Partial<SlackClusterEventsState>) =>
      setSlackClusterEvents((prev) => ({ ...prev, ...patch })),

    hasInstallation,
    channelOptions,
    slackUserOptions,
    projectOptions,
    environmentOptions,
    clusterOptions,

    customMessage,
    setCustomMessage,
    textareaRef,
    insertVariable,

    handleScopeChange,
    handleSubmit,
    canSubmit,
    saving,
  }
}
