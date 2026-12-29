import { type OrganizationEventTargetType } from 'qovery-typescript-axios'

export const AUDIT_LOGS_URL = (organizationId = ':organizationId') => `/organization/${organizationId}/audit-logs`
export const AUDIT_LOGS_GENERAL_URL = '/general'
export const AUDIT_LOGS_PARAMS_URL = (
  organizationId = ':organizationId',
  params: {
    targetType?: OrganizationEventTargetType
    projectId?: string
    environmentId?: string
    targetId?: string
  }
) => {
  const path = `${AUDIT_LOGS_URL(organizationId)}${AUDIT_LOGS_GENERAL_URL}`
  const url = new URLSearchParams(params).toString()
  return `${path}?${url}`
}

export const PROJECT_AUDIT_LOGS_URL = (organizationId: string, projectId: string) =>
  `/organization/${organizationId}/project/${projectId}/audit-logs`

export const ENVIRONMENT_AUDIT_LOGS_URL = (organizationId: string, projectId: string, environmentId: string) =>
  `/organization/${organizationId}/project/${projectId}/environment/${environmentId}/audit-logs`

export const SERVICE_AUDIT_LOGS_URL = (
  organizationId: string,
  projectId: string,
  environmentId: string,
  serviceId: string
) => `/organization/${organizationId}/project/${projectId}/environment/${environmentId}/service/${serviceId}/audit-logs`
