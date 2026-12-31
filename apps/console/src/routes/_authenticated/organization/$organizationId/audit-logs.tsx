import { createFileRoute } from '@tanstack/react-router'
import { type AuditLogsScope } from '@qovery/domains/audit-logs/data-access'
import { AuditLogsView } from '@qovery/domains/audit-logs/feature'
import { auditLogsParamsSchema } from '@qovery/shared/router'

const ORGANIZATION_SCOPE: AuditLogsScope = { type: 'organization' }

export const Route = createFileRoute('/_authenticated/organization/$organizationId/audit-logs')({
  component: RouteComponent,
  validateSearch: auditLogsParamsSchema,
})

function RouteComponent() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()

  return <AuditLogsView scope={ORGANIZATION_SCOPE} search={search} navigate={navigate} />
}
