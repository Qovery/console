import { OrganizationEventTargetType, OrganizationEventType } from 'qovery-typescript-axios'
import {
  AUDIT_LOG_EVENT_TYPES,
  AUDIT_LOG_TARGET_TYPES,
  auditLogsParamsSchema,
  environmentAuditLogsParamsSchema,
  projectAuditLogsParamsSchema,
  serviceAuditLogsParamsSchema,
} from './audit-logs-search-params'

describe('auditLogsParamsSchema', () => {
  it.each(['SKILL_LOAD', 'SKILL_VIEW', 'SKILL_PRESET_REJECTED'])(
    'accepts the %s event type before the generated enum includes it',
    (eventType) => {
      expect(auditLogsParamsSchema.parse({ eventType }).eventType).toBe(eventType)
      expect(AUDIT_LOG_EVENT_TYPES).toContain(eventType)
    }
  )

  it('keeps every generated event type', () => {
    expect(AUDIT_LOG_EVENT_TYPES).toEqual(expect.arrayContaining(Object.values(OrganizationEventType)))
    expect(auditLogsParamsSchema.parse({ eventType: OrganizationEventType.DEPLOYED }).eventType).toBe('DEPLOYED')
  })

  it('rejects an unknown event type', () => {
    expect(auditLogsParamsSchema.safeParse({ eventType: 'NOT_AN_EVENT' }).success).toBe(false)
  })
})

describe('scoped audit logs search schemas', () => {
  const PROJECT_ID = '3f8c5e2a-1b4d-4c6e-9a7f-0d2e4b6c8a1f'
  const ENVIRONMENT_ID = '7a1d9c3e-5f2b-4e8a-b6c4-2e9f1a3d5b7c'
  const SERVICE_ID = 'c4e6a8b0-2d4f-4a6c-8e0b-4f6a8c0e2b4d'
  const search = {
    eventType: OrganizationEventType.DEPLOYED,
    projectId: PROJECT_ID,
    environmentId: ENVIRONMENT_ID,
    targetId: SERVICE_ID,
    targetType: OrganizationEventTargetType.APPLICATION,
  }

  it('drops the project from a project search', () => {
    expect(projectAuditLogsParamsSchema.parse(search)).toEqual({
      eventType: OrganizationEventType.DEPLOYED,
      environmentId: ENVIRONMENT_ID,
      targetId: SERVICE_ID,
      targetType: OrganizationEventTargetType.APPLICATION,
    })
  })

  it('drops the project and the environment from an environment search', () => {
    expect(environmentAuditLogsParamsSchema.parse(search)).toEqual({
      eventType: OrganizationEventType.DEPLOYED,
      targetId: SERVICE_ID,
      targetType: OrganizationEventTargetType.APPLICATION,
    })
  })

  it('drops the project, the environment and the target from a service search', () => {
    expect(serviceAuditLogsParamsSchema.parse(search)).toEqual({ eventType: OrganizationEventType.DEPLOYED })
  })

  it('accepts the Build target type before the generated enum includes it', () => {
    expect(projectAuditLogsParamsSchema.parse({ targetType: 'BUILD' }).targetType).toBe('BUILD')
    expect(AUDIT_LOG_TARGET_TYPES).toEqual(expect.arrayContaining(Object.values(OrganizationEventTargetType)))
  })
})
