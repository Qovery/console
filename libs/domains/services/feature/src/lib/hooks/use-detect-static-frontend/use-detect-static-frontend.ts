import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import {
  type StaticFrontendDetection,
  getMockStaticFrontendDetection,
  normalizeRootPath,
} from '../../service-creation-flow/static-frontend/static-frontend-utils/static-frontend-utils'

const MOCK_LATENCY_MS = 700

const ROOT_PATH_DEBOUNCE_MS = 500

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// The root path is typed in a text field: wait until typing pauses before detecting again.
function useDebouncedValue<T>(value: T, delay: number) {
  const [debouncedValue, setDebouncedValue] = useState(value)

  useEffect(() => {
    const timeoutId = window.setTimeout(() => setDebouncedValue(value), delay)
    return () => window.clearTimeout(timeoutId)
  }, [value, delay])

  return debouncedValue
}

export interface UseDetectStaticFrontendProps {
  repositoryFullName?: string
  branch?: string
  rootPath: string
}

// Prototype: mocked. The backend should read the repository (package.json, lockfile, framework config, .nvmrc,
// .npmrc / .yarnrc.yml) the same way it already reads a Dockerfile path or lists Terraform tfvars files.
export function useDetectStaticFrontend({ repositoryFullName, branch, rootPath }: UseDetectStaticFrontendProps) {
  const debouncedRootPath = normalizeRootPath(useDebouncedValue(rootPath, ROOT_PATH_DEBOUNCE_MS))

  return useQuery<StaticFrontendDetection>({
    queryKey: ['static-frontend', 'detection', repositoryFullName, branch, debouncedRootPath],
    async queryFn() {
      await wait(MOCK_LATENCY_MS)
      return getMockStaticFrontendDetection({ repositoryName: repositoryFullName ?? '', rootPath: debouncedRootPath })
    },
    enabled: Boolean(repositoryFullName && branch),
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  })
}

export default useDetectStaticFrontend
