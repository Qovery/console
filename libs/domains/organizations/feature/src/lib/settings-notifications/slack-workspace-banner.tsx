import { useQuery } from '@tanstack/react-query'
import { IconEnum } from '@qovery/shared/enums'
import { useDeleteSlackInstallation } from '@qovery/shared/slack-bot/feature'
import { Badge, Button, DropdownMenu, Icon, Skeleton, useModalConfirmation } from '@qovery/shared/ui'
import { queries } from '@qovery/state/util-queries'

export function SlackWorkspaceBanner({
  organizationId,
  onConnectSlack,
}: {
  organizationId: string
  onConnectSlack: () => void
}) {
  const {
    data: installations = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    ...queries.slackBot.installations({ organizationId }),
  })

  const deleteInstallation = useDeleteSlackInstallation({ organizationId })
  const { openModalConfirmation } = useModalConfirmation()

  const activeInstallations = installations.filter((i) => i.active && !i.error_state)
  const hasInstallation = activeInstallations.length > 0
  const firstInstallation = activeInstallations[0]

  if (isLoading) {
    return (
      <div className="inline-flex items-center gap-3 rounded-md border border-neutral px-4 py-2">
        <Skeleton width={120} height={16} show />
      </div>
    )
  }

  if (isError && !hasInstallation) {
    return (
      <div className="inline-flex items-center gap-3 rounded-md border border-neutral px-4 py-2">
        <Icon iconName="slack" iconStyle="brands" className="text-lg" />
        <span className="text-sm text-neutral-subtle">Unable to reach Slack service</span>
        <Button size="xs" variant="outline" color="neutral" onClick={() => refetch()}>
          <Icon iconName="arrow-rotate-right" />
          Retry
        </Button>
      </div>
    )
  }

  if (!hasInstallation) {
    return (
      <div className="flex items-center gap-4 rounded-lg border border-neutral bg-surface-neutral px-5 py-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-neutral">
          <Icon name={IconEnum.SLACK} className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-neutral">No Slack workspace connected</p>
          <p className="text-sm text-neutral-subtle">
            Connect your Slack workspace to start receiving deployment alerts.
          </p>
        </div>
        <Button size="lg" variant="outline" color="neutralInverted" className="shrink-0" onClick={onConnectSlack}>
          <Icon name={IconEnum.SLACK} className="h-4 w-4" />
          Connect Slack
        </Button>
      </div>
    )
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="focus-visible:ring-brand flex w-[60%] items-center justify-between rounded-md border border-neutral px-4 py-3 transition-colors hover:bg-surface-neutral-subtle focus:outline-none focus-visible:ring-2"
        >
          <div className="flex min-w-0 items-center gap-3">
            <Icon iconName="slack" iconStyle="brands" className="shrink-0 text-lg" />
            <span className="truncate text-sm font-medium text-neutral">{firstInstallation.slack_team_name}</span>
          </div>
          <div className="flex items-center gap-2">
            <Badge size="base" color="green" variant="surface" className="gap-1 font-medium">
              <Icon iconName="circle" iconStyle="solid" className="text-[6px] text-positive" />
              Connected
            </Badge>
            <Icon iconName="chevron-down" className="text-xs text-neutral-subtle" />
          </div>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="end">
        <DropdownMenu.Item icon={<Icon iconName="arrow-rotate-right" />} onSelect={onConnectSlack}>
          Reconnect workspace
        </DropdownMenu.Item>
        <DropdownMenu.Item
          color="red"
          icon={<Icon iconName="link-slash" />}
          onSelect={() =>
            openModalConfirmation({
              title: 'Disconnect Slack workspace',
              description:
                'This will remove the Slack integration and all associated notification rules. To confirm, please type:',
              confirmationMethod: 'action',
              confirmationAction: 'disconnect',
              name: firstInstallation.slack_team_name,
              action: () => deleteInstallation.mutateAsync(),
            })
          }
        >
          Disconnect workspace
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  )
}
