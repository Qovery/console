import { useParams } from '@tanstack/react-router'
import { useClusterCreationRestriction } from '@qovery/domains/clusters/feature'
import { Banner } from '@qovery/shared/ui'
import { useSupportChat } from '@qovery/shared/util-hooks'

export function OrganizationRestrictionBanner() {
  const { organizationId = '' } = useParams({ strict: false })
  const { isClusterCreationRestricted } = useClusterCreationRestriction({ organizationId })
  const { showChat } = useSupportChat()

  if (!isClusterCreationRestricted) return null

  return (
    <Banner color="red" buttonIconRight="arrow-right" buttonLabel="Contact us" onClickButton={() => showChat()}>
      Deployments are restricted on your organization. Please contact support to resolve this issue.
    </Banner>
  )
}
