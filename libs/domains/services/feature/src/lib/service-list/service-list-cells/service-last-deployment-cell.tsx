import { type Environment } from 'qovery-typescript-axios'
import { type ReactNode } from 'react'
import { type AnyService } from '@qovery/domains/services/data-access'
import { DevopsCopilotTroubleshootTrigger } from '@qovery/shared/devops-copilot/feature'
import { DeploymentAction, Link, getTriggerAction } from '@qovery/shared/ui'
import { getServiceOperationStatus } from '../../hooks/use-service-deployment-and-running-statuses/service-status-utils'
import { useServiceDeploymentAndRunningStatuses } from '../../hooks/use-service-deployment-and-running-statuses/use-service-deployment-and-running-statuses'
import { LastOperation, NoOperations } from './last-operation'

type ServiceLastDeploymentCellProps = {
  service: AnyService
  environment: Environment
  isSkipped?: boolean
}

export function ServiceLastDeploymentCell({ service, environment, isSkipped = false }: ServiceLastDeploymentCellProps) {
  const {
    data: { deploymentStatus },
  } = useServiceDeploymentAndRunningStatuses({ environmentId: environment.id, service })
  const triggerAction = getTriggerAction(deploymentStatus?.status_details)
  const hasDeploymentError = deploymentStatus?.status_details?.status === 'ERROR'
  const hasPreviousDeployment = Boolean(deploymentStatus?.last_deployment_date || deploymentStatus?.execution_id)

  if (isSkipped) {
    return (
      <div className="flex w-full items-center justify-between gap-4">
        <div className="group flex items-center gap-2">
          <DeploymentAction status="SKIPPED" iconClassName="text-neutral-subtle" />
        </div>
      </div>
    )
  }

  if (deploymentStatus?.state === 'READY' && !hasPreviousDeployment) return <NoOperations />

  const wrapLink = (children: ReactNode) => (
    <Link
      to="/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/deployments/logs/$executionId"
      params={{
        organizationId: environment.organization.id,
        projectId: environment.project.id,
        environmentId: environment.id,
        serviceId: service.id,
        executionId: deploymentStatus?.execution_id ?? '',
      }}
      color="neutral"
      className="flex h-full items-center justify-between py-1 font-normal hover:text-neutral"
      onClick={(e) => {
        e.stopPropagation()
      }}
    >
      {children}
    </Link>
  )

  return (
    <LastOperation
      action={triggerAction}
      status={getServiceOperationStatus(deploymentStatus?.status_details?.status, deploymentStatus?.state)}
      date={deploymentStatus?.last_deployment_date}
      hasError={hasDeploymentError}
      wrapLink={wrapLink}
      diagnostic={
        hasDeploymentError && (
          <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <DevopsCopilotTroubleshootTrigger
              source="service-deployment-list"
              deploymentId={deploymentStatus?.execution_id}
              message={
                deploymentStatus?.execution_id
                  ? `Why did my deployment fail? (execution id: ${deploymentStatus?.execution_id})`
                  : 'Why did my deployment fail?'
              }
            />
          </div>
        )
      }
    />
  )
}
