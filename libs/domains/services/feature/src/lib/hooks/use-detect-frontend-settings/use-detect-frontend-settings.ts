import { useQuery } from '@tanstack/react-query'
import { useDebounce } from '@qovery/shared/util-hooks'
import { detectFrontend, detectNginxOutput } from '../../utils/frontend-presets/frontend-presets'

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
      const read = async (url: string) => {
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
      const [pkg, file] = await Promise.all([read(manifest), read(manifest.replace(/package\.json$/, 'Dockerfile'))])
      const output = file ? detectNginxOutput(file) : undefined
      try {
        const detected = pkg ? detectFrontend(JSON.parse(pkg)) : null
        return { framework: detected?.framework ?? null, iconUri: detected?.iconUri, output }
      } catch {
        return { framework: null, output }
      }
    },
  })
  return { detected, isFetching: manifestUrl !== manifest || isFetching }
}
