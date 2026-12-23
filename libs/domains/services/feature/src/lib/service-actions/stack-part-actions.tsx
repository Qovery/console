import { type Environment } from 'qovery-typescript-axios'
import { Button, DropdownMenu, Icon, Link, Tooltip } from '@qovery/shared/ui'
import { MetadataSubMenu, getEnvironmentMetadata } from './metadata-sub-menu'

export interface StackPartActionsProps {
  environment: Environment
  serviceId: string
  variant?: 'default' | 'header'
}

export function StackPartActions({ environment, serviceId, variant = 'default' }: StackPartActionsProps) {
  const params = {
    organizationId: environment.organization.id,
    projectId: environment.project.id,
    environmentId: environment.id,
    serviceId,
  }

  return (
    <div className="flex items-center gap-1.5">
      {variant === 'default' && (
        <>
          {/* Keeps Logs and the menu in line with the rows that have a Manage deployment button */}
          <span aria-hidden className="w-7 shrink-0" />
          <Tooltip content="Logs">
            <Link
              as="button"
              to="/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/service-logs"
              params={params}
              color="neutral"
              variant="outline"
              size="sm"
              iconOnly
              aria-label="Logs"
            >
              <Icon iconName="scroll" />
            </Link>
          </Tooltip>
        </>
      )}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button aria-label="Other actions" variant="outline" size={variant === 'header' ? 'md' : 'sm'} iconOnly>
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
            metadata={[...getEnvironmentMetadata(environment), { label: 'Service ID', value: serviceId }]}
          />
          <DropdownMenu.Item icon={<Icon iconName="gear" />} asChild>
            <Link
              className="gap-0"
              to="/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/settings/general"
              params={params}
            >
              Settings
            </Link>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Root>
    </div>
  )
}

export default StackPartActions
