import {
  type ClusterStateEnum,
  type DeploymentHistoryActionStatus,
  type ServiceActionEnum,
  type ServiceSubActionEnum,
  type StageStatusEnum,
  type StateEnum,
  type StepMetricStatusEnum,
} from 'qovery-typescript-axios'
import { match } from 'ts-pattern'
import { type RunningState } from '@qovery/shared/enums'
import { twMerge, upperCaseFirstLetter } from '@qovery/shared/util-js'
import * as statusIcons from '../icon/icons-status'
import { DeploymentStatusIcon } from '../icon/icons-status/deployment-status-icon'
import Tooltip from '../tooltip/tooltip'

export interface StatusChipProps {
  status:
    | StateEnum
    | keyof typeof RunningState
    | ClusterStateEnum
    | StepMetricStatusEnum
    | StageStatusEnum
    | DeploymentHistoryActionStatus
    | ServiceActionEnum
    | Exclude<ServiceSubActionEnum, 'NONE'>
    | undefined
  className?: string
  appendTooltipMessage?: string
  disabledTooltip?: boolean
  variant?: 'default' | 'monochrome'
  presentation?: 'deployment' | 'summary'
  isBuild?: boolean
}

export function StatusChip({
  status,
  className = '',
  appendTooltipMessage = '',
  disabledTooltip = false,
  variant = 'default',
  presentation,
  isBuild = false,
}: StatusChipProps) {
  const iconClass = twMerge('h-full w-full', variant === 'monochrome' && 'text-neutral-subtle')
  const wrapperClassName = twMerge('h-[14px] w-[14px]', className)

  function renderIcon(name: keyof typeof statusIcons) {
    if (!presentation || name === 'QueuedIcon' || (variant === 'monochrome' && name === 'DeployedIcon')) {
      const Icon = statusIcons[name]
      return <Icon className={iconClass} />
    }

    const buildingImage = status === 'ONGOING' && isBuild
    return (
      <DeploymentStatusIcon
        name={buildingImage ? 'BuildingIcon' : name}
        summary={presentation === 'summary'}
        className={twMerge(buildingImage && 'text-neutral', iconClass)}
      />
    )
  }

  if (!status)
    return (
      <Tooltip content="Stopped">
        <div className={wrapperClassName}>{renderIcon('StoppedIcon')}</div>
      </Tooltip>
    )

  const tooltipContent = `${upperCaseFirstLetter(status.replace('_', ' '))} ${
    appendTooltipMessage ? ' - ' + appendTooltipMessage : ''
  }`

  const icon = match(status)
    // success
    .with('READY', () => renderIcon('StoppedIcon'))
    .with('DEPLOYED', 'RUNNING', 'COMPLETED', 'SUCCESS', 'DONE', 'DEPLOY', () => renderIcon('DeployedIcon'))
    .with('RESTARTED', 'RESTART', () => renderIcon('RestartedIcon'))
    // queued and in progress
    .with(
      'QUEUED',
      'DELETE_QUEUED',
      'DEPLOYMENT_QUEUED',
      'RESTART_QUEUED',
      'STOP_QUEUED',
      'WAITING_DELETING',
      'WAITING_RESTARTING',
      'WAITING_RUNNING',
      'WAITING_STOPPING',
      'TERRAFORM_MIGRATE_STATE',
      'TERRAFORM_PLAN_ONLY',
      'TERRAFORM_PLAN_AND_APPLY',
      'TERRAFORM_DESTROY',
      'TERRAFORM_FORCE_UNLOCK_STATE',
      () => renderIcon('QueuedIcon')
    )
    .with('DEPLOYING', 'STARTING', 'ONGOING', 'DRY_RUN', 'EXECUTING', () => renderIcon('DeployingIcon'))
    .with('RESTARTING', () => renderIcon('RestartingIcon'))
    .with('BUILDING', () => renderIcon('BuildingIcon'))
    .with('STOPPING', () => renderIcon('StoppingIcon'))
    .with('CANCELING', () => renderIcon('CancelingIcon'))
    .with('DELETING', () => renderIcon('DeletingIcon'))
    // stopped
    .with('STOPPED', 'STOP', () => renderIcon('StoppedIcon'))
    .with('CANCELED', 'CANCEL', () => renderIcon('CanceledIcon'))
    .with('SKIP', 'SKIPPED', () => renderIcon('SkipIcon'))
    .with('DELETED', 'DELETE', () => renderIcon('DeletedIcon'))
    // unknown / error / warning
    .with('UNKNOWN', 'NEVER', () => renderIcon('UnknownIcon'))
    .with('BUILD_ERROR', () => renderIcon('BuildErrorIcon'))
    .with('WARNING', () => renderIcon('WarningIcon'))
    .with(
      'DEPLOYMENT_ERROR',
      'STOP_ERROR',
      'DELETE_ERROR',
      'RESTART_ERROR',
      'ERROR',
      'INVALID_CREDENTIALS',
      'RECAP',
      () => renderIcon('ErrorIcon')
    )
    .with('UNAVAILABLE', () => renderIcon('WarningIcon'))
    .exhaustive()

  return (
    <Tooltip content={tooltipContent} disabled={disabledTooltip}>
      <div className={wrapperClassName}>{icon}</div>
    </Tooltip>
  )
}

export default StatusChip
