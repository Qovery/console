import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { type OrganizationCustomDomainFilters, mutations } from '@qovery/domains/custom-domains/data-access'
import { queries } from '@qovery/state/util-queries'
import { getDomainSelectionKey } from '../utils/organization-domain-targets'
import { type DomainDnsStatusResult, getDomainDnsStatus } from '../utils/summarize-domain-dns-checks'

const DNS_CHECK_STALE_TIME = 5 * 60_000

type DomainKey = { environment_id: string; domain: string }

// The status of one domain checked on its own, and when that check ended.
interface DomainCheck {
  result: DomainDnsStatusResult
  checkedAt: number
}

const errorMessage = (error: unknown) => (error as { message?: string } | null)?.message

// One request checks the DNS of every domain on the page: pass the same filters as the domain list. A single domain
// can also be rechecked on its own, without checking the rest of the page again.
export function useOrganizationDomainDnsStatuses(filters: OrganizationCustomDomainFilters) {
  const { data, dataUpdatedAt, isLoading, isFetching, isError, error, refetch } = useQuery({
    ...queries.customDomains.organizationCheck(filters),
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

  // `undefined` while the checks load. The list and the checks are two requests, so a domain the checks do not
  // know yet (for example one renamed in between) is unknown until the next check.
  const getStatus = (domain: DomainKey): DomainDnsStatusResult | undefined => {
    const domainCheck = domainChecks.get(getDomainSelectionKey(domain))
    // A domain checked on its own after the page keeps that result, until the page is checked again.
    if (domainCheck && domainCheck.checkedAt > dataUpdatedAt) return domainCheck.result
    if (isLoading) return undefined
    if (isError) return failedRequest
    return statuses.get(getDomainSelectionKey(domain)) ?? getDomainDnsStatus(undefined)
  }

  const isCheckingDomain = (domain: DomainKey) => isFetching || checkingKeys.has(getDomainSelectionKey(domain))

  const recheckDomain = async (domain: DomainKey) => {
    const key = getDomainSelectionKey(domain)
    setCheckingKeys((current) => new Set(current).add(key))
    let result: DomainDnsStatusResult
    try {
      const check = await mutations.checkOrganizationCustomDomain({
        organizationId: filters.organizationId,
        environmentId: domain.environment_id,
        domain: domain.domain,
      })
      result = getDomainDnsStatus(check)
    } catch (checkError) {
      result = { status: 'unknown', details: [errorMessage(checkError) || 'The DNS check could not run.'] }
    }
    setDomainChecks((current) => new Map(current).set(key, { result, checkedAt: Date.now() }))
    setCheckingKeys((current) => {
      const next = new Set(current)
      next.delete(key)
      return next
    })
  }

  return { getStatus, isChecking: isFetching, isCheckingDomain, recheck: refetch, recheckDomain }
}
