import { OrganizationWebhookEventEnum, OrganizationWebhookKindEnum } from 'qovery-typescript-axios'
import { mutations } from '@qovery/domains/organizations/data-access'
import { type AlertRule, slackBotMutations } from '@qovery/shared/slack-bot/data-access'
import {
  type UnifiedNotification,
  WEBHOOK_SECRET_UNCHANGED,
  buildSlackPayload,
  buildWebhookPayload,
  setNotificationEnabled,
  summarizeOutcomes,
} from './notification-utils'

const clusterRule: AlertRule = {
  id: 'rule-1',
  installation_id: 'inst-1',
  organization_id: 'org-1',
  name: 'Cluster alerts',
  enabled: true,
  scope: 'CLUSTER',
  project_ids: [],
  environment_ids: [],
  cluster_ids: ['cluster-a', 'cluster-b'],
  slack_channel_id: 'C123',
  mentions: ['U456'],
  alert_deployment_failed: false,
  alert_failure_loop: false,
  alert_recovered: false,
  alert_deployment_started: false,
  alert_deployment_cancelled: false,
  alert_deployment_successful: false,
  alert_cluster_deploy_failed: true,
  alert_cluster_deploy_successful: false,
  alert_cluster_credentials: true,
  alert_cluster_maintenance: false,
  environment_types: [],
  message_template: null,
  created_at: '2024-01-01T00:00:00Z',
}

describe('buildSlackPayload', () => {
  it('should only change enabled when pausing a cluster rule', () => {
    const payload = buildSlackPayload(clusterRule, false)

    expect(payload).toEqual({
      name: 'Cluster alerts',
      enabled: false,
      scope: 'CLUSTER',
      slack_channel_id: 'C123',
      mentions: ['U456'],
      project_ids: [],
      environment_ids: [],
      cluster_ids: ['cluster-a', 'cluster-b'],
      alert_deployment_failed: false,
      alert_failure_loop: false,
      alert_recovered: false,
      alert_deployment_started: false,
      alert_deployment_cancelled: false,
      alert_deployment_successful: false,
      alert_cluster_deploy_failed: true,
      alert_cluster_deploy_successful: false,
      alert_cluster_credentials: true,
      alert_cluster_maintenance: false,
      environment_types: [],
      message_template: null,
    })
  })
})

describe('buildWebhookPayload', () => {
  it('should only change enabled when resuming a webhook with an existing secret', () => {
    const webhook = {
      id: 'wh-1',
      kind: OrganizationWebhookKindEnum.STANDARD,
      target_url: 'https://example.com/hook',
      target_secret_set: true,
      description: 'My webhook',
      enabled: false,
      events: [OrganizationWebhookEventEnum.FAILURE, OrganizationWebhookEventEnum.STARTED],
      project_names_filter: ['frontend'],
      environment_types_filter: ['PRODUCTION'],
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    }

    const payload = buildWebhookPayload(webhook, true)

    expect(payload).toBeDefined()
    expect(payload!.enabled).toBe(true)
    expect(payload!.kind).toBe(OrganizationWebhookKindEnum.STANDARD)
    expect(payload!.target_url).toBe('https://example.com/hook')
    expect(payload!.target_secret).toBe(WEBHOOK_SECRET_UNCHANGED)
    expect(payload!.description).toBe('My webhook')
    expect(payload!.events).toEqual([OrganizationWebhookEventEnum.FAILURE, OrganizationWebhookEventEnum.STARTED])
    expect(payload!.project_names_filter).toEqual(['frontend'])
    expect(payload!.environment_types_filter).toEqual(['PRODUCTION'])
  })

  const validWebhookBase = {
    id: 'wh-2',
    kind: OrganizationWebhookKindEnum.STANDARD,
    target_url: 'https://example.com',
    target_secret_set: false,
    enabled: true,
    events: [OrganizationWebhookEventEnum.FAILURE],
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  }

  it('should return undefined when kind is missing', () => {
    expect(
      buildWebhookPayload({ ...validWebhookBase, kind: undefined as unknown as OrganizationWebhookKindEnum }, false)
    ).toBeUndefined()
  })

  it('should return undefined when target_url is missing', () => {
    expect(buildWebhookPayload({ ...validWebhookBase, target_url: '' }, false)).toBeUndefined()
  })

  it('should return undefined when events is missing', () => {
    expect(
      buildWebhookPayload(
        { ...validWebhookBase, events: undefined as unknown as OrganizationWebhookEventEnum[] },
        false
      )
    ).toBeUndefined()
  })
})

describe('bulk pause — one Slack rule + one webhook', () => {
  const slackNotification: UnifiedNotification = {
    kind: 'slack',
    rule: clusterRule,
  }

  const webhookNotification: UnifiedNotification = {
    kind: 'webhook',
    webhook: {
      id: 'wh-1',
      kind: OrganizationWebhookKindEnum.STANDARD,
      target_url: 'https://example.com/hook',
      target_secret_set: true,
      description: 'My webhook',
      enabled: true,
      events: [OrganizationWebhookEventEnum.FAILURE],
      project_names_filter: [],
      environment_types_filter: [],
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    },
  }

  it('should report 1 succeeded and 1 failed when one update fails', async () => {
    jest.spyOn(slackBotMutations, 'updateAlertRule').mockResolvedValueOnce(undefined as never)
    jest.spyOn(mutations, 'editWebhook').mockRejectedValueOnce(new Error('Network error'))

    const outcomes = await Promise.all([
      setNotificationEnabled({ notification: slackNotification, organizationId: 'org-1', enabled: false }),
      setNotificationEnabled({ notification: webhookNotification, organizationId: 'org-1', enabled: false }),
    ])

    const summary = summarizeOutcomes(outcomes)
    expect(summary.succeeded).toBe(1)
    expect(summary.failed).toBe(1)
    expect(summary.skipped).toBe(0)
  })

  it('should report all succeeded when both updates succeed', async () => {
    jest.spyOn(slackBotMutations, 'updateAlertRule').mockResolvedValueOnce(undefined as never)
    jest.spyOn(mutations, 'editWebhook').mockResolvedValueOnce(undefined as never)

    const outcomes = await Promise.all([
      setNotificationEnabled({ notification: slackNotification, organizationId: 'org-1', enabled: false }),
      setNotificationEnabled({ notification: webhookNotification, organizationId: 'org-1', enabled: false }),
    ])

    const summary = summarizeOutcomes(outcomes)
    expect(summary.succeeded).toBe(2)
    expect(summary.failed).toBe(0)
    expect(summary.skipped).toBe(0)
  })
})
