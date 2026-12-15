import { type Commit, type DeployAllRequest } from 'qovery-typescript-axios'
import { match } from 'ts-pattern'
import {
  type AnyService,
  isApplication,
  isApplicationWithImageSource,
  isBlueprintService,
  isContainer,
  isHelm,
  isJob,
} from '@qovery/domains/services/data-access'
import {
  isContainerGitSource,
  isHelmGitSource,
  isHelmRepositorySource,
  isJobContainerSource,
  isJobGitSource,
} from '@qovery/shared/enums'
import { compareVersionsDesc, getVersionSuffix } from '@qovery/shared/util-js'

interface VersionedServiceBase {
  id: string
  name: string
  iconUri: string
  currentVersion?: string
  jobType?: 'CRON' | 'LIFECYCLE' | 'KEDA'
}

export type GitVersionedService = VersionedServiceBase & {
  sourceType: 'git'
  serviceType: 'APPLICATION' | 'JOB' | 'HELM' | 'TERRAFORM'
}

export type ContainerVersionedService = VersionedServiceBase & {
  sourceType: 'container'
  serviceType: 'APPLICATION' | 'CONTAINER' | 'JOB'
  containerRegistryId: string
  imageName: string
}

export type HelmRepositoryVersionedService = VersionedServiceBase & {
  sourceType: 'helm-repository'
  serviceType: 'HELM'
  helmRepositoryId: string
  chartName: string
}

export type VersionedService = GitVersionedService | ContainerVersionedService | HelmRepositoryVersionedService

export interface VersionOption {
  value: string
  message?: string
  tag?: string
  isDisabled?: boolean
  disabledReason?: string
}

export type DeployByVersionService = VersionedService & {
  versions: VersionOption[]
  isSkipped: boolean
  hasVersionError?: boolean
}

export interface ServiceVersionSelection {
  selected: boolean
  version: string
}

export type ServiceVersionSelections = Record<string, ServiceVersionSelection>

function baseService(service: AnyService): VersionedServiceBase {
  return {
    id: service.id,
    name: service.name,
    iconUri: service.icon_uri,
    jobType: isJob(service) ? service.job_type : undefined,
  }
}

export function toVersionedService(service: AnyService): VersionedService | undefined {
  // Blueprint-backed services are deployed through their blueprint flow.
  if (isBlueprintService(service)) return undefined

  if (isApplicationWithImageSource(service)) {
    const { image } = service.source
    if (!image.registry.id) return undefined

    return {
      ...baseService(service),
      sourceType: 'container',
      serviceType: 'APPLICATION',
      currentVersion: image.tag,
      containerRegistryId: image.registry.id,
      imageName: image.image_name,
    }
  }

  if (isApplication(service)) {
    if (!service.git_repository) return undefined

    return {
      ...baseService(service),
      sourceType: 'git',
      serviceType: 'APPLICATION',
      currentVersion: service.git_repository.deployed_commit_id,
    }
  }

  if (isContainer(service)) {
    // Deploy-all cannot target a commit, and the image tag of a Git container comes from its own build
    if (isContainerGitSource(service.source)) return undefined

    const containerRegistryId = service.registry.id
    if (!containerRegistryId) return undefined

    return {
      ...baseService(service),
      sourceType: 'container',
      serviceType: 'CONTAINER',
      currentVersion: service.tag,
      containerRegistryId,
      imageName: service.image_name,
    }
  }

  if (isJob(service)) {
    if (isJobGitSource(service.source) && service.source.docker?.git_repository) {
      return {
        ...baseService(service),
        sourceType: 'git',
        serviceType: 'JOB',
        currentVersion: service.source.docker.git_repository.deployed_commit_id,
      }
    }

    if (isJobContainerSource(service.source)) {
      const containerRegistryId = service.source.image.registry.id
      if (!containerRegistryId) return undefined

      return {
        ...baseService(service),
        sourceType: 'container',
        serviceType: 'JOB',
        currentVersion: service.source.image.tag,
        containerRegistryId,
        imageName: service.source.image.image_name,
      }
    }

    return undefined
  }

  if (isHelm(service)) {
    if (isHelmGitSource(service.source) && service.source.git?.git_repository) {
      return {
        ...baseService(service),
        sourceType: 'git',
        serviceType: 'HELM',
        currentVersion: service.source.git.git_repository.deployed_commit_id,
      }
    }

    if (isHelmRepositorySource(service.source) && service.source.repository) {
      return {
        ...baseService(service),
        sourceType: 'helm-repository',
        serviceType: 'HELM',
        currentVersion: service.source.repository.chart_version,
        helmRepositoryId: service.source.repository.repository.id,
        chartName: service.source.repository.chart_name,
      }
    }

    return undefined
  }

  if (service.serviceType === 'TERRAFORM') {
    const gitRepository = service.terraform_files_source?.git?.git_repository
    if (!gitRepository) return undefined

    return {
      ...baseService(service),
      sourceType: 'git',
      serviceType: 'TERRAFORM',
      currentVersion: gitRepository.deployed_commit_id,
    }
  }

  return undefined
}

export function commitsToVersionOptions(commits: Commit[]): VersionOption[] {
  return commits.map(({ git_commit_id, message, tag }) => ({
    value: git_commit_id,
    message,
    tag,
  }))
}

export function sortVersions(versions: string[]): string[] {
  return [...versions].sort(compareVersionsDesc)
}

export function versionsToOptions(versions: string[]): VersionOption[] {
  return sortVersions(versions).map((value) => ({ value }))
}

export function containerVersionsToOptions(versions: string[]): VersionOption[] {
  return versionsToOptions(versions).map((option) =>
    option.value === 'latest'
      ? {
          ...option,
          isDisabled: true,
          disabledReason: 'Image tag cannot be latest to ensure consistent deployment',
        }
      : option
  )
}

export function getFirstDeployableVersion(service: DeployByVersionService): VersionOption | undefined {
  return service.versions.find(({ isDisabled }) => !isDisabled)
}

function getLatestContainerVersion({ currentVersion, versions }: DeployByVersionService): string | undefined {
  if (!currentVersion) return undefined
  const suffix = getVersionSuffix(currentVersion)
  if (suffix === undefined) return undefined

  const newest = versions.reduce<string | undefined>(
    (best, { value, isDisabled }) =>
      !isDisabled && getVersionSuffix(value) === suffix && (!best || compareVersionsDesc(value, best) < 0)
        ? value
        : best,
    undefined
  )
  if (!newest) return undefined

  return newest === currentVersion || compareVersionsDesc(newest, currentVersion) < 0 ? newest : undefined
}

export function getLatestVersion(service: DeployByVersionService): string | undefined {
  if (service.sourceType === 'container') return getLatestContainerVersion(service)
  return getFirstDeployableVersion(service)?.value
}

export function isServiceOutdated(service: DeployByVersionService): boolean {
  const latestVersion = getLatestVersion(service)
  return Boolean(latestVersion) && latestVersion !== service.currentVersion
}

export function createInitialSelections(services: DeployByVersionService[]): ServiceVersionSelections {
  return Object.fromEntries(
    services.map((service) => {
      const latestVersion = getLatestVersion(service)
      const fallbackVersion = service.sourceType === 'container' ? service.currentVersion : undefined
      return [
        service.id,
        {
          selected: !service.isSkipped && isServiceOutdated(service),
          version: latestVersion ?? fallbackVersion ?? '',
        },
      ]
    })
  )
}

function isDeployableVersion(service: DeployByVersionService, version: string): boolean {
  const option = service.versions.find(({ value }) => value === version)
  if (option) return !option.isDisabled
  return service.sourceType === 'container' && version !== '' && version !== 'latest'
}

export function buildDeployByVersionPayload(
  services: DeployByVersionService[],
  selections: ServiceVersionSelections
): DeployAllRequest {
  return services.reduce<DeployAllRequest>((payload, service) => {
    const selection = selections[service.id]
    if (!selection?.selected || service.isSkipped || !isDeployableVersion(service, selection.version)) return payload

    return match(service)
      .with({ serviceType: 'APPLICATION', sourceType: 'git' }, ({ id }) => ({
        ...payload,
        applications: [...(payload.applications ?? []), { application_id: id, git_commit_id: selection.version }],
      }))
      .with({ serviceType: 'APPLICATION', sourceType: 'container' }, ({ id }) => ({
        ...payload,
        applications: [...(payload.applications ?? []), { application_id: id, image_tag: selection.version }],
      }))
      .with({ serviceType: 'CONTAINER', sourceType: 'container' }, ({ id }) => ({
        ...payload,
        containers: [...(payload.containers ?? []), { id, image_tag: selection.version }],
      }))
      .with({ serviceType: 'JOB', sourceType: 'git' }, ({ id }) => ({
        ...payload,
        jobs: [...(payload.jobs ?? []), { id, git_commit_id: selection.version }],
      }))
      .with({ serviceType: 'JOB', sourceType: 'container' }, ({ id }) => ({
        ...payload,
        jobs: [...(payload.jobs ?? []), { id, image_tag: selection.version }],
      }))
      .with({ serviceType: 'HELM', sourceType: 'git' }, ({ id }) => ({
        ...payload,
        helms: [...(payload.helms ?? []), { id, git_commit_id: selection.version }],
      }))
      .with({ serviceType: 'HELM', sourceType: 'helm-repository' }, ({ id }) => ({
        ...payload,
        helms: [...(payload.helms ?? []), { id, chart_version: selection.version }],
      }))
      .with({ serviceType: 'TERRAFORM', sourceType: 'git' }, ({ id }) => ({
        ...payload,
        terraforms: [...(payload.terraforms ?? []), { id, git_commit_id: selection.version }],
      }))
      .exhaustive()
  }, {})
}

export function countDeployByVersionServices(payload: DeployAllRequest): number {
  return (
    (payload.applications?.length ?? 0) +
    (payload.containers?.length ?? 0) +
    (payload.jobs?.length ?? 0) +
    (payload.helms?.length ?? 0) +
    (payload.terraforms?.length ?? 0)
  )
}
