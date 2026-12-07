import { useQuery } from '@tanstack/react-query'
import { type OrganizationCustomDomainFilters } from '@qovery/domains/custom-domains/data-access'
import { queries } from '@qovery/state/util-queries'
import { getDomainSelectionKey } from '../../utils/organization-domain-targets'
import { type DomainDnsStatusResult, getDomainDnsStatus } from '../../utils/summarize-domain-dns-checks'

const DNS_CHECK_STALE_TIME = 5 * 60_000

// One request checks the DNS of every domain on the page: pass the same filters as the domain list. `enabled: false`
// skips the check, for a page known to have no domains to check.
export function useOrganizationDomainDnsStatuses(
  filters: OrganizationCustomDomainFilters,
  { enabled = true }: { enabled?: boolean } = {}
) {
  const { data, isLoading, isFetching, isPreviousData, isError, error, refetch } = useQuery({
    ...queries.customDomains.organizationCheck(filters),
    enabled,
    // While another page, page size or filter is checked, the domains already checked keep their last status.
    keepPreviousData: true,
    retry: false,
    staleTime: DNS_CHECK_STALE_TIME,
    refetchOnWindowFocus: false,
    // A failed check means "unknown", not a broken page.
    useErrorBoundary: false,
  })

  const statuses = new Map(data?.map((result) => [getDomainSelectionKey(result), getDomainDnsStatus(result)]))
  const failedRequest: DomainDnsStatusResult = {
    status: 'unknown',
    details: [(error as { message?: string } | null)?.message || 'The DNS check could not run.'],
  }
  // Results of this page, not kept from a previous one.
  const hasResults = Boolean(data) && !isPreviousData

  // `undefined` while the checks of the domain load. The list and the checks are two requests, so a domain the checks
  // do not know yet (for example one renamed in between) is unknown until the next check.
  const getStatus = (domain: { environment_id: string; domain: string }): DomainDnsStatusResult | undefined => {
    if (isLoading) return undefined
    // Without results of this page, every domain is unknown with the reason. A failed re-check keeps the last
    // results: `refreshFailed` lets the page say they may be out of date.
    if (isError && !hasResults) return failedRequest
    const status = statuses.get(getDomainSelectionKey(domain))
    if (status) return status
    // Previous results do not say anything about a domain they did not check: wait for the checks of this page.
    return hasResults ? getDomainDnsStatus(undefined) : undefined
  }

  return { getStatus, isChecking: isFetching, refreshFailed: isError && hasResults, recheck: refetch }
}
