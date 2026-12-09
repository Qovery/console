import { useQuery } from '@tanstack/react-query'
import { compareVersionsDesc } from '@qovery/shared/util-js'
import { queries } from '@qovery/state/util-queries'

export function sortVersions(versions?: string[]) {
  return versions?.sort(compareVersionsDesc)
}

export interface UseContainerVersionsProps {
  organizationId: string
  containerRegistryId: string
  imageName: string
}

export function useContainerVersions({ organizationId, containerRegistryId, imageName }: UseContainerVersionsProps) {
  return useQuery({
    ...queries.organizations.containerVersions({ organizationId, containerRegistryId, imageName }),
    select(data) {
      return data?.map(({ image_name, versions }) => ({
        image_name,
        versions: sortVersions(versions),
      }))
    },
    refetchOnWindowFocus: false,
  })
}

export default useContainerVersions
