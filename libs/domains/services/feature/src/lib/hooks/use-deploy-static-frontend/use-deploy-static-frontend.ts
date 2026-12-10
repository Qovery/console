import { useMutation } from '@tanstack/react-query'
import { type StaticFrontendPackageManager } from '../../service-creation-flow/static-frontend/static-frontend-utils/static-frontend-utils'

export interface StaticFrontendDeployRequest {
  environmentId: string
  serviceName: string
  git: {
    provider: string
    gitTokenId?: string
    repository: string
    branch: string
    rootPath: string
  }
  build: {
    framework: string
    packageManager: StaticFrontendPackageManager
    installCommand: string
    buildCommand: string
    outputDirectory: string
    nodeVersion: string
  }
  /** `file` is set for a variable mounted as a file. */
  variables: {
    key: string
    value: string
    isSecret: boolean
    file?: { mountPath: string; enableInterpolation: boolean }
  }[]
  customDomain?: string
}

/** What the API must return so the flow can open the deployment logs page. */
export interface StaticFrontendDeployResponse {
  serviceId: string
  executionId: string
}

export const STATIC_FRONTEND_API_UNAVAILABLE_MESSAGE =
  'Static frontend deployments need the static frontend API, which is not available yet.'

// Planned, not implemented: the API should create the static frontend service (S3 bucket and CloudFront
// distribution in the cluster's AWS account), start its first deployment, and return the service and execution ids.
async function deployStaticFrontend(_request: StaticFrontendDeployRequest): Promise<StaticFrontendDeployResponse> {
  throw new Error(STATIC_FRONTEND_API_UNAVAILABLE_MESSAGE)
}

// No error toast: the creation flow shows the error in its own callout.
export function useDeployStaticFrontend() {
  return useMutation(deployStaticFrontend)
}

export default useDeployStaticFrontend
