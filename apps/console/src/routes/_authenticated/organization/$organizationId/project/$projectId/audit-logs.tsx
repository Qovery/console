import { createFileRoute } from '@tanstack/react-router'
import { useMemo } from 'react'
import { type AuditLogsScope } from '@qovery/domains/audit-logs/data-access'
import { AuditLogsView } from '@qovery/domains/audit-logs/feature'
import { projectAuditLogsParamsSchema } from '@qovery/shared/router'

export const Route = createFileRoute('/_authenticated/organization/$organizationId/project/$projectId/audit-logs')({
  component: RouteComponent,
  validateSearch: projectAuditLogsParamsSchema,
})

function RouteComponent() {
  const { projectId } = Route.useParams()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const scope = useMemo<AuditLogsScope>(() => ({ type: 'project', projectId }), [projectId])

  return <AuditLogsView scope={scope} search={search} navigate={navigate} />
}
