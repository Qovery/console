import { useQuery } from '@tanstack/react-query'
import { type BlueprintStackListSiteSource } from 'qovery-typescript-axios'
import { useDebounce } from '@qovery/shared/util-hooks'
import {
  detectFrontend,
  detectNginxOutput,
  githubRepositoryPath,
  publicManifestUrl,
} from '../../utils/frontend-presets/frontend-presets'

async function readPublicFile(url: string, signal?: AbortSignal) {
  try {
    const response = await fetch(url, {
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    })
    return response.ok ? await response.text() : null
  } catch {
    return null
  }
}

async function readFrontendManifest(url: string, signal?: AbortSignal) {
  const pkg = await readPublicFile(url, signal)
  try {
    return pkg ? detectFrontend(JSON.parse(pkg)) : null
  } catch {
    return null
  }
}

// Old stacks have no framework or visibility metadata. Only look up a commit after confirming the repo is public.
export function useLegacyFrontendIcon(source?: BlueprintStackListSiteSource | null) {
  const repo = source?.provider === 'GITHUB' ? githubRepositoryPath(source.url) : undefined
  const commit = source?.commit_id
  const manifest =
    source && repo && commit && /^[0-9a-f]{40}$/i.test(commit) ? publicManifestUrl(source.url, commit, '/') : undefined
  return useQuery({
    queryKey: ['legacy-frontend-icon', repo, manifest],
    enabled: Boolean(manifest),
    staleTime: Infinity,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!manifest || !repo) return null
      const metadata = await readPublicFile('https://api.github.com/repos/' + repo, signal)
      try {
        if (!metadata || JSON.parse(metadata)?.private !== false) return null
      } catch {
        return null
      }
      return (await readFrontendManifest(manifest, signal))?.iconUri ?? null
    },
  }).data
}

export function useDetectFrontendSettings(manifestUrl?: string) {
  const debouncedUrl = useDebounce(manifestUrl, 300)
  const manifest = debouncedUrl === manifestUrl ? manifestUrl : undefined
  const { data: detected, isFetching } = useQuery({
    queryKey: ['public-frontend-settings', manifest],
    enabled: Boolean(manifest),
    staleTime: 60000,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!manifest) return null
      const [detected, file] = await Promise.all([
        readFrontendManifest(manifest, signal),
        readPublicFile(manifest.replace(/package\.json$/, 'Dockerfile'), signal),
      ])
      const output = file ? detectNginxOutput(file) : undefined
      return { framework: detected?.framework ?? null, iconUri: detected?.iconUri, output }
    },
  })
  return { detected, isFetching: manifestUrl !== manifest || isFetching }
}
