import { createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'
import { type AuditLogsScope } from '@qovery/domains/audit-logs/data-access'
import { AuditLogsView } from '@qovery/domains/audit-logs/feature'
import { environmentAuditLogsParamsSchema } from '@qovery/shared/router'

export const Route = createFileRoute(
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/audit-logs'
)({
  component: RouteComponent,
  validateSearch: environmentAuditLogsParamsSchema,
})

function RouteComponent() {
  const { projectId, environmentId } = Route.useParams()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const scope = useMemo<AuditLogsScope>(
    () => ({ type: 'environment', projectId, environmentId }),
    [projectId, environmentId]
  )

  return <AuditLogsView scope={scope} search={search} navigate={navigate} />
}
