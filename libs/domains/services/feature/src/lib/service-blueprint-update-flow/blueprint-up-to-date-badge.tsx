import { Badge, Icon } from '@qovery/shared/ui'

export function BlueprintUpToDateBadge() {
  return (
    <Badge variant="surface" color="neutral" className="cursor-default gap-1 whitespace-nowrap font-medium">
      <Icon className="h-3 w-3" iconName="circle-check" iconStyle="regular" />
      Blueprint is up to date
    </Badge>
  )
}
