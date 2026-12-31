import { Link } from '@qovery/shared/ui'

export interface EnvironmentWideActionsNoteProps {
  organizationId: string
  projectId: string
  environmentId: string
}

// q-core writes an environment-wide deploy, stop, restart or delete on the environment only, never on its services.
export function EnvironmentWideActionsNote({
  organizationId,
  projectId,
  environmentId,
}: EnvironmentWideActionsNoteProps) {
  return (
    <>
      Actions on the whole environment (deploy, stop, restart, delete) are on the{' '}
      <Link
        to="/organization/$organizationId/project/$projectId/environment/$environmentId/audit-logs"
        params={{ organizationId, projectId, environmentId }}
        size="sm"
      >
        environment's Audit Logs tab
      </Link>
      .
    </>
  )
}
