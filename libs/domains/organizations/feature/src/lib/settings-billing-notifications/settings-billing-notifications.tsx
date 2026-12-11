import { redirect } from '@tanstack/react-router'
import { proposalFromSearch } from '@qovery/shared/billing/feature'

// Earlier billing emails link to /settings/billing for preferences and plan proposals.
export function redirectLegacyBillingEmailLinks({
  params,
  search,
}: {
  params: { organizationId: string }
  search: string
}) {
  if (new URLSearchParams(search).get('section') === 'emails') {
    throw redirect({
      to: '/organization/$organizationId/settings/notifications',
      params: { organizationId: params.organizationId },
      replace: true,
    })
  }

  const proposal = proposalFromSearch(search)
  if (proposal !== undefined) {
    throw redirect({
      to: '/organization/$organizationId/settings/usage',
      params,
      search: { proposal },
      replace: true,
    })
  }
}
