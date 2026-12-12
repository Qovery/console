import { Link, useParams } from '@tanstack/react-router'
import { type ApplicationGitRepository, type Credentials, type Environment } from 'qovery-typescript-axios'
import { type ReactNode, Suspense } from 'react'
import { P, match } from 'ts-pattern'
import {
  ClusterAvatar,
  ClusterRunningStatusIndicator,
  useCluster,
  useClusterRunningStatusSocket,
} from '@qovery/domains/clusters/feature'
import {
  type AnyService,
  type Database,
  getBlueprintGitRepository,
  isAgenticWorkflow,
  isArgoCd,
  isBlueprintService,
  isGitContainer,
} from '@qovery/domains/services/data-access'
import {
  IconEnum,
  ServiceTypeEnum,
  isContainerGitSource,
  isContainerImageSource,
  isHelmGitSource,
  isHelmRepositorySource,
  isJobContainerSource,
  isJobGitSource,
} from '@qovery/shared/enums'
import {
  Badge,
  Button,
  CopyToClipboard,
  ExternalLink,
  Heading,
  Icon,
  Tooltip,
  Truncate,
  toast,
} from '@qovery/shared/ui'
import { buildGitProviderUrl } from '@qovery/shared/util-git'
import { useCopyToClipboard } from '@qovery/shared/util-hooks'
import { containerRegistryKindToIcon, upperCaseFirstLetter } from '@qovery/shared/util-js'
import { AgenticWorkflowServiceActions } from '../../agentic-workflow-service-actions/agentic-workflow-service-actions'
import { ArgoCdServiceActions } from '../../argocd-service-actions/argocd-service-actions'
import AutoDeployBadge from '../../auto-deploy-badge/auto-deploy-badge'
import { DeployedCommit } from '../../deployed-commit/deployed-commit'
import { useBlueprintDatabaseMasterCredentials } from '../../hooks/use-blueprint-database-master-credentials/use-blueprint-database-master-credentials'
import { useBlueprintDatabase } from '../../hooks/use-blueprint-database/use-blueprint-database'
import { useMasterCredentials } from '../../hooks/use-master-credentials/use-master-credentials'
import { getDatabaseConnectionUri } from '../../service-access-modal/service-access-modal'
import { ServiceActions } from '../../service-actions/service-actions'
import { ServiceAvatar } from '../../service-avatar/service-avatar'
import { BlueprintMetadata, BlueprintMetadataSkeleton } from '../../service-blueprint-update-flow/blueprint-metadata'
import { ServiceLinksPopover } from '../../service-links-popover/service-links-popover'
import { ServiceStateChip } from '../../service-state-chip/service-state-chip'

export function GitRepository({ gitRepository }: { gitRepository: ApplicationGitRepository }) {
  return (
    <>
      {gitRepository.provider && (
        <Badge variant="outline" className="max-w-full gap-1 whitespace-nowrap">
          <Icon width={12} name={gitRepository.provider} />
          {match(gitRepository.provider)
            .with('GITHUB', () => 'GitHub')
            .with('GITLAB', () => 'GitLab')
            .with('BITBUCKET', () => 'Bitbucket')
            .otherwise(() => upperCaseFirstLetter(gitRepository.provider))}
        </Badge>
      )}
      {gitRepository.url && gitRepository.name && (
        <a href={buildGitProviderUrl(gitRepository.url)} target="_blank" rel="noopener noreferrer">
          <Button color="neutral" variant="outline" size="xs" className="text-nowrap">
            <Truncate text={gitRepository.name} truncateLimit={17} />
          </Button>
        </a>
      )}
      {gitRepository.branch && gitRepository.url && (
        <a
          href={buildGitProviderUrl(gitRepository.url, gitRepository.branch)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Button color="neutral" variant="outline" size="xs">
            <Icon iconName="code-branch" iconStyle="regular" height={14} width={14} />
            <Truncate text={gitRepository.branch} truncateLimit={17} />
          </Button>
        </a>
      )}
    </>
  )
}

export interface ServiceHeaderProps {
  environment: Environment
  service: AnyService
}

interface ServiceHeaderIdentityProps {
  environment: Environment
  service: AnyService
}

function ServiceHeaderIdentity({ environment, service }: ServiceHeaderIdentityProps) {
  const { organizationId = '' } = useParams({ strict: false })

  const { data: cluster } = useCluster({ organizationId, clusterId: environment.cluster_id, suspense: true })
  const isArgoCdService = isArgoCd(service)
  const isAgenticWorkflowService = isAgenticWorkflow(service)
  const blueprintId = isBlueprintService(service) ? service.blueprint_id : undefined
  const blueprintGitRepository = isBlueprintService(service) ? getBlueprintGitRepository(service) : undefined

  useClusterRunningStatusSocket({ organizationId, clusterId: environment.cluster_id })

  return (
    <div className="flex items-center justify-between gap-x-4 gap-y-3 max-md:flex-wrap">
      <div className="flex min-w-0 items-center gap-2 max-md:flex-wrap">
        <ServiceAvatar
          size="sm"
          radius="none"
          serviceAvatarRadius="md"
          service={
            service.serviceType === 'JOB'
              ? {
                  icon_uri: service.icon_uri ?? '',
                  serviceType: 'JOB' as const,
                  job_type: service.job_type,
                }
              : {
                  icon_uri: service.icon_uri ?? '',
                  serviceType: service.serviceType,
                }
          }
        />
        <Tooltip content={service.name}>
          <Heading className="min-w-0 max-w-full truncate">{service.name}</Heading>
        </Tooltip>
        <ServiceStateChip
          className="ml-0.5 shrink-0"
          mode="running"
          environmentId={environment.id}
          serviceId={service.id}
        />
        {isArgoCdService && (
          <>
            <span className="ml-0.5 mr-2 h-4 w-px shrink-0 bg-surface-neutral-component" />
            <span className="flex h-5 items-center rounded border border-argocd-subtle bg-surface-argocd-subtle px-0.5 text-xs font-bold uppercase text-argocd retina:border-[0.5px]">
              ARGOCD
            </span>
          </>
        )}
        {blueprintId && (
          <>
            <span className="ml-2 mr-0.5 h-4 w-px shrink-0 bg-surface-neutral-component" />
            <Suspense fallback={<BlueprintMetadataSkeleton showRepository={false} showUpdateBadge={false} />}>
              <BlueprintMetadata
                blueprintId={blueprintId}
                gitRepository={blueprintGitRepository}
                service={service}
                linkVersionToSettings
                showRepository={false}
                showUpdateBadge={false}
              />
            </Suspense>
          </>
        )}
        <span className="ml-2 mr-0.5 h-4 w-px shrink-0 bg-surface-neutral-component" />
        <div className="flex shrink-0 items-center gap-1 text-ssm">
          <ClusterAvatar cluster={cluster} size="sm" />
          <Link
            to="/organization/$organizationId/cluster/$clusterId/overview"
            params={{ organizationId, clusterId: environment.cluster_id }}
            className="hover:underline"
          >
            {environment.cluster_name}
          </Link>
          {cluster && <ClusterRunningStatusIndicator cluster={cluster} type="dot" />}
        </div>
      </div>
      {isArgoCdService ? (
        <ArgoCdServiceActions variant="header" environment={environment} service={service} />
      ) : isAgenticWorkflowService ? (
        <AgenticWorkflowServiceActions variant="header" environment={environment} service={service} />
      ) : (
        <ServiceActions environment={environment} serviceId={service.id} variant="header" />
      )}
    </div>
  )
}

interface ServiceHeaderMetadataProps {
  service: AnyService
}

function ServiceHeaderMetadata({ service }: ServiceHeaderMetadataProps) {
  const { organizationId = '', projectId = '', environmentId = '', serviceId = '' } = useParams({ strict: false })
  const { data: masterCredentials } = useMasterCredentials({
    serviceId,
    serviceType: isAgenticWorkflow(service) ? undefined : service?.service_type,
  })
  const [, copyToClipboard] = useCopyToClipboard()
  const blueprintId = 'blueprint_id' in service ? service.blueprint_id : undefined
  const gitRepository = isAgenticWorkflow(service)
    ? undefined
    : match(service)
        .with({ serviceType: 'APPLICATION' }, ({ git_repository }) => git_repository)
        .with({ serviceType: 'CONTAINER', source: P.when(isContainerGitSource) }, ({ source }) => source.git_repository)
        .with({ serviceType: 'JOB', source: P.when(isJobGitSource) }, ({ source }) => source.docker?.git_repository)
        .with({ serviceType: 'HELM', source: P.when(isHelmGitSource) }, ({ source }) => source.git?.git_repository)
        .with({ serviceType: 'TERRAFORM' }, ({ terraform_files_source }) => terraform_files_source?.git?.git_repository)
        .with({ serviceType: 'ARGOCD_APP' }, ({ git_repository }) => git_repository)
        .otherwise(() => undefined)

  const containerImage = match(service)
    .with({ serviceType: ServiceTypeEnum.JOB, source: P.when(isJobContainerSource) }, ({ source }) => source.image)
    .with({ serviceType: 'APPLICATION', source: P.when(isContainerImageSource) }, ({ source }) => source.image)
    .with({ serviceType: ServiceTypeEnum.CONTAINER, source: P.when(isContainerGitSource) }, () => undefined)
    .with({ serviceType: ServiceTypeEnum.CONTAINER }, ({ image_name, tag, registry }) => ({
      image_name,
      tag,
      registry,
    }))
    .otherwise(() => undefined)

  const helmRepository = match(service)
    .with({ serviceType: 'HELM', source: P.when(isHelmRepositorySource) }, ({ source }) => source.repository)
    .otherwise(() => undefined)

  const databaseSource = match(service)
    .with({ serviceType: ServiceTypeEnum.DATABASE }, ({ accessibility, mode, type, version }) => ({
      accessibility,
      mode,
      type,
      version,
      masterCredentials,
    }))
    .otherwise(() => undefined)

  // A blueprint database is a terraform service: kind and credentials come from its blueprint
  const { data: blueprintDatabase } = useBlueprintDatabase({
    blueprintId: blueprintId ?? '',
    enabled: isBlueprintService(service) && service.serviceType === ServiceTypeEnum.TERRAFORM,
  })
  const { data: blueprintDatabaseCredentials } = useBlueprintDatabaseMasterCredentials({
    blueprintId: blueprintId ?? '',
    enabled: Boolean(blueprintDatabase?.endpoint),
  })

  const isArgoCdService = isArgoCd(service)
  const isAgenticWorkflowService = isAgenticWorkflow(service)

  const handleCopyCredentials = (source: Pick<Database, 'type' | 'mode'>, credentials: Credentials) => {
    const connectionURI = getDatabaseConnectionUri(source, credentials)
    copyToClipboard(connectionURI)
    toast('success', 'Credentials copied to clipboard')
  }

  return (
    <div className="mt-3 flex items-center gap-1 max-md:flex-wrap">
      {gitRepository && !blueprintId && <GitRepository gitRepository={gitRepository} />}
      {isGitContainer(service) && <DeployedCommit gitRepository={service.source.git_repository} />}
      {isArgoCdService && 'manifest_revision' in service && service.manifest_revision && (
        <CopyToClipboard text={service.manifest_revision}>
          <Button type="button" variant="outline" color="neutral" size="xs" className="pl-1">
            <Icon iconName="code-commit" className="w-4" />
            {service.manifest_revision.substring(0, 7)}
          </Button>
        </CopyToClipboard>
      )}
      {containerImage && (
        <>
          {containerImage.registry && (
            <ExternalLink
              href={containerImage.registry.url}
              target="_blank"
              rel="noopener noreferrer"
              variant="outline"
              color="neutral"
              size="xs"
              as="button"
            >
              <Icon width={16} height={16} name={containerRegistryKindToIcon(containerImage.registry.kind)} />
              <span className="truncate">
                <Truncate text={containerImage.registry.name.toLowerCase()} truncateLimit={18} />
              </span>
            </ExternalLink>
          )}
          <Badge variant="surface" className="max-w-full whitespace-nowrap">
            {containerImage.image_name}
          </Badge>
          <Badge variant="surface" className="max-w-full whitespace-nowrap">
            <Truncate text={containerImage.tag} truncateLimit={18} />
          </Badge>
        </>
      )}
      {helmRepository && (
        <>
          {helmRepository.repository && !blueprintId && (
            <ExternalLink
              href={helmRepository.repository.url}
              target="_blank"
              rel="noopener noreferrer"
              variant="outline"
              color="neutral"
              size="xs"
              as="button"
            >
              <Icon width={16} name={IconEnum.HELM_OFFICIAL} />
              <Truncate text={helmRepository.repository.name ?? ''} truncateLimit={18} />
            </ExternalLink>
          )}
          <Badge variant="surface" className="items-center gap-1 text-nowrap capitalize">
            {helmRepository.chart_name}
          </Badge>
          <Badge variant="surface" className="items-center gap-1 text-nowrap capitalize">
            {helmRepository.chart_version}
          </Badge>
        </>
      )}
      {databaseSource && (
        <>
          <Badge variant="surface" className="items-center gap-1">
            <Icon name={databaseSource.type} className="max-h-[12px] max-w-[12px]" height={12} width={12} />
            {databaseSource.version}
          </Badge>
          <Badge variant="surface">{databaseSource.mode.toLowerCase()}</Badge>
          <Badge variant="surface">{databaseSource.accessibility?.toLowerCase()}</Badge>
          {databaseSource.masterCredentials && (
            <Button
              color="neutral"
              variant="outline"
              size="xs"
              onClick={() => {
                if (!databaseSource.masterCredentials) {
                  return
                }
                handleCopyCredentials(databaseSource, databaseSource.masterCredentials)
              }}
            >
              <Icon iconName="key" iconStyle="regular" />
              Connection URI
            </Button>
          )}
        </>
      )}
      {blueprintDatabase && blueprintDatabaseCredentials && (
        <Button
          color="neutral"
          variant="outline"
          size="xs"
          onClick={() =>
            handleCopyCredentials({ type: blueprintDatabase.kind, mode: 'MANAGED' }, blueprintDatabaseCredentials)
          }
        >
          <Icon iconName="key" iconStyle="regular" />
          Connection URI
        </Button>
      )}
      {isAgenticWorkflowService && (
        <>
          <Badge variant="surface" className="items-center gap-1">
            {match(service.model.type)
              .with('CLAUDE', () => (
                <>
                  <img src="/assets/ai-tools/claude.svg" alt="" aria-hidden="true" className="h-3 w-3" />
                  Claude
                </>
              ))
              .with('BEDROCK', () => (
                <>
                  <Icon name={IconEnum.AWS_GRAY} className="h-3 w-3" />
                  Bedrock
                </>
              ))
              .otherwise((model) => model)}
          </Badge>
          <Badge variant="surface" color={service.enabled ? 'green' : 'neutral'}>
            {service.enabled ? 'Enabled' : 'Disabled'}
          </Badge>
        </>
      )}
      {'auto_deploy' in service &&
        service.auto_deploy &&
        match(service)
          .with({ serviceType: 'APPLICATION', source: P.when(isContainerImageSource) }, () => null)
          .with({ serviceType: 'APPLICATION' }, { serviceType: 'TERRAFORM' }, () => (
            <AutoDeployBadge serviceId={service.id} />
          ))
          .with({ serviceType: 'CONTAINER' }, (container) =>
            isGitContainer(container) ? <AutoDeployBadge serviceId={service.id} /> : null
          )
          .with({ serviceType: 'JOB' }, (job) =>
            isJobGitSource(job.source) ? <AutoDeployBadge serviceId={service.id} /> : null
          )
          .with({ serviceType: 'HELM' }, (helm) =>
            isHelmGitSource(helm.source) ? <AutoDeployBadge serviceId={service.id} /> : null
          )
          .otherwise(() => null)}
      {/* {argoCdSourceRepoUrl ? (
        <ExternalLink
          href={argoCdSourceRepoUrl}
          target="_blank"
          rel="noopener noreferrer"
          variant="outline"
          color="neutral"
          size="xs"
          as="button"
          className="gap-1"
        >
          <Icon iconName="code-branch" iconStyle="regular" height={14} width={14} />
          Source repository
        </ExternalLink>
      ) : null}
      {argoCdSourceTargetRevision ? (
        <Badge variant="surface" className="max-w-full whitespace-nowrap">
          <Truncate text={argoCdSourceTargetRevision} truncateLimit={18} />
        </Badge>
      ) : null} */}
      {!isArgoCdService && !isAgenticWorkflowService && (
        <ServiceLinksPopover
          organizationId={organizationId}
          projectId={projectId}
          environmentId={environmentId}
          serviceId={serviceId}
        >
          <Button size="xs" color="neutral" variant="outline">
            <Icon iconName="link" iconStyle="regular" />
            Links
            <Icon iconName="angle-down" iconStyle="regular" />
          </Button>
        </ServiceLinksPopover>
      )}
    </div>
  )
}

export function ServiceHeaderLayout({
  identity,
  description,
  metadata,
}: {
  identity: ReactNode
  description?: ReactNode
  metadata: ReactNode
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        {identity}
        {description && <p className="text-neutral-subtle">{description}</p>}
        {metadata}
      </div>
      <hr className="border-neutral" />
    </div>
  )
}

export function ServiceHeader({ environment, service }: ServiceHeaderProps) {
  return (
    <ServiceHeaderLayout
      identity={<ServiceHeaderIdentity environment={environment} service={service} />}
      description={'description' in service && service.description}
      metadata={<ServiceHeaderMetadata service={service} />}
    />
  )
}

export default ServiceHeader
