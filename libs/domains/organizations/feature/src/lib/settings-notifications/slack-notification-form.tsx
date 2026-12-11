import { forwardRef, useEffect, useImperativeHandle } from 'react'
import { IconEnum } from '@qovery/shared/enums'
import { type AlertRule } from '@qovery/shared/slack-bot/data-access'
import { Button, Icon, InputSelect, InputTextArea } from '@qovery/shared/ui'
import { SLACK_BOT_API_URL } from '@qovery/shared/util-node-env'
import { useSlackNotificationForm } from '../hooks/use-slack-notification-form/use-slack-notification-form'
import { SlackClusterEvents, SlackEnvironmentEvents } from './notification-events'
import { NotificationSection } from './notification-section'
import { ENV_TYPES, SCOPE_OPTIONS } from './notification-utils'
import { VariableDropdown } from './variable-dropdown'

export interface SlackFormHandle {
  submit: (name: string) => void
}

export interface SlackFormState {
  canSubmit: boolean
  saving: boolean
  scope: string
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
        <p className="text-sm text-neutral-subtle">
          {SLACK_BOT_API_URL ? 'Connect Slack to pick a channel.' : 'Slack integration is not available.'}
        </p>
      </div>
      {SLACK_BOT_API_URL && (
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
      )}
    </div>
  )
}

export const SlackNotificationForm = forwardRef<
  SlackFormHandle,
  {
    organizationId: string
    existingRule?: AlertRule
    defaultScope?: string
    isEditing: boolean
    onClose: () => void
    onStateChange: (state: SlackFormState) => void
  }
>(function SlackNotificationForm(
  { organizationId, existingRule, defaultScope, isEditing, onClose, onStateChange },
  ref
) {
  const slack = useSlackNotificationForm({
    organizationId,
    existingRule,
    defaultScope,
    onSuccess: onClose,
  })

  useImperativeHandle(ref, () => ({
    submit: (name: string) => slack.handleSubmit(name),
  }))

  useEffect(() => {
    onStateChange({
      canSubmit: slack.canSubmit,
      saving: slack.saving,
      scope: slack.scope,
    })
  }, [slack.canSubmit, slack.saving, slack.scope, onStateChange])

  return (
    <>
      {/* Settings */}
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

      {/* Filters */}
      <NotificationSection title="Filters">
        {slack.scope === 'ENVIRONMENT' && (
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

        {slack.scope === 'CLUSTER' && (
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

        {slack.scope === 'ENVIRONMENT' && (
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
      </NotificationSection>

      {/* Events */}
      <NotificationSection title="Events">
        {slack.scope === 'ENVIRONMENT' ? (
          <SlackEnvironmentEvents events={slack.slackEnvEvents} setEvents={slack.setSlackEnvEvents} />
        ) : (
          <SlackClusterEvents events={slack.slackClusterEvents} setEvents={slack.setSlackClusterEvents} />
        )}
      </NotificationSection>

      {slack.scope === 'ENVIRONMENT' && (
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
    </>
  )
})
