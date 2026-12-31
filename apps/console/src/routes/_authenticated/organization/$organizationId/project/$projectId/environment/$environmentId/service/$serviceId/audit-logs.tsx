import { createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'
import { type AuditLogsScope } from '@qovery/domains/audit-logs/data-access'
import { AuditLogsView } from '@qovery/domains/audit-logs/feature'
import { serviceAuditLogsParamsSchema } from '@qovery/shared/router'

export const Route = createFileRoute(
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/audit-logs'
)({
  component: RouteComponent,
  validateSearch: serviceAuditLogsParamsSchema,
})

function RouteComponent() {
  const { projectId, environmentId, serviceId } = Route.useParams()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const scope = useMemo<AuditLogsScope>(
    () => ({ type: 'service', projectId, environmentId, serviceId }),
    [projectId, environmentId, serviceId]
  )

  return <AuditLogsView scope={scope} search={search} navigate={navigate} />
}
