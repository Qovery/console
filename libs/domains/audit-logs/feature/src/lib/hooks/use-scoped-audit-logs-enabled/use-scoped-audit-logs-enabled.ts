import { useFeatureFlagEnabled } from 'posthog-js/react'

export function useScopedAuditLogsEnabled() {
  return useFeatureFlagEnabled('scoped-audit-logs') === true
}
