import { type Environment } from 'qovery-typescript-axios'
import { type ComponentProps } from 'react'
import { Button, DropdownMenu, Icon, Link, Tooltip, useModalConfirmation } from '@qovery/shared/ui'
import { useDeleteStack } from '../../hooks/use-delete-stack/use-delete-stack'
import { useDeployStack } from '../../hooks/use-deploy-stack/use-deploy-stack'
import { MetadataSubMenu, getEnvironmentMetadata } from '../../service-actions/metadata-sub-menu'
import { type StackGroup, getStackMemberLabel } from './service-list-stacks-utils'

// While an operation runs, the API refuses a deploy or a delete (409), or ignores a second delete
function StackMenuItem({ isBusy, children, ...props }: ComponentProps<typeof DropdownMenu.Item> & { isBusy: boolean }) {
  return (
    <DropdownMenu.Item {...props} disabled={isBusy}>
      {isBusy ? (
        <Tooltip content="Available once the current operation ends">
          <span>{children}</span>
        </Tooltip>
      ) : (
        children
      )}
    </DropdownMenu.Item>
  )
}

export function getStackDeleteWarning(group: StackGroup<{ name: string }>) {
  if (group.stack.site) {
    return group.stack.site.url
      ? 'This will take your site offline and permanently delete its services and data.'
      : 'This will permanently delete your site, its services and their data.'
  }

  const parts = group.members.map((entry) =>
    getStackMemberLabel(entry.member, entry.kind === 'service' ? entry.service : undefined)
  )

  return parts.length > 0
    ? `This deletes ${parts.join(', ')} and their data. This can't be undone.`
    : "This can't be undone."
}

export interface StackActionsProps {
  group: StackGroup<{ name: string }>
  environment: Environment
}

export function StackActions({ group, environment }: StackActionsProps) {
  const { stack } = group
  const deployment = stack.latest_deployment
  // Only environment executions have pipeline logs. Member dispatches and queued requests use bare UUIDs.
  const executionId = deployment?.execution_id
  const { mutate: deployStack, isLoading: isDeploying } = useDeployStack({ environmentId: environment.id })
  const { mutateAsync: deleteStack, isLoading: isDeleting } = useDeleteStack({ environmentId: environment.id })
  const isBusy = isDeploying || isDeleting || deployment?.status === 'DEPLOYING'
  const isRedeploy = deployment?.status === 'RUNNING'
  const { openModalConfirmation } = useModalConfirmation()

  const openDeleteConfirmation = () =>
    openModalConfirmation({
      title: `Delete ${stack.name}`,
      description: getStackDeleteWarning(group),
      placeholder: 'Type "delete" to confirm',
      name: stack.name,
      confirmationMethod: 'action',
      action: () => deleteStack({ blueprintId: stack.id }),
    })

  return (
    <div className="flex items-center gap-1.5">
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button aria-label="Manage deployment" color="neutral" variant="outline" size="sm" iconOnly>
            <Tooltip content="Manage deployment">
              <div className="flex h-full w-full items-center justify-center">
                {isBusy ? (
                  <span className="flex h-4 w-4 items-center justify-center">
                    <Icon iconName="loader" className="block animate-spin leading-none" />
                  </span>
                ) : (
                  <Icon iconName="rocket" />
                )}
              </div>
            </Tooltip>
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Content>
          <StackMenuItem
            isBusy={isBusy}
            icon={<Icon iconName={isRedeploy ? 'rotate-right' : 'play'} />}
            onSelect={() => deployStack({ blueprintId: stack.id })}
          >
            {isRedeploy ? 'Redeploy' : 'Deploy'}
          </StackMenuItem>
        </DropdownMenu.Content>
      </DropdownMenu.Root>

      {executionId?.startsWith(`${environment.id}-`) ? (
        <Tooltip content="Logs">
          <Link
            as="button"
            to="/organization/$organizationId/project/$projectId/environment/$environmentId/deployment/$deploymentId"
            params={{
              organizationId: environment.organization.id,
              projectId: environment.project.id,
              environmentId: environment.id,
              deploymentId: executionId,
            }}
            color="neutral"
            variant="outline"
            size="sm"
            iconOnly
            aria-label="Logs"
          >
            <Icon iconName="scroll" />
          </Link>
        </Tooltip>
      ) : (
        <Tooltip content={isBusy ? 'Logs will be available when the operation starts' : 'No logs available'}>
          <span role="group" aria-label="Logs" tabIndex={0} className="inline-flex cursor-not-allowed rounded">
            <Button aria-label="Logs" color="neutral" variant="outline" size="sm" iconOnly disabled>
              <Icon iconName="scroll" />
            </Button>
          </span>
        </Tooltip>
      )}

      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button aria-label="Other actions" variant="outline" size="sm" iconOnly>
            <Tooltip content="Other actions">
              <div className="flex h-full w-full items-center justify-center">
                <Icon iconName="ellipsis-v" />
              </div>
            </Tooltip>
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Content>
          <MetadataSubMenu
            title="Service metadata"
            metadata={[...getEnvironmentMetadata(environment), { label: 'Blueprint ID', value: stack.id }]}
          />
          <DropdownMenu.Separator />
          <StackMenuItem isBusy={isBusy} color="red" icon={<Icon iconName="trash" />} onSelect={openDeleteConfirmation}>
            Delete
          </StackMenuItem>
        </DropdownMenu.Content>
      </DropdownMenu.Root>
    </div>
  )
}

export default StackActions
