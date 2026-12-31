import { type AnyService, isManagedDatabase } from '@qovery/domains/services/data-access'
import { StatusChip, type StatusChipProps } from '@qovery/shared/ui'
import { useDeploymentStatus } from '../hooks/use-deployment-status/use-deployment-status'
import { useRunningStatus } from '../hooks/use-running-status/use-running-status'
import { useServiceDeploymentAndRunningStatuses } from '../hooks/use-service-deployment-and-running-statuses/use-service-deployment-and-running-statuses'

interface StateChipProps extends Omit<StatusChipProps, 'status'> {
  environmentId?: string
  serviceId?: string
}

type RunningStateChipProps = Omit<StateChipProps, 'serviceId'> & { service: AnyService }

export type ServiceStateChipProps =
  | (StateChipProps & { mode: 'deployment' })
  | (RunningStateChipProps & { mode: 'running' })

function DeploymentStateChip({ environmentId, serviceId, ...props }: StateChipProps) {
  const { data: deploymentStatus } = useDeploymentStatus({ environmentId, serviceId })
  return <StatusChip status={deploymentStatus?.state ?? 'STOPPED'} {...props} />
}

function ManagedDatabaseStateChip({ environmentId, service, ...props }: RunningStateChipProps) {
  const { data } = useServiceDeploymentAndRunningStatuses({ environmentId, service })
  return <StatusChip status={data.runningStatus.state} {...props} />
}

function RunningStateChip({ environmentId, serviceId, ...props }: StateChipProps) {
  const { data: runningStatus } = useRunningStatus({ environmentId, serviceId })
  return (
    <StatusChip
      status={runningStatus?.state ?? 'STOPPED'}
      appendTooltipMessage={runningStatus?.state === 'ERROR' ? runningStatus?.pods[0]?.state_message : ''}
      {...props}
    />
  )
}

export function ServiceStateChip(props: ServiceStateChipProps) {
  if (props.mode === 'deployment') {
    const { mode, ...chipProps } = props
    return <DeploymentStateChip variant="deployment" {...chipProps} />
  }

  const { mode, service, ...chipProps } = props
  return isManagedDatabase(service) ? (
    <ManagedDatabaseStateChip variant="deployment" service={service} {...chipProps} />
  ) : (
    <RunningStateChip variant="deployment" serviceId={service.id} {...chipProps} />
  )
}

export default ServiceStateChip
