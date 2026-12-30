import { useQueryClient } from '@tanstack/react-query'
import { type BlueprintStackListItem, type Environment } from 'qovery-typescript-axios'
import { useState } from 'react'
import { match } from 'ts-pattern'
import { isDatabase } from '@qovery/domains/services/data-access'
import { Badge, Button, Callout, DropdownMenu, Icon, Tooltip, toast, useModal } from '@qovery/shared/ui'
import {
  isDeleteAvailable,
  isDeployAvailable,
  isRedeployAvailable,
  isRestartAvailable,
  isStopAvailable,
  pluralize,
  twMerge,
  upperCaseFirstLetter,
} from '@qovery/shared/util-js'
import { useDeleteAllServices } from '../hooks/use-delete-all-services/use-delete-all-services'
import { useDeployAllServices } from '../hooks/use-deploy-all-services/use-deploy-all-services'
import { useDeployStack } from '../hooks/use-deploy-stack/use-deploy-stack'
import { useRestartAllServices } from '../hooks/use-restart-all-services/use-restart-all-services'
import { type useServices } from '../hooks/use-services/use-services'
import { useStopAllServices } from '../hooks/use-stop-all-services/use-stop-all-services'
import useUninstallAllServices from '../hooks/use-uninstall-all-services/use-uninstall-all-services'
import useServiceRemoveModal from '../service-remove-modal/use-service-remove-modal/use-service-remove-modal'
import { waitForStackExecution } from './service-list-stacks/wait-for-stack-execution'

function selectionLabel(serviceCount: number, stackCount: number) {
  const services = `${serviceCount} ${pluralize(serviceCount, 'service')}`
  const stacks = `${stackCount} ${pluralize(stackCount, 'stack')}`
  if (!stackCount) return services
  return serviceCount ? `${services} and ${stacks}` : stacks
}

function ConfirmationModal({
  verb,
  impactedRows,
  selectedRows,
  stackCount = 0,
  onCancel,
  onSubmit,
}: {
  verb: string
  impactedRows: { id: string; name: string }[]
  selectedRows: { id: string; name: string }[]
  stackCount?: number
  onCancel: () => void
  onSubmit: () => Promise<void>
}) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const count = impactedRows.length
  const selectedRowsCount = selectedRows.length

  return (
    <div className="p-6">
      <h2 className="h4 max-w-sm truncate text-neutral">Confirm</h2>
      <p className="my-2 text-sm text-neutral-subtle">
        You are going to {verb} {selectionLabel(count - stackCount, stackCount)}. Are you sure?
      </p>
      {selectedRowsCount !== count && (
        <Callout.Root color="yellow">
          <Callout.Icon>
            <Icon iconName="triangle-exclamation" iconStyle="regular" />
          </Callout.Icon>
          <Callout.Text>
            <Callout.TextHeading>Not included</Callout.TextHeading>
            <Callout.TextDescription>
              <ul className="list-disc pl-4">
                {selectedRows
                  .filter(({ id: selectedId }) => !impactedRows.find(({ id }) => id === selectedId))
                  .map(({ id, name }) => (
                    <li key={id}>{name}</li>
                  ))}
              </ul>
            </Callout.TextDescription>
          </Callout.Text>
        </Callout.Root>
      )}
      <div className="mt-6 flex justify-end gap-3">
        <Button size="lg" variant="surface" color="neutral" onClick={onCancel} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button
          size="lg"
          variant="solid"
          loading={isSubmitting}
          disabled={isSubmitting}
          onClick={async () => {
            setIsSubmitting(true)
            try {
              await onSubmit()
            } finally {
              setIsSubmitting(false)
            }
          }}
        >
          {upperCaseFirstLetter(verb)}
        </Button>
      </div>
    </div>
  )
}

export interface ServiceListActionBarProps {
  environment: Environment
  selectedRows: ReturnType<typeof useServices>['data']
  selectedStacks?: BlueprintStackListItem[]
  onStackQueued?: (stackId: string) => void
  resetRowSelection: () => void
}

export function ServiceListActionBar({
  environment,
  selectedRows,
  selectedStacks = [],
  onStackQueued,
  resetRowSelection,
}: ServiceListActionBarProps) {
  const hasStacks = selectedStacks.length > 0
  const hasSelection = hasStacks || selectedRows.length > 0
  const client = useQueryClient()

  const { mutateAsync: deployAllServices } = useDeployAllServices()
  const { mutateAsync: deployStack } = useDeployStack({ environmentId: environment.id })
  const { mutateAsync: restartAllServices } = useRestartAllServices()
  const { mutateAsync: uninstallAllServices } = useUninstallAllServices()
  const { mutateAsync: deleteAllServices } = useDeleteAllServices()
  const { mutateAsync: stopAllServices } = useStopAllServices()

  const { openModal, closeModal, setModalDismissible } = useModal()
  const { openServiceRemoveModal } = useServiceRemoveModal()

  const restartableServices = selectedRows.filter(
    ({ deploymentStatus, runningStatus }) =>
      deploymentStatus && runningStatus.state && isRestartAvailable(runningStatus.state, deploymentStatus.state)
  )
  const deletableServices = selectedRows.filter(
    ({ deploymentStatus }) => deploymentStatus && isDeleteAvailable(deploymentStatus.state)
  )
  const uninstallableServices = selectedRows.filter(
    ({ deploymentStatus }) => deploymentStatus && isDeleteAvailable(deploymentStatus.state)
  )
  const deployableServices = selectedRows.filter(
    ({ deploymentStatus }) =>
      deploymentStatus && (isDeployAvailable(deploymentStatus.state) || isRedeployAvailable(deploymentStatus.state))
  )
  const stoppableServices = selectedRows.filter(
    ({ deploymentStatus }) => deploymentStatus && isStopAvailable(deploymentStatus.state)
  )
  const deployableStacks = selectedStacks.filter((stack) => stack.latest_deployment?.status !== 'DEPLOYING')
  const deployableRows = [...deployableServices, ...deployableStacks]
  const canDeploy = deployableRows.length > 0
  const disabledDeployReason = match({ hasStacks, serviceCount: selectedRows.length })
    .with({ hasStacks: false }, () => 'No deployable services')
    .with({ serviceCount: 0 }, () => 'Wait for the current stack operation to finish')
    .otherwise(() => 'No deployable services or stacks')

  const handleDeployAllServices = () => {
    openModal({
      content: (
        <ConfirmationModal
          verb="deploy"
          impactedRows={deployableRows}
          selectedRows={[...selectedRows, ...selectedStacks]}
          stackCount={deployableStacks.length}
          onSubmit={async () => {
            setModalDismissible(false)
            try {
              for (const [index, stack] of deployableStacks.entries()) {
                const ack = await deployStack({ blueprintId: stack.id })
                onStackQueued?.(stack.id)
                if (
                  index < deployableStacks.length - 1 &&
                  !(await waitForStackExecution(client, environment.id, stack.id, ack))
                ) {
                  toast(
                    'warning',
                    `Waiting for ${stack.name} to start`,
                    'The remaining selection was not submitted. Try again once this deployment starts.'
                  )
                  return
                }
              }
              if (deployableServices.length > 0) {
                await deployAllServices({
                  environment,
                  payload: {
                    applications: deployableServices
                      .filter(({ serviceType }) => serviceType === 'APPLICATION')
                      .map(({ id }) => ({ application_id: id })),
                    containers: deployableServices
                      .filter(({ serviceType }) => serviceType === 'CONTAINER')
                      .map(({ id }) => ({ id })),
                    databases: deployableServices.filter(isDatabase).map(({ id }) => id),
                    jobs: deployableServices
                      .filter(({ serviceType }) => serviceType === 'JOB')
                      .map(({ id }) => ({ id })),
                    helms: deployableServices
                      .filter(({ serviceType }) => serviceType === 'HELM')
                      .map(({ id }) => ({ id })),
                    terraforms: deployableServices
                      .filter(({ serviceType }) => serviceType === 'TERRAFORM')
                      .map(({ id }) => ({ id })),
                  },
                })
              }
              resetRowSelection()
            } catch (error) {
              // Mutation errors have their own toast. Keep unsubmitted rows selected for retry.
              console.error(error)
            } finally {
              setModalDismissible(true)
              closeModal()
            }
          }}
          onCancel={closeModal}
        />
      ),
    })
  }

  const handleRestartAllServices = () =>
    openModal({
      content: (
        <ConfirmationModal
          verb="restart"
          impactedRows={restartableServices}
          selectedRows={selectedRows}
          onSubmit={async () => {
            try {
              await restartAllServices({
                environment,
                payload: {
                  application_ids: restartableServices
                    .filter(({ serviceType }) => serviceType === 'APPLICATION')
                    .map(({ id }) => id),
                  container_ids: restartableServices
                    .filter(({ serviceType }) => serviceType === 'CONTAINER')
                    .map(({ id }) => id),
                  database_ids: restartableServices.filter(isDatabase).map(({ id }) => id),
                },
              })
              resetRowSelection()
              closeModal()
            } catch (error) {
              console.error(error)
            }
          }}
          onCancel={closeModal}
        />
      ),
    })

  const handleStopAllServices = () =>
    openModal({
      content: (
        <ConfirmationModal
          verb="stop"
          impactedRows={stoppableServices}
          selectedRows={selectedRows}
          onSubmit={async () => {
            try {
              await stopAllServices({
                environment,
                payload: {
                  application_ids: stoppableServices
                    .filter(({ serviceType }) => serviceType === 'APPLICATION')
                    .map(({ id }) => id),
                  container_ids: stoppableServices
                    .filter(({ serviceType }) => serviceType === 'CONTAINER')
                    .map(({ id }) => id),
                  database_ids: stoppableServices.filter(isDatabase).map(({ id }) => id),
                  helm_ids: stoppableServices.filter(({ serviceType }) => serviceType === 'HELM').map(({ id }) => id),
                  job_ids: stoppableServices.filter(({ serviceType }) => serviceType === 'JOB').map(({ id }) => id),
                  terraform_ids: stoppableServices
                    .filter(({ serviceType }) => serviceType === 'TERRAFORM')
                    .map(({ id }) => id),
                },
              })
              resetRowSelection()
              closeModal()
            } catch (error) {
              console.error(error)
            }
          }}
          onCancel={closeModal}
        />
      ),
    })

  const handleDeleteAllServices = () => {
    openServiceRemoveModal({
      title: `Remove ${deletableServices.length} ${pluralize(deletableServices.length, 'service')}`,
      description: 'Choose how to remove these services',
      entities: deletableServices.map((service) => (
        <Badge variant="surface" size="base" key={`service-badge-${service.id}`}>
          {service.name}
        </Badge>
      )),
      actions: [
        {
          id: 'uninstall',
          title: 'Uninstall',
          description: (
            <div className="flex flex-col gap-2 text-neutral">
              <span>
                Stop and remove the services but keep all Qovery configuration, data and settings.
                <br />
                You can easily reinstall or redeploy later with the same configuration.
              </span>
              <div>
                <span className="font-medium text-neutral">What's deleted:</span>
                <ul className="list-disc pl-4">
                  <li>All services data</li>
                </ul>
              </div>
              <div>
                <span className="font-medium text-neutral">What's kept:</span>
                <ul className="list-disc pl-4">
                  <li>Qovery configuration</li>
                  <li>Environment variables</li>
                  <li>Network settings</li>
                </ul>
              </div>
            </div>
          ),
          icon: 'box-taped',
          color: 'brand',
          callback: async () => {
            try {
              await uninstallAllServices({
                environment,
                payload: {
                  application_ids: uninstallableServices
                    .filter(({ serviceType }) => serviceType === 'APPLICATION')
                    .map(({ id }) => id),
                  container_ids: uninstallableServices
                    .filter(({ serviceType }) => serviceType === 'CONTAINER')
                    .map(({ id }) => id),
                  database_ids: uninstallableServices.filter(isDatabase).map(({ id }) => id),
                  helm_ids: uninstallableServices
                    .filter(({ serviceType }) => serviceType === 'HELM')
                    .map(({ id }) => id),
                  job_ids: uninstallableServices.filter(({ serviceType }) => serviceType === 'JOB').map(({ id }) => id),
                  terraform_ids: uninstallableServices
                    .filter(({ serviceType }) => serviceType === 'TERRAFORM')
                    .map(({ id }) => id),
                },
              })
              resetRowSelection()
              closeModal()
            } catch (error) {
              console.error(error)
            }
          },
        },
        {
          id: 'delete',
          title: 'Delete permanently',
          description: (
            <div className="flex flex-col gap-2 text-neutral">
              <span>
                Permanently remove the services and all associated data.
                <br />
                This action cannot be undone.
              </span>
              <div>
                <span className="font-medium">What's deleted:</span>
                <ul className="list-disc pl-4">
                  <li>All services data</li>
                  <li>Qovery configuration</li>
                  <li>Logs and history</li>
                  <li>Environment variables</li>
                  <li>Network settings</li>
                </ul>
              </div>
            </div>
          ),
          icon: 'trash-can',
          color: 'red',
          callback: async () => {
            try {
              await deleteAllServices({
                environment,
                payload: {
                  application_ids: deletableServices
                    .filter(({ serviceType }) => serviceType === 'APPLICATION')
                    .map(({ id }) => id),
                  container_ids: deletableServices
                    .filter(({ serviceType }) => serviceType === 'CONTAINER')
                    .map(({ id }) => id),
                  database_ids: deletableServices.filter(isDatabase).map(({ id }) => id),
                  helm_ids: deletableServices.filter(({ serviceType }) => serviceType === 'HELM').map(({ id }) => id),
                  job_ids: deletableServices.filter(({ serviceType }) => serviceType === 'JOB').map(({ id }) => id),
                  terraform_ids: deletableServices
                    .filter(({ serviceType }) => serviceType === 'TERRAFORM')
                    .map(({ id }) => id),
                },
              })
              resetRowSelection()
            } catch (error) {
              console.error(error)
            }
          },
        },
      ],
      isDelete: true,
    })
  }

  const deployButton = (
    <Button color="brand" size="md" className="items-center" onClick={handleDeployAllServices} disabled={!canDeploy}>
      Deploy selected <Icon iconName="play" />
    </Button>
  )

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-overlay flex justify-center px-4">
      <div
        className={twMerge(
          'w-full max-w-[500px]',
          hasSelection ? 'pointer-events-auto' : 'pointer-events-none h-0 overflow-hidden'
        )}
      >
        <div
          className={twMerge(
            'flex items-center justify-between rounded-md border border-neutral bg-surface-neutralInvert-component p-2 pl-4 text-sm font-medium text-neutralInvert shadow-xl',
            hasSelection ? 'animate-action-bar-fade-in' : 'animate-action-bar-fade-out'
          )}
        >
          <span className="truncate">
            {hasStacks ? (
              selectionLabel(selectedRows.length, selectedStacks.length)
            ) : (
              <>
                {selectedRows.length} selected {pluralize(selectedRows.length, 'service')}
              </>
            )}
          </span>
          <button className="h-8 px-3 underline" type="button" onClick={() => resetRowSelection()}>
            Deselect
          </button>
          <div className="flex gap-3">
            {hasSelection && !canDeploy ? (
              <Tooltip content={disabledDeployReason}>
                <span
                  role="group"
                  aria-label="Deploy selected"
                  tabIndex={0}
                  className="inline-flex cursor-not-allowed rounded"
                >
                  {deployButton}
                </span>
              </Tooltip>
            ) : (
              deployButton
            )}
            {!hasStacks && (
              <DropdownMenu.Root modal={false}>
                <DropdownMenu.Trigger asChild>
                  <Button color="neutral" size="md" variant="surface" className="items-center">
                    More <Icon iconName="angle-down" />
                  </Button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Content>
                  <Tooltip content="No restartable services" disabled={restartableServices.length !== 0}>
                    <DropdownMenu.Item
                      icon={<Icon iconName="rotate-right" />}
                      onSelect={handleRestartAllServices}
                      disabled={restartableServices.length === 0}
                    >
                      Restart selected
                    </DropdownMenu.Item>
                  </Tooltip>
                  <Tooltip content="No stoppable services" disabled={stoppableServices.length !== 0}>
                    <DropdownMenu.Item
                      icon={<Icon iconName="circle-stop" />}
                      onSelect={handleStopAllServices}
                      disabled={stoppableServices.length === 0}
                    >
                      Stop selected
                    </DropdownMenu.Item>
                  </Tooltip>
                  <DropdownMenu.Separator />
                  <Tooltip content="No deletable services" disabled={deletableServices.length !== 0}>
                    <DropdownMenu.Item
                      color="red"
                      icon={<Icon iconName="trash" />}
                      onSelect={handleDeleteAllServices}
                      disabled={deletableServices.length === 0}
                    >
                      Remove selected
                    </DropdownMenu.Item>
                  </Tooltip>
                </DropdownMenu.Content>
              </DropdownMenu.Root>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
export default ServiceListActionBar
