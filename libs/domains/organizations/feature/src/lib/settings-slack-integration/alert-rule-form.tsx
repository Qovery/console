import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useClusters } from '@qovery/domains/clusters/feature'
import { useProjects } from '@qovery/domains/projects/feature'
import { type AlertRule, type AlertRulePayload } from '@qovery/shared/slack-bot/data-access'
import { useCreateSlackAlertRule, useUpdateSlackAlertRule } from '@qovery/shared/slack-bot/feature'
import { Button, InputSelect, InputText, InputTextArea, InputToggle, Skeleton, useModal } from '@qovery/shared/ui'
import { queries } from '@qovery/state/util-queries'
import { ENV_TYPES } from './types'
import { VariableDropdown } from './variable-dropdown'

const SCOPE_OPTIONS = [
  { label: 'Environment', value: 'ENVIRONMENT' },
  { label: 'Cluster', value: 'CLUSTER' },
]

export function AlertRuleForm({
  organizationId,
  installationId,
  existingRule,
  onSaved,
  onCancel,
}: {
  organizationId: string
  installationId: string
  existingRule?: AlertRule
  onSaved: () => void
  onCancel: () => void
}) {
  const isEditing = !!existingRule
  const customTextBlock = existingRule?.message_template?.find((b) => b.block_type === 'custom_text')

  const [ruleName, setRuleName] = useState(existingRule?.name ?? '')
  const [nameManuallyEdited, setNameManuallyEdited] = useState(!!existingRule?.name)
  const [selectedChannel, setSelectedChannel] = useState(existingRule?.slack_channel_id ?? '')
  const [scope, setScope] = useState(existingRule?.scope ?? 'ENVIRONMENT')

  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>(existingRule?.project_ids ?? [])
  const [selectedEnvironmentIds, setSelectedEnvironmentIds] = useState<string[]>(existingRule?.environment_ids ?? [])
  const [mentionTags, setMentionTags] = useState<string[]>(existingRule?.mentions ?? [])
  const [alertFailed, setAlertFailed] = useState(existingRule?.alert_deployment_failed ?? true)
  const [alertLoop, setAlertLoop] = useState(existingRule?.alert_failure_loop ?? true)
  const [alertRecovered, setAlertRecovered] = useState(existingRule?.alert_recovered ?? true)
  const [alertStarted, setAlertStarted] = useState(existingRule?.alert_deployment_started ?? false)
  const [alertCancelled, setAlertCancelled] = useState(existingRule?.alert_deployment_cancelled ?? false)
  const [alertSuccessful, setAlertSuccessful] = useState(existingRule?.alert_deployment_successful ?? false)
  const [envTypes, setEnvTypes] = useState<string[]>(existingRule?.environment_types ?? ['PRODUCTION', 'STAGING'])

  const [selectedClusterIds, setSelectedClusterIds] = useState<string[]>(existingRule?.cluster_ids ?? [])
  const [alertClusterDeployFailed, setAlertClusterDeployFailed] = useState(existingRule?.alert_cluster_deploy_failed ?? true)
  const [alertClusterDeploySuccessful, setAlertClusterDeploySuccessful] = useState(existingRule?.alert_cluster_deploy_successful ?? false)
  const [alertClusterCredentials, setAlertClusterCredentials] = useState(existingRule?.alert_cluster_credentials ?? true)
  const [alertClusterMaintenance, setAlertClusterMaintenance] = useState(existingRule?.alert_cluster_maintenance ?? false)

  const { setModalDismissible } = useModal()
  const DEFAULT_MESSAGE =
    '🚨 Deployment failed on {{environment_name}} ({{environment_type}}) in {{project_name}}. Failed services: {{failed_services}}. Triggered by {{triggered_by}}.'
  const [customMessage, setCustomMessage] = useState(customTextBlock?.custom_text ?? DEFAULT_MESSAGE)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const { data: projects } = useProjects({ organizationId })
  const { data: clusters } = useClusters({ organizationId })
  const projectIdForEnvs = selectedProjectIds.length === 1 ? selectedProjectIds[0] : ''
  const { data: environments } = useQuery({
    ...queries.environments.list({ projectId: projectIdForEnvs }),
    enabled: projectIdForEnvs !== '',
  })

  const { data: channels = [], isLoading: loadingChannels } = useQuery({
    ...queries.slackBot.channels({ organizationId }),
  })

  useEffect(() => {
    if (!existingRule && channels.length > 0 && !selectedChannel) {
      setSelectedChannel(channels[0].id)
      if (!nameManuallyEdited) setRuleName(`#${channels[0].name}`)
    }
  }, [channels]) // eslint-disable-line react-hooks/exhaustive-deps

  const { data: slackUsers = [] } = useQuery({
    ...queries.slackBot.users({ organizationId }),
    enabled: !!channels.length,
  })

  const slackUserOptions = slackUsers.map((u) => ({
    label: u.profile.display_name || u.real_name || u.name,
    value: u.id,
  }))

  const mutationOptions = {
    onMutate: () => setModalDismissible(false),
    onSettled: () => setModalDismissible(true),
    onSuccess: () => onSaved(),
  }

  const createMutation = useCreateSlackAlertRule({ organizationId, installationId })
  const updateMutation = useUpdateSlackAlertRule({
    organizationId,
    ruleId: existingRule?.id ?? '',
  })

  const saving = createMutation.isLoading || updateMutation.isLoading

  const handleScopeChange = (newScope: string) => {
    setScope(newScope)
    if (newScope === 'CLUSTER') {
      // Clear environment scope fields
      setSelectedProjectIds([])
      setSelectedEnvironmentIds([])
      setEnvTypes(['PRODUCTION', 'STAGING'])
      setAlertFailed(true)
      setAlertLoop(true)
      setAlertRecovered(true)
      setAlertStarted(false)
      setAlertCancelled(false)
      setAlertSuccessful(false)
    } else {
      // Clear cluster scope fields
      setSelectedClusterIds([])
      setAlertClusterDeployFailed(false)
      setAlertClusterDeploySuccessful(false)
      setAlertClusterCredentials(false)
      setAlertClusterMaintenance(false)
    }
  }

  const handleSave = () => {
    if (!selectedChannel) return
    if (scope === 'ENVIRONMENT' && envTypes.length === 0) return

    const payload: AlertRulePayload = {
      name: ruleName.trim(),
      enabled: existingRule?.enabled ?? true,
      scope,
      slack_channel_id: selectedChannel,
      mentions: mentionTags,
      project_ids: scope === 'ENVIRONMENT' ? selectedProjectIds : [],
      environment_ids: scope === 'ENVIRONMENT' ? selectedEnvironmentIds : [],
      cluster_ids: scope === 'CLUSTER' ? selectedClusterIds : [],
      alert_deployment_failed: scope === 'ENVIRONMENT' ? alertFailed : false,
      alert_failure_loop: scope === 'ENVIRONMENT' ? alertLoop : false,
      alert_recovered: scope === 'ENVIRONMENT' ? alertRecovered : false,
      alert_deployment_started: scope === 'ENVIRONMENT' ? alertStarted : false,
      alert_deployment_cancelled: scope === 'ENVIRONMENT' ? alertCancelled : false,
      alert_deployment_successful: scope === 'ENVIRONMENT' ? alertSuccessful : false,
      alert_cluster_deploy_failed: scope === 'CLUSTER' ? alertClusterDeployFailed : false,
      alert_cluster_deploy_successful: scope === 'CLUSTER' ? alertClusterDeploySuccessful : false,
      alert_cluster_credentials: scope === 'CLUSTER' ? alertClusterCredentials : false,
      alert_cluster_maintenance: scope === 'CLUSTER' ? alertClusterMaintenance : false,
      environment_types: scope === 'ENVIRONMENT' ? envTypes : [],
      message_template:
        scope === 'ENVIRONMENT' && customMessage.trim()
          ? [
              { block_type: 'custom_text', enabled: true, custom_text: customMessage.trim() },
              { block_type: 'actions', enabled: true },
            ]
          : null,
    }

    if (isEditing) {
      updateMutation.mutate(payload, mutationOptions)
    } else {
      createMutation.mutate(payload, mutationOptions)
    }
  }

  if (loadingChannels) {
    return (
      <div className="border-t border-neutral p-4">
        <Skeleton width={300} height={32} show />
      </div>
    )
  }

  const channelOptions = channels.map((ch) => ({
    label: `${ch.is_private ? '🔒 ' : '# '}${ch.name}`,
    value: ch.id,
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

  const hasEnvEvents = alertFailed || alertLoop || alertRecovered || alertStarted || alertCancelled || alertSuccessful
  const hasClusterEvents = alertClusterDeployFailed || alertClusterDeploySuccessful || alertClusterCredentials || alertClusterMaintenance
  const canSubmit = scope === 'ENVIRONMENT' ? selectedChannel && envTypes.length > 0 && hasEnvEvents : selectedChannel && hasClusterEvents

  return (
    <div className="flex max-h-[80vh] flex-col gap-4 overflow-y-auto p-6">
      <h2 className="text-lg font-medium text-neutral">{isEditing ? 'Edit alert rule' : 'Create alert rule'}</h2>

      <InputSelect
        label="Channel"
        options={channelOptions}
        value={selectedChannel}
        onChange={(value) => {
          setSelectedChannel(value as string)
          if (!nameManuallyEdited) {
            const channel = channels.find((ch) => ch.id === value)
            if (channel) setRuleName(`#${channel.name}`)
          }
        }}
        isSearchable
        hint="Private channels require the bot to be invited first (/invite @Qovery Alerts)"
      />

      <InputSelect
        label="Mentions"
        options={slackUserOptions}
        value={mentionTags}
        onChange={(value) => setMentionTags(value as string[])}
        isMulti
        isSearchable
        hint="Select Slack users to @mention when this rule fires."
      />

      <InputText
        label="Name"
        name="rule_name"
        value={ruleName}
        onChange={(e) => {
          setRuleName(e.currentTarget.value)
          setNameManuallyEdited(true)
        }}
        hint="Give your alert rule a descriptive name."
      />

      <InputSelect
        label="Scope"
        options={SCOPE_OPTIONS}
        value={scope}
        onChange={(value) => handleScopeChange(value as string)}
        hint="Choose whether this rule monitors environments (services) or clusters."
      />

      {scope === 'ENVIRONMENT' && (
        <>
          <InputSelect
            label="Projects"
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
              label="Environments"
              options={environmentOptions}
              value={selectedEnvironmentIds}
              onChange={(value) => setSelectedEnvironmentIds(value as string[])}
              isMulti
              isSearchable
              hint="Leave empty to apply to all environments in the selected project."
            />
          )}

          <InputSelect
            label="Environment type filter"
            options={ENV_TYPES.map((type) => ({ label: type, value: type }))}
            value={envTypes}
            onChange={(value) => setEnvTypes(value as string[])}
            isMulti
            hint="Alerts will only fire for deployments on environments matching these types."
          />

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-neutral">Alert types</span>
            <div className="flex flex-col gap-3">
              <InputToggle
                small
                value={alertFailed}
                onChange={setAlertFailed}
                title="Deployment failed"
                description="Send an alert on the first failure of a deployment."
              />
              <InputToggle
                small
                value={alertLoop}
                onChange={setAlertLoop}
                title="Failure loop"
                description="Send an alert when the same environment fails 5, 10, 20, or 50 times in a row."
              />
              <InputToggle
                small
                value={alertRecovered}
                onChange={setAlertRecovered}
                title="Recovered"
                description="Send a thread reply when a previously failed environment deploys successfully."
              />
              <InputToggle
                small
                value={alertStarted}
                onChange={setAlertStarted}
                title="Deployment started"
                description="Send an alert when a deployment starts."
              />
              <InputToggle
                small
                value={alertCancelled}
                onChange={setAlertCancelled}
                title="Deployment cancelled"
                description="Send an alert when a deployment is cancelled."
              />
              <InputToggle
                small
                value={alertSuccessful}
                onChange={setAlertSuccessful}
                title="Deployment successful"
                description="Send an alert when a deployment succeeds."
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-neutral">Failure event message (optional)</span>
            <p className="text-sm text-neutral-subtle">
              Customize the message sent when a deployment fails. Use the wand button to insert variables.
            </p>
            <div className="relative">
              <InputTextArea
                ref={textareaRef}
                label="Message"
                name="custom_message"
                value={customMessage}
                onChange={(e) => setCustomMessage(e.currentTarget.value)}
              />
              <VariableDropdown
                onInsert={(variable) => {
                  const textarea = textareaRef.current
                  if (!textarea) return
                  const start = textarea.selectionStart
                  const end = textarea.selectionEnd
                  const insert = `{{${variable}}}`
                  const newValue = customMessage.slice(0, start) + insert + customMessage.slice(end)
                  setCustomMessage(newValue)
                  requestAnimationFrame(() => {
                    textarea.focus()
                    textarea.selectionStart = textarea.selectionEnd = start + insert.length
                  })
                }}
              />
            </div>
          </div>
        </>
      )}

      {scope === 'CLUSTER' && (
        <>
          <InputSelect
            label="Clusters"
            options={clusterOptions}
            value={selectedClusterIds}
            onChange={(value) => setSelectedClusterIds(value as string[])}
            isMulti
            isSearchable
            hint="Leave empty to apply to all clusters in the organization."
          />

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-neutral">Cluster alert types</span>
            <div className="flex flex-col gap-3">
              <InputToggle
                small
                value={alertClusterDeployFailed}
                onChange={setAlertClusterDeployFailed}
                title="Deploy failed"
                description="Send an alert when a cluster deployment fails."
              />
              <InputToggle
                small
                value={alertClusterDeploySuccessful}
                onChange={setAlertClusterDeploySuccessful}
                title="Deploy successful"
                description="Send an alert when a cluster deployment succeeds."
              />
              <InputToggle
                small
                value={alertClusterCredentials}
                onChange={setAlertClusterCredentials}
                title="Invalid credentials"
                description="Send an alert when cluster credentials are invalid or expired."
              />
              <InputToggle
                small
                value={alertClusterMaintenance}
                onChange={setAlertClusterMaintenance}
                title="Maintenance"
                description="Send an alert when a cluster enters or exits maintenance mode."
              />
            </div>
          </div>
        </>
      )}

      <div className="flex justify-end gap-2">
        <Button size="md" variant="outline" color="neutral" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="md" onClick={handleSave} loading={saving} disabled={!canSubmit}>
          {isEditing ? 'Save' : 'Create rule'}
        </Button>
      </div>
    </div>
  )
}
