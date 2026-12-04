import { useParams } from '@tanstack/react-router'
import {
  type ApplicationGitRepository,
  type ContainerResponse,
  type HelmSourceRepositoryResponse,
} from 'qovery-typescript-axios'
import { P, match } from 'ts-pattern'
import {
  type AnyService,
  type Application,
  type BlueprintService,
  type Container,
  type Database,
  type Helm,
  type Job,
  type Terraform,
  getBlueprintGitRepository,
  isApplicationWithImageSource,
  isBlueprintService,
  isContainer,
} from '@qovery/domains/services/data-access'
import {
  IconEnum,
  isContainerGitSource,
  isContainerImageSource,
  isHelmGitSource,
  isHelmRepositorySource,
  isJobContainerSource,
  isJobGitSource,
} from '@qovery/shared/enums'
import { Badge, ExternalLink, Icon, Skeleton, Tooltip, Truncate } from '@qovery/shared/ui'
import { buildGitProviderUrl } from '@qovery/shared/util-git'
import { containerRegistryKindToIcon } from '@qovery/shared/util-js'
import { useBlueprintUpdateState } from '../../hooks/use-blueprint-update-state/use-blueprint-update-state'
import LastCommit from '../../last-commit/last-commit'
import LastVersion from '../../last-version/last-version'
import { ServiceAvatar } from '../../service-avatar/service-avatar'
import { BlueprintRcBadge } from '../../service-blueprint-update-flow/blueprint-rc-badge'
import { BlueprintUpdateBadge } from '../../service-blueprint-update-flow/blueprint-update-badge'
import { getBlueprintServiceVersion } from '../../service-blueprint-update-flow/blueprint-update-utils'

type ServiceVersionCellProps = {
  service: AnyService
}

function BlueprintVersionInfo({
  service,
  gitRepository,
}: {
  service: BlueprintService
  gitRepository: ApplicationGitRepository
}) {
  const { organizationId = '', projectId = '' } = useParams({ strict: false }) ?? {}
  // The engine pins the generated service to the blueprint tag as its git branch.
  const { blueprintUpdate, isLoading, isRc, tag } = useBlueprintUpdateState({
    blueprintId: service.blueprint_id,
    localTag: gitRepository.branch,
  })
  const version = tag ? getBlueprintServiceVersion(tag) : undefined

  return (
    <div className="flex w-full min-w-0 items-center justify-between gap-6">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex min-w-0 items-center gap-2 text-neutral">
          <Icon className="h-3 w-3 shrink-0 text-inherit" name={gitRepository.provider} />
          <ExternalLink
            href={gitRepository.url}
            underline
            color="neutral"
            size="ssm"
            withIcon={false}
            className="min-w-0 max-w-full font-normal"
            onClick={(event) => event.stopPropagation()}
          >
            <span className="min-w-0 truncate" title={gitRepository.name}>
              {gitRepository.name}
            </span>
          </ExternalLink>
        </div>
        {!isRc && version && version !== 'default' && (
          <div className="flex min-w-0 items-center gap-2 text-neutral">
            <ServiceAvatar
              service={service}
              size="custom"
              radius="none"
              serviceAvatarRadius="sm"
              className="h-3.5 w-3.5 shrink-0"
            />
            <span className="min-w-0 truncate text-ssm" title={`v${version}`}>
              v{version}
            </span>
          </div>
        )}
      </div>
      {isLoading ? (
        <Skeleton width={119} height={24} />
      ) : isRc ? (
        <BlueprintRcBadge />
      ) : blueprintUpdate ? (
        <div onClick={(event) => event.stopPropagation()}>
          <BlueprintUpdateBadge
            blueprintUpdate={blueprintUpdate}
            service={service}
            organizationId={organizationId}
            projectId={projectId}
          />
        </div>
      ) : null}
    </div>
  )
}

// Any blueprint whose manifest declares a helm engine produces a Helm service, whatever provider
// directory it sits in — q-core picks the service type off the engine spec, not the tag. Those
// services have no git source, so they render through `helmInfo` and never reach
// `BlueprintVersionInfo`, and nothing on them carries the blueprint tag either: the update check is
// the only source.
//
// Until it answers — and if it never does — the chart version stays visible but without its "deploy
// another version" action: the service may well be on a prerelease pin whose tag is gone once its
// pull request closes, and there is no way from here to tell that apart. In flight the console
// knows exactly as little as it does on failure, and this endpoint reads catalog.json plus two
// manifests from GitHub, so that is not a brief window.
//
// The chart version itself comes off the service, so it renders straight away: waiting on the
// request would put a skeleton in front of data the console already holds, on every such row.
function BlueprintChartVersionSlot({
  service,
  version,
  organizationId,
  projectId,
}: {
  service: BlueprintService & Helm
  version: string
  organizationId: string
  projectId: string
}) {
  const { isError, isLoading, isRc } = useBlueprintUpdateState({ blueprintId: service.blueprint_id })

  if (isRc) return <BlueprintRcBadge />

  if (isLoading || isError) {
    return (
      <Badge variant="surface" className="gap-1 whitespace-nowrap">
        <Icon iconName="tag" className="w-3" />
        <Truncate text={version} truncateLimit={8} />
      </Badge>
    )
  }

  return <LastVersion organizationId={organizationId} projectId={projectId} service={service} version={version} />
}

export function ServiceVersionCell({ service }: ServiceVersionCellProps) {
  const { organizationId = '', projectId = '' } = useParams({ strict: false }) ?? {}

  const gitInfo = (
    service: Application | Job | Helm | Terraform | Container,
    gitRepository?: ApplicationGitRepository
  ) => {
    if (!gitRepository) return null

    if (isBlueprintService(service)) {
      return <BlueprintVersionInfo service={service} gitRepository={gitRepository} />
    }

    return (
      <div className="flex w-full min-w-0 items-center justify-between gap-3" onClick={(e) => e.stopPropagation()}>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-col gap-0.5">
            <div className="flex min-w-0 items-center gap-2 text-neutral">
              <Icon className="h-3 w-3 shrink-0 text-inherit" name={gitRepository.provider} />
              <ExternalLink
                href={gitRepository.url}
                underline
                color="neutral"
                size="ssm"
                withIcon={false}
                className="min-w-0 flex-1 font-normal"
              >
                <span className="min-w-0 truncate" title={gitRepository.name}>
                  {gitRepository.name}
                </span>
              </ExternalLink>
            </div>
            {gitRepository.branch && gitRepository.url && (
              <div className="flex min-w-0 items-center gap-2 text-neutral-subtle">
                <Icon className="h-3 w-3 shrink-0 text-inherit" iconName="code-branch" iconStyle="regular" />
                <ExternalLink
                  href={buildGitProviderUrl(gitRepository.url, gitRepository.branch)}
                  underline
                  color="neutral"
                  size="ssm"
                  withIcon={false}
                  className="min-w-0 flex-1 overflow-hidden font-normal"
                >
                  <span className="min-w-0 truncate" title={gitRepository.branch}>
                    {gitRepository.branch}
                  </span>
                </ExternalLink>
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {'auto_deploy' in service && service.auto_deploy && (
            <Tooltip content="Auto-deploy">
              <span>
                <Icon className="text-xs text-neutral-subtle" iconName="arrows-rotate" />
              </span>
            </Tooltip>
          )}
          {/* After an image-to-Git switch, a container has no deployed commit until its first Git build */}
          {(!isContainer(service) || gitRepository.deployed_commit_id) && (
            <LastCommit
              organizationId={organizationId}
              projectId={projectId}
              gitRepository={gitRepository}
              service={service}
            />
          )}
        </div>
      </div>
    )
  }
  const containerInfo = (containerImage?: Pick<ContainerResponse, 'image_name' | 'tag' | 'registry'>) =>
    containerImage && (
      <div className="flex w-full min-w-0 items-center gap-1 text-ssm" onClick={(e) => e.stopPropagation()}>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-2 text-neutral">
            <Icon className="shrink-0" width={16} name={containerRegistryKindToIcon(containerImage.registry.kind)} />
            <Tooltip
              classNameTrigger="min-w-0 flex-1 overflow-hidden"
              content={
                <span className="text-center">
                  {containerImage.registry.name}
                  <br />
                  {containerImage.registry.url}
                </span>
              }
            >
              <span className="truncate text-neutral" title={containerImage.registry.name}>
                {containerImage.registry.name.toLowerCase()}
              </span>
            </Tooltip>
          </span>
          <span className="flex min-w-0 items-center gap-2 text-neutral">
            <Icon className="shrink-0" width={16} name={IconEnum.CONTAINER} />
            <span className="min-w-0 flex-1 truncate" title={containerImage.image_name}>
              {containerImage.image_name}
            </span>
          </span>
        </div>
        {(service.serviceType === 'CONTAINER' ||
          isApplicationWithImageSource(service) ||
          (service.serviceType === 'JOB' && isJobContainerSource(service.source))) && (
          <div className="shrink-0">
            <LastVersion
              organizationId={organizationId}
              projectId={projectId}
              service={service}
              version={containerImage.tag}
            />
          </div>
        )}
      </div>
    )

  const datasourceInfo = (datasource?: Pick<Database, 'accessibility' | 'mode' | 'type' | 'version'>) =>
    datasource && (
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-ssm">
        <div className="flex min-w-0 items-center gap-2 text-neutral">
          <Icon name={datasource.type} className="max-h-[12px] max-w-[12px]" height={12} width={12} />
          <span className="min-w-0 flex-1 truncate">
            {datasource.type.toLowerCase().replace('sql', 'SQL').replace('db', 'DB')}
          </span>
        </div>
        <div className="flex min-w-0 items-center gap-2 text-neutral">
          <Icon name={datasource.type} className="max-h-[12px] max-w-[12px]" height={12} width={12} />
          <span className="min-w-0 flex-1 truncate">v{datasource.version}</span>
        </div>
      </div>
    )

  const helmInfo = (helmRepository?: HelmSourceRepositoryResponse) => {
    if (!helmRepository) return null
    const blueprintRepository = isBlueprintService(service) ? getBlueprintGitRepository(service) : undefined

    return (
      <div className="flex w-full min-w-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-ssm">
          {blueprintRepository ? (
            <span className="flex min-w-0 items-center gap-2 text-neutral">
              <Icon className="h-3 w-3 shrink-0 text-inherit" name={blueprintRepository.provider} />
              <ExternalLink
                href={blueprintRepository.url}
                underline
                color="neutral"
                size="ssm"
                withIcon={false}
                className="min-w-0 max-w-full font-normal"
              >
                <span className="min-w-0 truncate" title={blueprintRepository.name}>
                  {blueprintRepository.name}
                </span>
              </ExternalLink>
            </span>
          ) : (
            <span className="flex min-w-0 items-center gap-2 text-neutral">
              <Icon className="shrink-0" width={12} name={IconEnum.HELM_OFFICIAL} />
              <Tooltip
                classNameTrigger="min-w-0 flex-1 overflow-hidden"
                content={
                  <span className="text-center">
                    {helmRepository.repository?.name}
                    <br />
                    {helmRepository.repository?.url}
                  </span>
                }
              >
                <span className="truncate text-neutral" title={helmRepository.repository?.name}>
                  {helmRepository.repository?.name?.toLowerCase()}
                </span>
              </Tooltip>
            </span>
          )}
          <span className="flex min-w-0 items-center gap-2 text-neutral">
            <Icon className="shrink-0" width={12} name={IconEnum.HELM_OFFICIAL} />
            <span className="min-w-0 flex-1 truncate" title={helmRepository.chart_name}>
              {helmRepository.chart_name}
            </span>
          </span>
        </div>
        {service.serviceType === 'HELM' && (
          <div className="shrink-0">
            {isBlueprintService(service) ? (
              <BlueprintChartVersionSlot
                service={service}
                version={helmRepository.chart_version}
                organizationId={organizationId}
                projectId={projectId}
              />
            ) : (
              <LastVersion
                organizationId={organizationId}
                projectId={projectId}
                service={service}
                version={helmRepository.chart_version}
              />
            )}
          </div>
        )}
      </div>
    )
  }

  const cell = match({ service })
    .with({ service: P.intersection({ serviceType: 'JOB' }, { source: P.when(isJobGitSource) }) }, ({ service }) => {
      const {
        source: { docker },
      } = service
      return gitInfo(service, docker?.git_repository)
    })
    .with(
      { service: P.intersection({ serviceType: 'JOB' }, { source: P.when(isJobContainerSource) }) },
      ({
        service: {
          source: { image },
        },
      }) => containerInfo(image)
    )
    .with(
      { service: P.intersection({ serviceType: 'APPLICATION' }, { source: P.when(isContainerImageSource) }) },
      ({ service }) => containerInfo(service.source.image)
    )
    .with({ service: { serviceType: 'APPLICATION' } }, ({ service }) => gitInfo(service, service.git_repository))
    .with(
      { service: P.intersection({ serviceType: 'CONTAINER' }, { source: P.when(isContainerGitSource) }) },
      ({ service }) => gitInfo(service, service.source.git_repository)
    )
    .with({ service: { serviceType: 'CONTAINER' } }, ({ service: { image_name, tag, registry } }) =>
      containerInfo({ image_name, tag, registry })
    )
    .with({ service: { serviceType: 'DATABASE' } }, ({ service: { accessibility, mode, type, version } }) =>
      datasourceInfo({ accessibility, mode, type, version })
    )
    .with({ service: P.intersection({ serviceType: 'HELM' }, { source: P.when(isHelmGitSource) }) }, ({ service }) => {
      const {
        source: { git },
      } = service
      return gitInfo(service, git?.git_repository)
    })
    .with(
      { service: P.intersection({ serviceType: 'HELM' }, { source: P.when(isHelmRepositorySource) }) },
      ({
        service: {
          source: { repository },
        },
      }) => helmInfo(repository)
    )
    .with({ service: { serviceType: 'TERRAFORM' } }, ({ service }) => {
      return gitInfo(service, service?.terraform_files_source?.git?.git_repository)
    })
    .with({ service: { serviceType: P.union('ARGOCD_APP', 'AGENTIC_WORKFLOW') } }, () => null)
    .exhaustive()
  return cell
}
