import { type IconName, type IconStyle } from '@fortawesome/fontawesome-common-types'
import { useParams } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { match } from 'ts-pattern'
import {
  isAgenticWorkflow,
  isApplicationWithImageSource,
  isBlueprintService,
  isEditableService,
} from '@qovery/domains/services/data-access'
import { useService } from '@qovery/domains/services/feature'
import { isContainerGitSource, isHelmGitSource, isJobGitSource } from '@qovery/shared/enums'
import { Sidebar } from '@qovery/shared/ui'

export interface ServiceSettingsLayoutProps {
  children: ReactNode
}

type SidebarSettingsLinkItem = {
  title: string
  to: string
  icon: IconName
  iconStyle?: IconStyle
}

type SidebarSettingsGroupItem = {
  title: string
  icon: IconName
  subLinks: Array<{
    title: string
    to: string
  }>
}

type SidebarSettingsItem = SidebarSettingsLinkItem | SidebarSettingsGroupItem

const toSettingsPath = (basePath: string, suffix: string) => `${basePath}${suffix}`

export function ServiceSettingsLayout({ children }: ServiceSettingsLayoutProps) {
  const {
    organizationId = '',
    projectId = '',
    environmentId = '',
    serviceId = '',
  } = useParams({
    strict: false,
  })
  const pathSettings = `/organization/${organizationId}/project/${projectId}/environment/${environmentId}/service/${serviceId}/settings`

  const linkItem = (title: string, to: string, icon: IconName, iconStyle?: IconStyle): SidebarSettingsLinkItem => ({
    title,
    to,
    icon,
    iconStyle,
  })

  const { data: service } = useService({ environmentId, serviceId, suspense: true })
  if (!service) {
    return null
  }

  const generalLink = linkItem('General', toSettingsPath(pathSettings, '/general'), 'gear')
  const blueprintConfigurationLink = linkItem(
    'Blueprint configuration',
    toSettingsPath(pathSettings, '/blueprint-configuration'),
    'sliders'
  )

  const valuesOverrideLink: SidebarSettingsGroupItem = {
    title: 'Values',
    icon: 'key' as const,
    subLinks: [
      {
        title: 'Override as file',
        to: toSettingsPath(pathSettings, '/values-override-file'),
      },
      {
        title: 'Override as arguments',
        to: toSettingsPath(pathSettings, '/values-override-arguments'),
      },
    ],
  }

  const networkingLink = linkItem('Networking', toSettingsPath(pathSettings, '/networking'), 'plug')
  const dockerfileLink = linkItem('Dockerfile', toSettingsPath(pathSettings, '/dockerfile'), 'box')

  const configureJobLink: SidebarSettingsLinkItem = {
    title: match(service)
      .with(
        { serviceType: 'JOB', job_type: 'CRON' },
        { serviceType: 'JOB', job_type: 'KEDA' },
        () => 'Job configuration'
      )
      .with({ serviceType: 'JOB', job_type: 'LIFECYCLE' }, () => 'Triggers')
      .otherwise(() => 'Configuration'),
    to: toSettingsPath(pathSettings, '/configure'),
    icon: 'gears' as const,
  }

  const resourcesLink = linkItem('Resources', toSettingsPath(pathSettings, '/resources'), 'chart-bullet')
  const storageLink = linkItem('Storage', toSettingsPath(pathSettings, '/storage'), 'hard-drive')
  const domainLink = linkItem('Domain', toSettingsPath(pathSettings, '/domain'), 'earth-americas')
  const portLink = linkItem('Port', toSettingsPath(pathSettings, '/port'), 'plug')
  const healthchecksLink = linkItem('Health checks', toSettingsPath(pathSettings, '/health-checks'), 'shield-check')
  const deploymentRestrictionsLink = linkItem(
    'Deployment restrictions',
    toSettingsPath(pathSettings, '/deployment-restrictions'),
    'cart-flatbed'
  )
  const buildSettingsLink = linkItem('Build settings', toSettingsPath(pathSettings, '/build-settings'), 'wrench')
  const advancedSettingsLink = linkItem(
    'Advanced settings',
    toSettingsPath(pathSettings, '/advanced-settings'),
    'gears'
  )
  const dangerZoneLink = linkItem('Danger zone', toSettingsPath(pathSettings, '/danger-zone'), 'skull')
  const terraformConfigurationLink = linkItem(
    'Terraform configuration',
    toSettingsPath(pathSettings, '/terraform-configuration'),
    'sliders'
  )
  const terraformArgumentsLink = linkItem(
    'Terraform arguments',
    toSettingsPath(pathSettings, '/terraform-arguments'),
    'play-circle',
    'regular'
  )
  const aiConfigurationLink = linkItem('AI configuration', toSettingsPath(pathSettings, '/ai-configuration'), 'brain')
  const connectionsLink = linkItem('Connections', toSettingsPath(pathSettings, '/connections'), 'plug')
  const automationsLink = linkItem('Automations', toSettingsPath(pathSettings, '/automations'), 'stopwatch')
  const governanceLink = linkItem('Governance', toSettingsPath(pathSettings, '/governance'), 'shield-halved')
  const outputsLink = linkItem('Outputs', toSettingsPath(pathSettings, '/outputs'), 'wave-pulse')
  const blueprintTerraformSettingsLinks = [
    generalLink,
    blueprintConfigurationLink,
    resourcesLink,
    advancedSettingsLink,
    dangerZoneLink,
  ]
  const blueprintHelmSettingsLinks = [generalLink, blueprintConfigurationLink, advancedSettingsLink, dangerZoneLink]

  const linksSettings: SidebarSettingsItem[] = isAgenticWorkflow(service)
    ? [
        generalLink,
        aiConfigurationLink,
        connectionsLink,
        automationsLink,
        outputsLink,
        governanceLink,
        advancedSettingsLink,
        dangerZoneLink,
      ]
    : isEditableService(service)
      ? match(service)
          .with({ serviceType: 'APPLICATION' }, (application) => [
            generalLink,
            resourcesLink,
            storageLink,
            domainLink,
            portLink,
            healthchecksLink,
            ...(isApplicationWithImageSource(application) ? [] : [deploymentRestrictionsLink, buildSettingsLink]),
            advancedSettingsLink,
            dangerZoneLink,
          ])
          .with({ serviceType: 'CONTAINER' }, (container) => [
            generalLink,
            resourcesLink,
            storageLink,
            domainLink,
            portLink,
            healthchecksLink,
            ...(isContainerGitSource(container.source) ? [deploymentRestrictionsLink] : []),
            advancedSettingsLink,
            dangerZoneLink,
          ])
          .with({ serviceType: 'HELM' }, (helm) =>
            isBlueprintService(helm)
              ? blueprintHelmSettingsLinks
              : [
                  generalLink,
                  valuesOverrideLink,
                  networkingLink,
                  domainLink,
                  ...(isHelmGitSource(helm.source) ? [deploymentRestrictionsLink] : []),
                  advancedSettingsLink,
                  dangerZoneLink,
                ]
          )
          .with({ serviceType: 'TERRAFORM' }, () =>
            isBlueprintService(service)
              ? blueprintTerraformSettingsLinks
              : [
                  generalLink,
                  terraformConfigurationLink,
                  terraformArgumentsLink,
                  resourcesLink,
                  deploymentRestrictionsLink,
                  buildSettingsLink,
                  advancedSettingsLink,
                  dangerZoneLink,
                ]
          )
          .with({ serviceType: 'JOB' }, (job) => [
            generalLink,
            ...(job.job_type === 'LIFECYCLE' && isJobGitSource(job.source) ? [dockerfileLink] : []),
            configureJobLink,
            resourcesLink,
            deploymentRestrictionsLink,
            buildSettingsLink,
            advancedSettingsLink,
            dangerZoneLink,
          ])
          .with({ serviceType: 'DATABASE' }, () => [generalLink, resourcesLink, dangerZoneLink])
          .exhaustive()
      : []

  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <aside className="relative shrink-0 self-stretch border-b border-neutral md:min-h-[calc(100dvh-2.75rem-4rem)] md:w-52 md:border-b-0 md:border-r">
        <div className="md:sticky md:top-16">
          <Sidebar.Root mobileLabel="Settings sections" className="md:mt-6">
            {linksSettings.map((link) =>
              'subLinks' in link ? (
                <Sidebar.Group key={link.title} title={link.title} icon={link.icon} defaultOpen>
                  {link.subLinks.map((subLink) => (
                    <Sidebar.SubItem key={subLink.to} to={subLink.to}>
                      {subLink.title}
                    </Sidebar.SubItem>
                  ))}
                </Sidebar.Group>
              ) : (
                <Sidebar.Item
                  key={link.to}
                  to={link.to}
                  icon={link.icon}
                  iconStyle={'iconStyle' in link ? link.iconStyle : undefined}
                >
                  {link.title}
                </Sidebar.Item>
              )
            )}
          </Sidebar.Root>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="container mx-auto px-0">{children}</div>
      </div>
    </div>
  )
}

export default ServiceSettingsLayout
