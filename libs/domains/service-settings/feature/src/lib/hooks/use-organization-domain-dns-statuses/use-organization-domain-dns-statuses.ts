import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  type OrganizationCustomDomainResponse,
  type OrganizationCustomDomainServiceCheck,
} from 'qovery-typescript-axios'
import { useState } from 'react'
import { type OrganizationCustomDomainFilters } from '@qovery/domains/custom-domains/data-access'
import { queries } from '@qovery/state/util-queries'
import { getDomainSelectionKey, getDomainTargets } from '../../utils/organization-domain-targets'
import { type DomainDnsStatusResult, getDomainDnsStatus } from '../../utils/summarize-domain-dns-checks'

const DNS_CHECK_STALE_TIME = 5 * 60_000

type DomainKey = { environment_id: string; domain: string }

// The status of a domain checked on its own, and when that check ended.
interface DomainCheck {
  result: DomainDnsStatusResult
  checkedAt: number
}

const errorMessage = (error: unknown) => (error as { message?: string } | null)?.message

// One request checks the DNS of every domain on the page: pass the same filters as the domain list. `enabled: false`
// skips the check, for a page known to have no domains to check. A domain can also be checked on its own with
// `checkDomain`, without checking the rest of the page again.
export function useOrganizationDomainDnsStatuses(
  filters: OrganizationCustomDomainFilters,
  { enabled = true }: { enabled?: boolean } = {}
) {
  const queryClient = useQueryClient()
  const { data, dataUpdatedAt, isLoading, isFetching, isPreviousData, isError, error, refetch } = useQuery({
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
  const [domainChecks, setDomainChecks] = useState<ReadonlyMap<string, DomainCheck>>(new Map())
  const [checkingKeys, setCheckingKeys] = useState<ReadonlySet<string>>(new Set())

  const statuses = new Map(data?.map((result) => [getDomainSelectionKey(result), getDomainDnsStatus(result)]))
  const failedRequest: DomainDnsStatusResult = {
    status: 'unknown',
    details: [errorMessage(error) || 'The DNS check could not run.'],
  }
  // Results of this page, not kept from a previous one.
  const hasResults = Boolean(data) && !isPreviousData

  // `undefined` while the checks of the domain load. The list and the checks are two requests, so a domain the checks
  // do not know yet (for example one renamed in between) is unknown until the next check.
  const getStatus = (domain: DomainKey): DomainDnsStatusResult | undefined => {
    const domainCheck = domainChecks.get(getDomainSelectionKey(domain))
    // A domain checked on its own after the page keeps that result, until the page is checked again.
    if (domainCheck && domainCheck.checkedAt > dataUpdatedAt) return domainCheck.result
    if (isLoading) return undefined
    // Without results of this page, every domain is unknown with the reason. A failed re-check keeps the last
    // results: `refreshFailed` lets the page say they may be out of date.
    if (isError && !hasResults) return failedRequest
    const status = statuses.get(getDomainSelectionKey(domain))
    if (status) return status
    // Previous results do not say anything about a domain they did not check: wait for the checks of this page.
    return hasResults ? getDomainDnsStatus(undefined) : undefined
  }

  const isCheckingDomain = (domain: DomainKey) => checkingKeys.has(getDomainSelectionKey(domain))

  // The page check cannot select a single domain, so each service the domain routes to is checked, and only the result
  // of this domain is kept: the same checks as the page's, one per service.
  const checkDomain = async (domain: OrganizationCustomDomainResponse) => {
    const key = getDomainSelectionKey(domain)
    setCheckingKeys((current) => new Set(current).add(key))
    const services = [...new Map(getDomainTargets(domain).map(({ service }) => [service.id, service])).values()]
    const checks = await Promise.all(
      services.map(async (service): Promise<OrganizationCustomDomainServiceCheck> => {
        const check = { service_id: service.id, service_type: service.type }
        try {
          const results = await queryClient.fetchQuery({
            ...queries.services.checkCustomDomains({ serviceId: service.id, serviceType: service.type }),
            staleTime: 0,
          })
          const result = results.find(({ domain_name }) => domain_name === domain.domain)
          return result
            ? { ...check, status: result.status, error_details: result.error_details ?? null }
            : { ...check, status: null, error_details: `${service.name} did not return a check of this domain.` }
        } catch (checkError) {
          return { ...check, status: null, error_details: errorMessage(checkError) || 'The DNS check could not run.' }
        }
      })
    )
    const result = getDomainDnsStatus({ environment_id: domain.environment_id, domain: domain.domain, checks })
    setDomainChecks((current) => new Map(current).set(key, { result, checkedAt: Date.now() }))
    setCheckingKeys((current) => {
      const next = new Set(current)
      next.delete(key)
      return next
    })
  }

  return {
    getStatus,
    isChecking: isFetching,
    isCheckingDomain,
    refreshFailed: isError && hasResults,
    recheck: refetch,
    checkDomain,
  }
}
