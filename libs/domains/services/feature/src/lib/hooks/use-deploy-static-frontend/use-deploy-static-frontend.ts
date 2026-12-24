import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  type BlueprintCreationResponse,
  type ContainerGitRepositorySourceRequest,
  type VariableResponse,
} from 'qovery-typescript-axios'
import { mutations } from '@qovery/domains/services/data-access'
import { mutations as variableMutations } from '@qovery/domains/variables/data-access'
import { type VariableData } from '@qovery/shared/interfaces'
import { queries } from '@qovery/state/util-queries'

// Only retain metadata. Secret values can be redacted in list responses.
function versionOf({ id, key, updated_at, is_secret }: VariableResponse) {
  return { id, key, updated_at, is_secret }
}

type Versions = ReturnType<typeof versionOf>[]

export interface FrontendRetry {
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
  onHostingRemoved?: () => void
  onVersionsChange?: (versions: Versions) => void
  projectId: string
  environmentId: string
  clusterId: string
  name: string
  bucketName?: string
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

function createHosting(environmentId: string, name: string, bucketName: string, siteFolder: string, buildId: string) {
  return mutations.createBlueprintDeployment({
    environmentId,
    deploy: true,
    payload: {
      kind: 'StackBlueprint',
      name,
      tag: 'AWS/static-frontend/default/1.0.0',
      icon: 'app://qovery-console/cloudfront',
      variables: [
        { name: 'bucket_name', value: bucketName },
        { name: 'site_folder', value: siteFolder },
      ],
      stage_sources: [{ stage: 'site', build: { build_id: buildId, tag: 'latest' } }],
    },
  })
}

// The stack owns bucket_name. A member update cannot change this input.
export class HostingCleanupError extends Error {}

async function removeFailedHosting(
  created: BlueprintCreationResponse,
  onCleanup: StaticFrontendDeployRequest['onCleanup']
) {
  const query = queries.services.blueprint({ blueprintId: created.id })
  const read = () => query.queryFn({ meta: undefined, queryKey: query.queryKey })
  const current = (await read()).latest_deployment
  if (
    current?.id !== created.deployment_id ||
    current?.status !== 'FAILED' ||
    current.failed_member !== 'storage' ||
    current.phase === 'DELETING'
  ) {
    throw new Error('Hosting changed. Check the environment before retrying.')
  }
  await mutations.deleteFailedFrontend(created.id)
  let cleanupId: string | undefined
  onCleanup?.()
  // Deletion is asynchronous. Never submit the replacement while the old stack exists.
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      const latest = (await read()).latest_deployment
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
    } catch (error) {
      if ((error as { response?: { status?: number } })?.response?.status !== 404) throw error
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 5000))
  }
  throw new HostingCleanupError('Hosting cleanup timed out. Check the deployment before retrying.')
}

async function retryFrontend(
  target: FrontendRetry,
  bucketName: string,
  { git, variables, onVersionsChange, onHostingRemoved, onCleanup }: StaticFrontendDeployRequest
) {
  const { buildId, created, name } = target
  const replacing = bucketName !== target.bucketName
  if (!target.hostingRemoved) {
    const blueprint = queries.services.blueprint({ blueprintId: created.id })
    const stack = await blueprint.queryFn({ meta: undefined, queryKey: blueprint.queryKey })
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
      throw new Error('Only a failed S3 bucket creation can be replaced.')
    }
  }
  // Re-read on each attempt so a partially saved edit can be retried.
  const list = queries.variables.list({ parentId: buildId, scope: 'BUILD' })
  const current = await list.queryFn({ meta: undefined, queryKey: list.queryKey })
  if (!current) throw new Error('Could not load build variables.')
  const owned = current.filter((v) => v.scope === 'BUILD' && !v.is_created_by_qovery)
  const versions = new Map(target.versions.map((v) => [v.key, v]))
  const changed = owned.some((v) => {
    const saved = versions.get(v.key)
    return (
      (v.service_id && v.service_id !== buildId) ||
      !saved ||
      saved.id !== v.id ||
      saved.is_secret !== v.is_secret ||
      !saved.updated_at ||
      saved.updated_at !== v.updated_at
    )
  })
  if (changed || owned.length !== versions.size) {
    throw new Error('Build variables changed outside this form. Check the Build before retrying.')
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
        await variableMutations.editVariable({
          variableId: saved.id,
          variableEditRequest: { key: saved.key, value: variable.value ?? '', description: variable.description },
        })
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
      const refreshed = await list.queryFn({ meta: undefined, queryKey: list.queryKey })
      for (const v of refreshed ?? []) {
        if (edited.has(v.id) && versions.get(v.key)?.id === v.id) versions.set(v.key, versionOf(v))
      }
    }
    onVersionsChange?.([...versions.values()])
  }
  if (replacing || target.hostingRemoved) {
    if (!target.hostingRemoved) {
      await removeFailedHosting(created, onCleanup)
      onHostingRemoved?.()
    }
    const replacement = await createHosting(created.environment_id, name, bucketName, target.siteFolder, buildId)
    return { ...replacement, buildId, versions: [...versions.values()] }
  }
  const deployment = await mutations.deployBlueprint({ blueprintId: created.id })
  return { ...created, ...deployment, buildId, versions: [...versions.values()] }
}

export async function deployStaticFrontend(request: StaticFrontendDeployRequest) {
  const { retry, projectId, environmentId, clusterId, name, bucketName = name, git, siteFolder, variables } = request
  if (
    variables.some((v) => !v.variable || v.file) ||
    new Set(variables.map((v) => v.variable)).size !== variables.length
  ) {
    throw new Error('Use unique build variable names and plain values or secrets only.')
  }
  if (retry) {
    if (retry.created.environment_id !== environmentId || retry.name !== name || retry.siteFolder !== siteFolder) {
      throw new Error('Hosting settings cannot change on retry.')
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
    const created = await createHosting(environmentId, name, bucketName, siteFolder, build.id)
    return { ...created, buildId: build.id, versions }
  } catch (error) {
    // A lost response can mean the stack already owns this Build.
    const status = (error as { response?: { status?: number } } | null)?.response?.status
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

export function useDeployStaticFrontend() {
  const client = useQueryClient()
  return useMutation(deployStaticFrontend, {
    retry: false,
    meta: { notifyOnError: { title: 'Deployment issue' } },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: queries.variables.list._def })
    },
    onSuccess: (created, { environmentId }) => {
      void client.invalidateQueries({ queryKey: queries.services.blueprint({ blueprintId: created.id }).queryKey })
      void client.invalidateQueries({ queryKey: queries.services.list(environmentId).queryKey })
    },
  })
}

export default useDeployStaticFrontend
