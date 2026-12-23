import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type BlueprintCreationResponse, type ContainerGitRepositorySourceRequest } from 'qovery-typescript-axios'
import { mutations } from '@qovery/domains/services/data-access'
import { mutations as variableMutations } from '@qovery/domains/variables/data-access'
import { type VariableData } from '@qovery/shared/interfaces'
import { queries } from '@qovery/state/util-queries'
import { frontendDeploymentKey } from './use-frontend-deployment'

export interface FrontendRetry {
  variableKeys: string[]
  created: BlueprintCreationResponse
  buildId: string
  name: string
  bucketName: string
  siteFolder: string
}

interface StaticFrontendDeployRequest {
  retry?: FrontendRetry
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
  await variableMutations.createVariable({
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

async function retryFrontend(
  target: FrontendRetry,
  git: ContainerGitRepositorySourceRequest,
  variables: VariableData[]
) {
  const { buildId, created, name } = target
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
  // Re-read on each attempt so a partially saved edit can be retried.
  const list = queries.variables.list({ parentId: buildId, scope: 'BUILD' })
  const current = await list.queryFn({ meta: undefined, queryKey: list.queryKey })
  if (!current) throw new Error('Could not load build variables.')
  const owned = current.filter((v) => v.scope === 'BUILD' && !v.is_created_by_qovery)
  if (owned.some((v) => (v.service_id && v.service_id !== buildId) || !target.variableKeys.includes(v.key))) {
    throw new Error('Build variables changed outside this form. Check the Build before retrying.')
  }
  for (const saved of owned) {
    const next = variables.find((v) => v.variable === saved.key)
    if (!next || Boolean(next.isSecret) !== saved.is_secret) {
      await variableMutations.deleteVariable({ variableId: saved.id })
    }
  }
  await mutations.editProjectBuild(buildId, { kind: 'BUILD', name, git_repository: git })
  for (const variable of variables) {
    const saved = owned.find((v) => v.key === variable.variable && v.is_secret === Boolean(variable.isSecret))
    if (saved) {
      await variableMutations.editVariable({
        variableId: saved.id,
        variableEditRequest: { key: saved.key, value: variable.value ?? '', description: variable.description },
      })
    } else {
      await addBuildVariable(buildId, variable)
    }
  }
  const deployment = await mutations.deployBlueprint({ blueprintId: created.id })
  return { ...created, ...deployment, buildId }
}

export async function deployStaticFrontend({
  retry,
  projectId,
  environmentId,
  clusterId,
  name,
  bucketName = name,
  git,
  siteFolder,
  variables,
}: StaticFrontendDeployRequest) {
  if (
    variables.some((v) => !v.variable || v.file) ||
    new Set(variables.map((v) => v.variable)).size !== variables.length
  ) {
    throw new Error('Use unique build variable names and plain values or secrets only.')
  }
  if (retry) {
    if (
      retry.created.environment_id !== environmentId ||
      retry.name !== name ||
      retry.bucketName !== bucketName ||
      retry.siteFolder !== siteFolder
    ) {
      throw new Error('Hosting settings cannot change on retry.')
    }
    return retryFrontend(retry, git, variables)
  }
  const build = await mutations.createProjectBuild(projectId, {
    kind: 'BUILD',
    name,
    cluster_id: clusterId,
    git_repository: git,
  })
  let submittingStack = false
  try {
    for (const variable of variables) {
      await addBuildVariable(build.id, variable)
    }
    submittingStack = true
    const created = await mutations.createBlueprintDeployment({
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
        stage_sources: [{ stage: 'site', build: { build_id: build.id, tag: 'latest' } }],
      },
    })
    return { ...created, buildId: build.id }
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
    onSuccess: (created, { environmentId }) => {
      client.removeQueries({ queryKey: queries.services.blueprint({ blueprintId: created.id }).queryKey, exact: true })
      client.setQueryData(frontendDeploymentKey(environmentId), created)
      void client.invalidateQueries({ queryKey: queries.services.list(environmentId).queryKey })
    },
  })
}

export default useDeployStaticFrontend
