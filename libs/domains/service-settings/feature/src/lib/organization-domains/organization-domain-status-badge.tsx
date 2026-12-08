import { type IconName } from '@fortawesome/fontawesome-common-types'
import { Badge, type BadgeProps, Icon } from '@qovery/shared/ui'
import { twMerge } from '@qovery/shared/util-js'
import { type DomainDnsStatus } from '../utils/summarize-domain-dns-checks'

export const DOMAIN_DNS_STATUS_DISPLAY: Record<
  DomainDnsStatus,
  { label: string; color: NonNullable<BadgeProps['color']>; iconName: IconName }
> = {
  failing: { label: 'Failing', color: 'red', iconName: 'circle-exclamation' },
  unknown: { label: 'Unknown', color: 'neutral', iconName: 'circle-question' },
  valid: { label: 'Valid', color: 'green', iconName: 'circle-check' },
}

export function OrganizationDomainStatusBadge({ status, className }: { status: DomainDnsStatus; className?: string }) {
  const { label, color, iconName } = DOMAIN_DNS_STATUS_DISPLAY[status]
  return (
    <Badge variant="surface" color={color} className={twMerge('gap-1 rounded-md font-medium', className)}>
      <Icon iconName={iconName} iconStyle="regular" className="text-[12px]" />
      {label}
    </Badge>
  )
}

// Shown in place of a status while the DNS is checked.
export function OrganizationDomainLoadingBadge({ className }: { className?: string }) {
  return (
    <Badge variant="surface" color="sky" className={twMerge('gap-1 rounded-md font-medium', className)}>
      <Icon iconName="loader" iconStyle="regular" className="animate-spin text-[12px]" />
      Loading…
    </Badge>
  )
}
