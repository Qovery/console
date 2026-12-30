import clsx from 'clsx'
import { type ComponentPropsWithoutRef, type ElementRef, forwardRef } from 'react'
import { match } from 'ts-pattern'
import { type AnyService } from '@qovery/domains/services/data-access'
import { Avatar, Icon } from '@qovery/shared/ui'
import { type IconURI, ServiceIcons } from '../service-icon/service-icon'

interface ServiceIconAvatarProps extends ComponentPropsWithoutRef<typeof Avatar> {
  iconUri?: string | null
  iconAlt?: string
  iconClassName?: string
  fillIcon?: boolean
}

export const ServiceIconAvatar = forwardRef<ElementRef<typeof Avatar>, ServiceIconAvatarProps>(
  function ServiceIconAvatar({ iconUri, iconAlt, iconClassName, fillIcon, fallback, ...props }, ref) {
    const icon = iconUri ? ServiceIcons[iconUri as IconURI] : undefined

    return (
      <Avatar
        ref={ref}
        {...props}
        fallback={
          icon ? (
            <img
              src={icon.icon}
              alt={iconAlt ?? icon.title}
              height={fillIcon ? '100%' : undefined}
              width={fillIcon ? '100%' : undefined}
              className={clsx('max-h-full max-w-full object-contain', iconClassName, icon.className)}
            />
          ) : (
            fallback
          )
        }
      />
    )
  }
)

// XXX: Todo remove `job_type`
// https://qovery.atlassian.net/jira/software/projects/FRT/boards/23?selectedIssue=FRT-1427
type ServiceAvatarRadius = 'none' | 'sm' | 'md' | 'full'

export interface ServiceAvatarProps extends Omit<ComponentPropsWithoutRef<typeof Avatar>, 'fallback' | 'size'> {
  size?: ComponentPropsWithoutRef<typeof Avatar>['size'] | 'custom'
  serviceAvatarRadius?: ServiceAvatarRadius
  service:
    | {
        icon_uri: string
        serviceType: Extract<AnyService['service_type'], 'JOB'>
        job_type: 'CRON' | 'LIFECYCLE' | 'KEDA'
      }
    | {
        icon_uri: string
        serviceType: Exclude<AnyService['service_type'], 'JOB'>
        job_type?: never
      }
}

export const ServiceAvatar = forwardRef<ElementRef<typeof Avatar>, ServiceAvatarProps>(function ServiceAvatar(
  { service, serviceAvatarRadius = 'full', ...props },
  ref
) {
  const iconName = match(service)
    .with({ serviceType: 'HELM' }, () => 'HELM')
    .with({ serviceType: 'JOB', job_type: 'LIFECYCLE' }, () => 'LIFECYCLE_JOB')
    // A job run by KEDA is a scheduled job, as a cron job
    .with({ serviceType: 'JOB', job_type: 'CRON' }, { serviceType: 'JOB', job_type: 'KEDA' }, () => 'CRON_JOB')
    .with({ serviceType: 'ARGOCD_APP' }, () => 'ARGOCD')
    .with({ serviceType: 'AGENTIC_WORKFLOW' }, () => 'AGENTIC_WORKFLOW')
    .with({ serviceType: 'APPLICATION' }, { serviceType: 'CONTAINER' }, () => 'APPLICATION')
    .with({ serviceType: 'DATABASE' }, () => 'DATABASE')
    .with({ serviceType: 'TERRAFORM' }, () => 'TERRAFORM')
    .exhaustive()

  return (
    <ServiceIconAvatar
      ref={ref}
      iconUri={service.icon_uri}
      iconAlt={service.serviceType}
      iconClassName={`rounded-${serviceAvatarRadius}`}
      fillIcon
      fallback={<Icon name={iconName} height="100%" width="100%" />}
      {...props}
    />
  )
})
