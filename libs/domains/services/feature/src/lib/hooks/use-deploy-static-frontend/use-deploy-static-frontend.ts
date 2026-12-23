import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type ContainerGitRepositorySourceRequest } from 'qovery-typescript-axios'
import { mutations } from '@qovery/domains/services/data-access'
import { mutations as variableMutations } from '@qovery/domains/variables/data-access'
import { type VariableData } from '@qovery/shared/interfaces'
import { queries } from '@qovery/state/util-queries'
import { frontendDeploymentKey } from './use-frontend-deployment'

interface StaticFrontendDeployRequest {
  projectId: string
  environmentId: string
  clusterId: string
  name: string
  bucketName?: string
  git: ContainerGitRepositorySourceRequest
  siteFolder: string
  variables: VariableData[]
}

export async function deployStaticFrontend({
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
  const build = await mutations.createProjectBuild(projectId, {
    kind: 'BUILD',
    name,
    cluster_id: clusterId,
    git_repository: git,
  })
  let submittingStack = false
  try {
    for (const variable of variables) {
      await variableMutations.createVariable({
        variableRequest: {
          variable_parent_id: build.id,
          variable_scope: 'BUILD',
          key: variable.variable ?? '',
          value: variable.value ?? '',
          is_secret: variable.isSecret,
          description: variable.description,
        },
      })
    }
    submittingStack = true
    return await mutations.createBlueprintDeployment({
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
    onSuccess: (created, { environmentId }) => {
      client.setQueryData(frontendDeploymentKey(environmentId), created)
      void client.invalidateQueries({ queryKey: queries.services.list(environmentId).queryKey })
    },
  })
}

export default useDeployStaticFrontend
