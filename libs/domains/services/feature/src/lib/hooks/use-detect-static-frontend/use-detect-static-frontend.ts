import { useQuery } from '@tanstack/react-query'
import { useDebounce } from '@qovery/shared/util-hooks'
import {
  type StaticFrontendDetection,
  getMockStaticFrontendDetection,
  normalizeRootPath,
} from '../../service-creation-flow/static-frontend/static-frontend-utils/static-frontend-utils'

const MOCK_LATENCY_MS = 700

// The root path is typed in a text field: wait until typing pauses before detecting again.
export const ROOT_PATH_DEBOUNCE_MS = 500

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export interface UseDetectStaticFrontendProps {
  repositoryFullName?: string
  branch?: string
  rootPath: string
}

// Prototype: mocked. The backend should read the repository (package.json, lockfile, framework config, .nvmrc,
// .npmrc / .yarnrc.yml) the same way it already reads a Dockerfile path or lists Terraform tfvars files.
export function useDetectStaticFrontend({ repositoryFullName, branch, rootPath }: UseDetectStaticFrontendProps) {
  const normalizedRootPath = normalizeRootPath(rootPath)
  const debouncedRootPath = useDebounce(normalizedRootPath, ROOT_PATH_DEBOUNCE_MS)
  // While the debounce runs, the cached result belongs to the previous root path.
  const isRootPathPending = normalizedRootPath !== debouncedRootPath

  const query = useQuery<StaticFrontendDetection>({
    queryKey: ['static-frontend', 'detection', repositoryFullName, branch, debouncedRootPath],
    async queryFn() {
      await wait(MOCK_LATENCY_MS)
      return getMockStaticFrontendDetection({ repositoryName: repositoryFullName ?? '', rootPath: debouncedRootPath })
    },
    enabled: Boolean(repositoryFullName && branch),
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  })

  return {
    data: isRootPathPending ? undefined : query.data,
    isFetching: query.isFetching || (isRootPathPending && Boolean(repositoryFullName && branch)),
  }
}

export default useDetectStaticFrontend
