import {
  type BlueprintCreationResponse,
  type ContainerGitRepositorySourceRequest,
  type VariableResponse,
} from 'qovery-typescript-axios'
import { getBlueprint, mutations } from '@qovery/domains/services/data-access'
import { listVariables, mutations as variableMutations } from '@qovery/domains/variables/data-access'
import { type VariableData } from '@qovery/shared/interfaces'
import { type IconURI } from '../../service-icon/service-icon'

// Only retain metadata. Secret values can be redacted in list responses.
function versionOf({ id, key, updated_at, is_secret }: VariableResponse) {
  return { id, key, updated_at, is_secret }
}

// `unrefreshed` marks an edit whose persisted timestamp could not be read back.
type Version = ReturnType<typeof versionOf> & { unrefreshed?: boolean }
type Versions = Version[]

export interface FrontendRetry {
  // The deletion was submitted, but its outcome may still be unknown.
  removalRequested?: boolean
  hostingRemoved?: boolean
  canChangePrefix?: boolean
  versions: Versions
  created: BlueprintCreationResponse
  buildId: string
  name: string
  bucketName: string
  siteFolder: string
}

interface StaticFrontendDeployRequest {
  retry?: FrontendRetry
  onCleanup?: (executionId?: string) => void
  onRemovalRequested?: () => void
  onHostingRemoved?: () => void
  onVersionsChange?: (versions: Versions) => void
  projectId: string
  environmentId: string
  clusterId: string
  name: string
  bucketName?: string
  iconUri?: IconURI
  git: ContainerGitRepositorySourceRequest
  siteFolder: string
  variables: VariableData[]
}

async function addBuildVariable(buildId: string, variable: VariableData) {
  return variableMutations.createVariable({
    variableRequest: {
      variable_parent_id: buildId,
      variable_scope: 'BUILD',
      key: variable.variable ?? '',
      value: variable.value ?? '',
      is_secret: variable.isSecret,
      description: variable.description,
    },
  })
}

function createHosting(
  { environmentId, name, siteFolder, iconUri }: StaticFrontendDeployRequest,
  bucketName: string,
  buildId: string
) {
  return mutations.createBlueprintDeployment({
    environmentId,
    deploy: true,
    payload: {
      kind: 'StackBlueprint',
      name,
      tag: 'AWS/static-frontend/default/1.0.0',
      icon: iconUri ?? 'app://qovery-console/application',
      variables: [
        { name: 'bucket_name', value: bucketName },
        { name: 'site_folder', value: siteFolder },
      ],
      stage_sources: [{ stage: 'site', build: { build_id: buildId, tag: 'latest' } }],
    },
  })
}

export class FrontendSettingsError extends Error {
  constructor(
    readonly section: 'hosting' | 'variables',
    message: string
  ) {
    super(message)
  }
}

export class HostingCleanupError extends FrontendSettingsError {
  constructor(message: string) {
    super('hosting', message)
  }
}

function httpStatus(error: unknown) {
  return (error as { response?: { status?: number } } | null)?.response?.status
}

// A failed read says nothing about the deletion, which continues on the server.
function isTransientError(error: unknown) {
  const status = httpStatus(error)
  return !status || status === 408 || status === 429 || status >= 500
}

async function waitForHostingRemoval(blueprintId: string, onCleanup: StaticFrontendDeployRequest['onCleanup']) {
  let cleanupId: string | undefined
  onCleanup?.()
  // Deletion is asynchronous. Never submit the replacement while the old stack exists.
  for (let attempt = 0; attempt < 120; attempt++) {
    let latest: Awaited<ReturnType<typeof getBlueprint>>['latest_deployment'] | undefined
    try {
      latest = (await getBlueprint(blueprintId)).latest_deployment
    } catch (error) {
      if (httpStatus(error) === 404) return
      if (!isTransientError(error)) throw error
    }
    if (latest?.phase === 'DELETING') {
      if (latest.execution_id && latest.execution_id !== cleanupId) {
        cleanupId = latest.execution_id
        onCleanup?.(cleanupId)
      }
      if (['FAILED', 'CANCELED', 'INTERNAL_ERROR'].includes(latest.status)) {
        const resource =
          latest.failed_member === 'cdn' ? 'the CDN' : latest.failed_member === 'storage' ? 'storage' : 'hosting'
        throw new HostingCleanupError('Couldn’t remove ' + resource + '. No replacement was created.')
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 5000))
  }
  throw new HostingCleanupError('Hosting cleanup timed out. Check the deployment before retrying.')
}

async function removeFailedHosting(
  created: BlueprintCreationResponse,
  { onCleanup, onRemovalRequested }: Pick<StaticFrontendDeployRequest, 'onCleanup' | 'onRemovalRequested'>
) {
  const current = (await getBlueprint(created.id)).latest_deployment
  if (
    current?.id !== created.deployment_id ||
    current?.status !== 'FAILED' ||
    current.failed_member !== 'storage' ||
    current.phase === 'DELETING'
  ) {
    throw new FrontendSettingsError('hosting', 'Hosting changed. Check the environment before retrying.')
  }
  // Record the request first: the server can accept it even if the response is lost.
  onRemovalRequested?.()
  await mutations.deleteBlueprint({ blueprintId: created.id })
  await waitForHostingRemoval(created.id, onCleanup)
}

async function updateBuild(
  target: FrontendRetry,
  { git, variables, onVersionsChange }: Pick<StaticFrontendDeployRequest, 'git' | 'variables' | 'onVersionsChange'>
) {
  const { buildId, name } = target
  // Re-read on each attempt so a partially saved edit can be retried.
  const current = await listVariables(buildId, 'BUILD')
  if (!current) throw new FrontendSettingsError('variables', 'Could not load build variables.')
  const owned = current.filter((v) => v.scope === 'BUILD' && !v.is_created_by_qovery)
  const versions = new Map<string, Version>(target.versions.map((v) => [v.key, v]))
  const changed = owned.some((v) => {
    const saved = versions.get(v.key)
    return (
      (v.service_id && v.service_id !== buildId) ||
      !saved ||
      saved.id !== v.id ||
      saved.is_secret !== v.is_secret ||
      (!saved.unrefreshed && (!saved.updated_at || saved.updated_at !== v.updated_at))
    )
  })
  if (changed || owned.length !== versions.size) {
    throw new FrontendSettingsError(
      'variables',
      'Build variables changed outside this form. Check the Build before retrying.'
    )
  }
  const edited = new Set<string>()
  try {
    for (const saved of owned) {
      const next = variables.find((v) => v.variable === saved.key)
      if (!next || Boolean(next.isSecret) !== saved.is_secret) {
        await variableMutations.deleteVariable({ variableId: saved.id })
        versions.delete(saved.key)
      }
    }
    await mutations.editProjectBuild(buildId, { kind: 'BUILD', name, git_repository: git })
    for (const variable of variables) {
      const saved = versions.get(variable.variable ?? '')
      if (saved) {
        const updated = await variableMutations.editVariable({
          variableId: saved.id,
          variableEditRequest: { key: saved.key, value: variable.value ?? '', description: variable.description },
        })
        versions.set(saved.key, { ...versionOf(updated), unrefreshed: true })
        edited.add(saved.id)
      } else {
        const added = await addBuildVariable(buildId, variable)
        versions.set(added.key, versionOf(added))
      }
    }
  } finally {
    // q-core timestamps edits and database writes separately. Refresh only confirmed
    // edits, even if a later write failed, without adopting unrelated changes.
    if (edited.size) {
      // A failed refresh must not discard confirmed writes or mask the original failure.
      const refreshed = await listVariables(buildId, 'BUILD').catch(() => undefined)
      for (const v of refreshed ?? []) {
        if (edited.has(v.id) && versions.get(v.key)?.id === v.id) versions.set(v.key, versionOf(v))
      }
    }
    onVersionsChange?.([...versions.values()])
  }
  return [...versions.values()]
}

// Picks up a deletion submitted by a previous attempt. Returns false if the server never started it.
async function resumeHostingRemoval(blueprintId: string, onCleanup: StaticFrontendDeployRequest['onCleanup']) {
  try {
    const stack = await getBlueprint(blueprintId)
    if (stack.latest_deployment?.phase !== 'DELETING') return false
  } catch (error) {
    if (httpStatus(error) === 404) return true
    throw error
  }
  await waitForHostingRemoval(blueprintId, onCleanup)
  return true
}

async function retryFrontend(target: FrontendRetry, bucketName: string, request: StaticFrontendDeployRequest) {
  const { onHostingRemoved, onCleanup, onRemovalRequested } = request
  const { buildId, created, name } = target
  const replacing = target.removalRequested || bucketName !== target.bucketName
  let hostingRemoved = target.hostingRemoved
  if (!hostingRemoved && target.removalRequested) {
    hostingRemoved = await resumeHostingRemoval(created.id, onCleanup)
    if (hostingRemoved) onHostingRemoved?.()
  }
  if (!hostingRemoved) {
    const stack = await getBlueprint(created.id)
    const latest = stack.latest_deployment
    if (
      !latest ||
      latest.id !== created.deployment_id ||
      latest.phase === 'DELETING' ||
      !['FAILED', 'CANCELED', 'INTERNAL_ERROR'].includes(latest.status)
    ) {
      throw new Error('This deployment has changed. Check the environment before retrying.')
    }
    if (
      replacing &&
      (!target.canChangePrefix ||
        latest.status !== 'FAILED' ||
        latest.failed_member !== 'storage' ||
        stack.environment_id !== created.environment_id ||
        stack.name !== name ||
        stack.tag !== 'AWS/static-frontend/default/1.0.0')
    ) {
      throw new FrontendSettingsError('hosting', 'Only a failed S3 bucket creation can be replaced.')
    }
  }
  const versions = await updateBuild(target, request)
  if (replacing || hostingRemoved) {
    if (!hostingRemoved) {
      await removeFailedHosting(created, { onCleanup, onRemovalRequested })
      onHostingRemoved?.()
    }
    const replacement = await createHosting(request, bucketName, buildId)
    return { ...replacement, buildId, versions }
  }
  const deployment = await mutations.deployBlueprint({ blueprintId: created.id })
  return { ...created, ...deployment, buildId, versions }
}

export async function deployStaticFrontend(request: StaticFrontendDeployRequest) {
  const { retry, projectId, environmentId, clusterId, name, bucketName = name, git, siteFolder, variables } = request
  if (
    variables.some((v) => !v.variable || v.file) ||
    new Set(variables.map((v) => v.variable)).size !== variables.length
  ) {
    throw new FrontendSettingsError('variables', 'Use unique build variable names and plain values or secrets only.')
  }
  if (retry) {
    if (retry.created.environment_id !== environmentId || retry.name !== name || retry.siteFolder !== siteFolder) {
      throw new FrontendSettingsError('hosting', 'Hosting settings cannot change on retry.')
    }
    return retryFrontend(retry, bucketName, request)
  }
  const build = await mutations.createProjectBuild(projectId, {
    kind: 'BUILD',
    name,
    cluster_id: clusterId,
    git_repository: git,
  })
  const versions: Versions = []
  let submittingStack = false
  try {
    for (const variable of variables) {
      versions.push(versionOf(await addBuildVariable(build.id, variable)))
    }
    submittingStack = true
    const created = await createHosting(request, bucketName, build.id)
    return { ...created, buildId: build.id, versions }
  } catch (error) {
    // A lost response can mean the stack already owns this Build.
    const status = httpStatus(error)
    if (submittingStack && ![400, 401, 403, 404, 409, 422].includes(status ?? 0)) {
      throw Object.assign(
        new Error(`Could not confirm deployment. Check the environment and Build ${build.id} before retrying.`),
        {
          cause: error,
        }
      )
    }
    try {
      await mutations.deleteProjectBuild(build.id)
    } catch {
      throw new Error(`Deployment failed. Build ${build.id} could not be removed. Check the project before retrying.`)
    }
    throw error
  }
}
