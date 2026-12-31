import { type DeploymentHistoryService } from 'qovery-typescript-axios'
import { StatusChip } from '@qovery/shared/ui'
import { getServiceOperationStatus } from '../hooks/use-service-deployment-and-running-statuses/service-status-utils'

export function ServiceDeploymentHistoryStatus({ deployment }: { deployment: DeploymentHistoryService }) {
  const actionStatus = deployment.status_details?.status
  return (
    <StatusChip
      variant="deployment"
      status={getServiceOperationStatus(actionStatus, deployment.status)}
      className={actionStatus === 'ONGOING' ? '[&_svg]:text-neutral' : undefined}
    />
  )
}
