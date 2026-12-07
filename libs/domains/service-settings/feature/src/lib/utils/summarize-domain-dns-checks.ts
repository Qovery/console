import { type OrganizationCustomDomainCheckResponse } from 'qovery-typescript-axios'
import { match } from 'ts-pattern'
import { DOMAIN_DNS_STATUSES } from '@qovery/shared/router'

export { DOMAIN_DNS_STATUSES }
export type DomainDnsStatus = (typeof DOMAIN_DNS_STATUSES)[number]

export interface DomainDnsStatusResult {
  status: DomainDnsStatus
  details: string[]
}

type ServiceCheck = OrganizationCustomDomainCheckResponse['checks'][number]

const isPassingCheck = ({ status }: ServiceCheck) =>
  match(status)
    .with('RESOLVES_TO_IP', 'MATCHES_LOAD_BALANCER_HOST', () => true)
    .otherwise(() => false)

// A domain is served by one or several services: it is valid only when the check of every service passes.
// A `null` status means the check could not run, which makes the domain unknown rather than failing.
export function getDomainDnsStatus(result: OrganizationCustomDomainCheckResponse | undefined): DomainDnsStatusResult {
  const checks = result?.checks ?? []
  const failing = checks.filter((check) => check.status !== null && !isPassingCheck(check))
  if (failing.length) {
    return { status: 'failing', details: failing.map((check) => check.error_details || check.status || '') }
  }
  const notRun = checks.filter((check) => check.status === null)
  if (!checks.length || notRun.length) {
    return { status: 'unknown', details: notRun.flatMap((check) => (check.error_details ? [check.error_details] : [])) }
  }
  return { status: 'valid', details: [] }
}
