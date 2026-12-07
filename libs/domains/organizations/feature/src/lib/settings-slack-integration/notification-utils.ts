import { OrganizationWebhookKindEnum, type OrganizationWebhookResponse } from 'qovery-typescript-axios'
import { type AlertRule, type AlertRulePayload } from '@qovery/shared/slack-bot/data-access'

export type UnifiedNotification =
  | { kind: 'slack'; rule: AlertRule; channelName?: string }
  | { kind: 'webhook'; webhook: OrganizationWebhookResponse }

export function getNotificationId(n: UnifiedNotification): string {
  return n.kind === 'slack' ? `slack-${n.rule.id}` : `wh-${n.webhook.id}`
}

export function getName(n: UnifiedNotification): string {
  if (n.kind === 'slack') return n.rule.name || (n.channelName ? `#${n.channelName}` : n.rule.slack_channel_id)
  return n.webhook.description || n.webhook.target_url || ''
}

export function getType(n: UnifiedNotification): string {
  return n.kind === 'slack' ? 'Slack' : 'Webhook'
}

export function getDestination(n: UnifiedNotification): string {
  if (n.kind === 'slack') return n.channelName ? `#${n.channelName}` : n.rule.slack_channel_id
  return n.webhook.target_url || ''
}

export function getTarget(n: UnifiedNotification): string {
  if (n.kind === 'slack') return n.rule.scope === 'CLUSTER' ? 'Clusters' : 'Services'
  return 'Services'
}

export function getEventLabels(n: UnifiedNotification): string[] {
  if (n.kind === 'slack') {
    if (n.rule.scope === 'CLUSTER') {
      return [
        n.rule.alert_cluster_deploy_failed && 'Deploy failed',
        n.rule.alert_cluster_deploy_successful && 'Deploy success',
        n.rule.alert_cluster_credentials && 'Credentials',
        n.rule.alert_cluster_maintenance && 'Maintenance',
      ].filter((v): v is string => !!v)
    }
    return [
      n.rule.alert_deployment_failed && 'Failed',
      n.rule.alert_failure_loop && 'Loop',
      n.rule.alert_recovered && 'Recovered',
      n.rule.alert_deployment_started && 'Started',
      n.rule.alert_deployment_cancelled && 'Cancelled',
      n.rule.alert_deployment_successful && 'Success',
    ].filter((v): v is string => !!v)
  }
  const webhookLabels: Record<string, string> = {
    DEPLOYMENT_FAILURE: 'Failed',
    DEPLOYMENT_STARTED: 'Started',
    DEPLOYMENT_CANCELLED: 'Cancelled',
    DEPLOYMENT_SUCCESSFUL: 'Success',
  }
  return (n.webhook.events ?? []).map((e) => webhookLabels[e] ?? e)
}

export function getFilters(
  n: UnifiedNotification,
  projects: { id: string; name: string }[],
  clusters?: { id: string; name: string }[]
): string[] {
  if (n.kind === 'slack') {
    const filters: string[] = []
    if (n.rule.scope === 'CLUSTER') {
      if (n.rule.cluster_ids?.length > 0) {
        const names = (clusters ?? []).filter((c) => n.rule.cluster_ids.includes(c.id)).map((c) => c.name)
        filters.push(...(names.length > 0 ? names : [`${n.rule.cluster_ids.length} clusters`]))
      }
      return filters
    }
    if (n.rule.project_ids?.length > 0) {
      const names = projects.filter((p) => n.rule.project_ids.includes(p.id)).map((p) => p.name)
      filters.push(...(names.length > 0 ? names : [`${n.rule.project_ids.length} projects`]))
    }
    if (n.rule.environment_types?.length > 0) {
      filters.push(...n.rule.environment_types)
    }
    return filters
  }
  const filters: string[] = []
  if (n.webhook.project_names_filter && n.webhook.project_names_filter.length > 0) {
    filters.push(...n.webhook.project_names_filter)
  }
  if (n.webhook.environment_types_filter && n.webhook.environment_types_filter.length > 0) {
    filters.push(...n.webhook.environment_types_filter)
  }
  return filters
}

export function buildSlackPayload(rule: AlertRule, enabled: boolean): AlertRulePayload {
  return {
    name: rule.name,
    enabled,
    scope: rule.scope ?? 'ENVIRONMENT',
    slack_channel_id: rule.slack_channel_id,
    mentions: rule.mentions ?? [],
    project_ids: rule.project_ids,
    environment_ids: rule.environment_ids,
    cluster_ids: rule.cluster_ids ?? [],
    alert_deployment_failed: rule.alert_deployment_failed,
    alert_failure_loop: rule.alert_failure_loop,
    alert_recovered: rule.alert_recovered,
    alert_deployment_started: rule.alert_deployment_started ?? false,
    alert_deployment_cancelled: rule.alert_deployment_cancelled ?? false,
    alert_deployment_successful: rule.alert_deployment_successful ?? false,
    alert_cluster_deploy_failed: rule.alert_cluster_deploy_failed ?? false,
    alert_cluster_deploy_successful: rule.alert_cluster_deploy_successful ?? false,
    alert_cluster_credentials: rule.alert_cluster_credentials ?? false,
    alert_cluster_maintenance: rule.alert_cluster_maintenance ?? false,
    environment_types: rule.environment_types,
    message_template: rule.message_template,
  }
}

// Sentinel value accepted by the API to preserve the existing secret when only toggling enabled
export const WEBHOOK_SECRET_UNCHANGED = 'SECRET_VALUE_UNCHANGED'

export function buildWebhookPayload(webhook: OrganizationWebhookResponse, enabled: boolean) {
  if (!webhook.kind || !webhook.target_url || !webhook.events) return undefined

  return {
    kind: webhook.kind,
    target_url: webhook.target_url,
    target_secret: webhook.target_secret_set ? WEBHOOK_SECRET_UNCHANGED : undefined,
    description: webhook.description,
    enabled,
    events: webhook.events,
    project_names_filter: webhook.project_names_filter ?? [],
    environment_types_filter: webhook.environment_types_filter ?? [],
  }
}
