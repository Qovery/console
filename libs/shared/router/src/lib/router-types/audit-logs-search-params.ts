import {
  OrganizationEventOrigin,
  OrganizationEventSubTargetType,
  OrganizationEventTargetType,
  OrganizationEventType,
} from 'qovery-typescript-axios'
import { z } from 'zod'

export const DEFAULT_PAGE_SIZE = 30

/**
 * Every event type the audit logs can be filtered on: the generated enum, plus the events q-core records
 * that the SDK does not list yet.
 */
export const AUDIT_LOG_EVENT_TYPES: OrganizationEventType[] = [
  ...Object.values(OrganizationEventType),
  'SKILL_LOAD' as OrganizationEventType,
  'SKILL_VIEW' as OrganizationEventType,
  'SKILL_PRESET_REJECTED' as OrganizationEventType,
]

/** The Build target type: q-core records it, the SDK does not list it yet. */
export const AUDIT_LOG_BUILD_TARGET_TYPE = 'BUILD' as OrganizationEventTargetType

/** Every target type the audit logs can be filtered on: the generated enum, plus the Build target. */
export const AUDIT_LOG_TARGET_TYPES: OrganizationEventTargetType[] = [
  ...Object.values(OrganizationEventTargetType),
  AUDIT_LOG_BUILD_TARGET_TYPE,
]

export const auditLogsParamsSchema = z.object({
  pageSize: z.number().optional().catch(DEFAULT_PAGE_SIZE),
  origin: z.enum(Object.values(OrganizationEventOrigin)).optional(),
  subTargetType: z.enum(Object.values(OrganizationEventSubTargetType)).optional(),
  triggeredBy: z.string().optional(),
  targetId: z.string().optional(),
  targetType: z.enum(AUDIT_LOG_TARGET_TYPES).optional(),
  eventType: z.enum(AUDIT_LOG_EVENT_TYPES).optional(),
  toTimestamp: z.string().optional(),
  fromTimestamp: z.string().optional(),
  continueToken: z.string().optional(),
  stepBackToken: z.string().optional(),
  projectId: z.string().optional(),
  environmentId: z.string().optional(),
})

export type AuditLogsParams = z.infer<typeof auditLogsParamsSchema>

export const projectAuditLogsParamsSchema = auditLogsParamsSchema.omit({ projectId: true })

export const environmentAuditLogsParamsSchema = auditLogsParamsSchema.omit({ projectId: true, environmentId: true })

export const serviceAuditLogsParamsSchema = auditLogsParamsSchema.omit({
  projectId: true,
  environmentId: true,
  targetId: true,
  targetType: true,
})
