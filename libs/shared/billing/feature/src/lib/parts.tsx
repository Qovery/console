/*
 * Small pieces shared by the billing kit's pages: a settings card (title, description, body,
 * footer with its own action), skeletons while a card loads, the "billing roles only" line, and
 * who the person is (member or billing role) without calling the invoice or payment APIs.
 */
import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { match } from 'ts-pattern'
import { BillingError, type PricingClient, billing } from '@qovery/shared/billing/data-access'
import { BlockContent, Button, Callout, Skeleton, Tooltip, toast } from '@qovery/shared/ui'

export type Access = 'member' | 'billing' | 'demo'

export function SectionCard({
  title,
  description,
  children,
  footer,
  id,
}: {
  title: string
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  id?: string
}) {
  return (
    <section id={id} className="text-sm">
      <BlockContent title={title} className="mb-0" classNameContent="flex flex-col gap-4">
        {description && <p className="text-neutral-subtle">{description}</p>}
        {children}
        {footer && <div className="flex flex-wrap items-center justify-start gap-2">{footer}</div>}
      </BlockContent>
    </section>
  )
}

export function CardSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="flex flex-col gap-3" aria-label="Loading">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} height={16} width={i === 0 ? '40%' : i % 2 ? '85%' : '65%'} />
      ))}
    </div>
  )
}

export const BILLING_ROLES_ONLY =
  'Only Owners, Admins and Billing Managers can see invoices and payment details. Ask one of them.'

export function BillingRolesOnly() {
  return (
    <p className="rounded border border-neutral bg-surface-neutral px-5 py-4 text-sm text-neutral-subtle">
      {BILLING_ROLES_ONLY}
    </p>
  )
}

/**
 * useAccess: the person's access on the organization. Given by the host when it knows it;
 * otherwise read from billingUsage (the plan and usage API), never from the invoice or payment
 * APIs.
 */
export function useAccess(client: PricingClient, organizationId: string, given?: Access) {
  const [denied, setDenied] = useState<{
    client: PricingClient
    organizationId: string
    status: number
    code: string
  }>()
  const usage = useQuery({
    ...billing.usage({ client, organizationId }),
    enabled: !given && Boolean(organizationId),
    retry: false,
    refetchOnWindowFocus: false,
    onSuccess: () => setDenied(undefined),
    onError: (error) => {
      if (error instanceof BillingError && [401, 403, 404].includes(error.status)) {
        setDenied({ client, organizationId, status: error.status, code: error.code })
      }
    },
  })
  const status = usage.error instanceof BillingError ? usage.error.status : undefined
  const deniedNow = denied?.client === client && denied.organizationId === organizationId ? denied : undefined
  const deniedStatus = deniedNow?.status
  const accessStatus = deniedStatus ?? status
  const error = match(status)
    .with(401, () => 'Your session has expired. Sign in again to view billing.')
    .with(404, () => 'This organization is not linked to a billing account.')
    .with(403, () => '')
    .otherwise(() => (usage.error ? errorText(usage.error) : ''))
  const access = match(accessStatus)
    .with(403, () => 'member' as const)
    .with(401, 404, () => undefined)
    .otherwise(() => usage.data?.access)
  return {
    access: given ?? access,
    error: given || usage.isFetching ? '' : error,
    // No billing account yet (a new organization): a promo code can still create one.
    // Kept while the usage is read again (after a code is redeemed), until it answers; another error shows instead.
    notLinked:
      !given &&
      deniedNow?.code === 'ORGANIZATION_NOT_LINKED' &&
      (usage.isFetching || (usage.error instanceof BillingError && usage.error.code === 'ORGANIZATION_NOT_LINKED')),
    retry: () => usage.refetch(),
  }
}

export function BillingAccessError({
  error,
  onRetry,
  refreshing = false,
}: {
  error: string
  onRetry: () => void
  refreshing?: boolean
}) {
  return (
    <Callout.Root color="red" role="alert">
      <Callout.Text>
        <Callout.TextHeading>
          {refreshing ? 'Billing access could not be refreshed' : 'Billing access could not be loaded'}
        </Callout.TextHeading>
        {error}
      </Callout.Text>
      <Button size="sm" variant="outline" color="neutral" onClick={onRetry}>
        Retry
      </Button>
    </Callout.Root>
  )
}

/** A billing role is required (members see the one line instead). */
export const isBillingAccess = (a?: Access) => a === 'billing' || a === 'demo'

/** Toasts for successes: the preview client announces its own (nothing really happens there). */
export function notifySuccess(client: PricingClient, title: string, description?: string) {
  if (client.mode !== 'preview') toast('success', title, description)
}

/** The kind of answer an action got, for the message next to it. */
export function errorText(e: unknown): string {
  if (e instanceof BillingError) {
    if (e.code === 'PAYMENT_ACTIONS_UNAVAILABLE') return 'Billing changes are not available yet.'
    if (e.code === 'BILLING_UNAVAILABLE') return 'The billing system did not answer. Try again in a minute.'
    return e.message.trim() || `Billing request failed (HTTP ${e.status}).`
  }
  return e instanceof Error ? e.message : String(e)
}

/** Opens a link in a new tab, with no access back to this page. */
export function openExternal(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer')
}

/** Starts a download from a link Chargebee serves as an attachment: the page stays where it is. */
export function startDownload(url: string) {
  const a = document.createElement('a')
  a.href = url
  a.rel = 'noopener noreferrer'
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

/** Disabled native buttons cannot receive pointer or keyboard events. */
export function DisabledActionTooltip({ reason, children }: { reason?: string; children: ReactNode }) {
  if (!reason) return children
  return (
    <Tooltip content={reason}>
      <span tabIndex={0} aria-label={reason} className="inline-flex cursor-not-allowed [&>button]:pointer-events-none">
        {children}
      </span>
    </Tooltip>
  )
}
