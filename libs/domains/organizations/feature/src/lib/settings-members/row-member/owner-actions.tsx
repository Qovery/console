import { Button, Icon, Tooltip } from '@qovery/shared/ui'

export function OwnerActions({ displayName }: { displayName: string }) {
  return (
    <div className="flex justify-end">
      <Tooltip content="You cannot remove the organization owner. Please transfer ownership first.">
        <span
          role="group"
          tabIndex={0}
          aria-label={'Remove member ' + displayName}
          className="inline-flex cursor-not-allowed rounded"
        >
          <Button
            type="button"
            aria-label={'Remove member ' + displayName}
            variant="outline"
            color="neutral"
            size="sm"
            iconOnly
            disabled
          >
            <Icon iconName="trash" iconStyle="regular" />
          </Button>
        </span>
      </Tooltip>
    </div>
  )
}
