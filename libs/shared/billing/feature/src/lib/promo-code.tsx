/*
 * Promo codes on the billing settings page (billing roles): "Redeem a code" checks the code first
 * (what it gives, until when, what follows), then applies it. Once applied, "Active promotion"
 * says what is offered, until when and what happens after. A refused code is said in plain words:
 * pricing-api's message names the rule that failed.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  BillingError,
  type BillingUsageWithPromotion,
  type PricingClient,
  type Promotion,
  billing,
} from '@qovery/shared/billing/data-access'
import { Button, Callout, Icon, InputText } from '@qovery/shared/ui'
import { CardSkeleton, SectionCard, errorText, notifySuccess } from './parts'
import { Fact } from './plan-change'
import { localDate } from './utils/format'
import { grantText, promoCodeReady, promoErrorText, promotionLine } from './utils/promo-rules'

/** What an offer gives, from when to when, and what follows. preview: not redeemed yet. */
export function ActivePromotion({ promotion: p, preview }: { promotion: Promotion; preview?: boolean }) {
  // The plan can go on at full price (a card on file) or move to Free: the sentence below says both.
  const after = p.then.kind !== 'continue'
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-brand-subtle text-brand">
          <Icon iconName="ticket" iconStyle="regular" />
        </span>
        <div>
          <p className="text-sm font-medium text-neutral">{p.summary}</p>
          <p className="text-sm text-neutral-subtle">
            {preview
              ? `If you redeem it now, it runs until ${localDate(p.ends_at)}.`
              : `Code ${p.code}, from ${localDate(p.starts_at)} until ${localDate(p.ends_at)}.`}
          </p>
        </div>
      </div>
      <div className={`grid grid-cols-1 gap-2 ${after ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
        <Fact label="Plan">
          {p.plan_name}
          {p.percent_off >= 100 ? ', free' : `, ${p.percent_off}% off`}
        </Fact>
        <Fact label={preview ? 'Lasts' : 'Ends'}>
          {preview
            ? `${p.months} month${p.months === 1 ? '' : 's'}, until ${localDate(p.ends_at)}`
            : localDate(p.ends_at)}
        </Fact>
        {after && <Fact label="After">{p.then.plan_name}</Fact>}
      </div>
      {p.grants.length > 0 && (
        <p className="text-sm text-neutral">Also included: {p.grants.map(grantText).join(', ')}.</p>
      )}
      <p className="text-sm text-neutral-subtle">{p.then.detail}</p>
    </div>
  )
}

function RedeemCode({
  organizationId,
  client,
  onRedeemed,
}: {
  organizationId: string
  client: PricingClient
  onRedeemed: (p: Promotion) => void
}) {
  const [code, setCode] = useState('')
  const [preview, setPreview] = useState<Promotion>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const fail = (e: unknown) =>
    setError(
      e instanceof BillingError
        ? promoErrorText(e.code, e.message, e.retryAfter)
        : e instanceof Error
          ? e.message
          : String(e)
    )
  async function check() {
    setBusy(true)
    setError('')
    setPreview(undefined)
    try {
      setPreview((await client.previewPromoCode!(organizationId, code.trim())).promotion)
    } catch (e) {
      fail(e)
    }
    setBusy(false)
  }
  async function redeem() {
    setBusy(true)
    setError('')
    try {
      const r = await client.redeemPromoCode!(organizationId, code.trim())
      notifySuccess(client, 'Code redeemed', promotionLine(r.promotion))
      setCode('')
      setPreview(undefined)
      onRedeemed(r.promotion)
    } catch (e) {
      fail(e)
    }
    setBusy(false)
  }
  const footer = preview ? (
    <>
      <Button size="md" variant="plain" color="neutral" disabled={busy} onClick={() => setPreview(undefined)}>
        Cancel
      </Button>
      <Button size="md" loading={busy} disabled={busy} onClick={() => void redeem()}>
        Redeem
      </Button>
    </>
  ) : (
    <Button
      size="md"
      variant="outline"
      color="neutral"
      type="submit"
      form="promo-code-form"
      disabled={busy || !promoCodeReady(code)}
      loading={busy}
    >
      Check code
    </Button>
  )
  return (
    <SectionCard
      title="Redeem a code"
      description="Got a promo code from Qovery? Check what it gives before you redeem it."
      footer={footer}
    >
      <form
        id="promo-code-form"
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (promoCodeReady(code) && !busy) void check()
        }}
      >
        <InputText
          name="promo-code"
          label="Promo code"
          value={code}
          className="sm:max-w-sm"
          autoComplete="off"
          disabled={busy}
          hint={error ? undefined : 'Case and dashes do not matter.'}
          error={error || undefined}
          onChange={(e) => {
            setCode(e.target.value)
            setPreview(undefined)
            setError('')
          }}
        />
      </form>
      {preview && <ActivePromotion promotion={preview} preview />}
    </SectionCard>
  )
}

/**
 * The running offer, or the field to redeem a code. The settings page shows it to billing roles only,
 * and to an organization with no billing account yet (no offer running, so the field).
 * It reads the same billingUsage query as useAccess, so the page fetches it once.
 * readOnly (a Qovery admin): the running offer only, never the field. notLinked: no billing account
 * yet, so no offer and nothing to read (the page reads the usage again once a code is redeemed).
 */
export function PromotionCard({
  organizationId,
  client,
  readOnly,
  notLinked,
}: {
  organizationId: string
  client: PricingClient
  readOnly?: boolean
  notLinked?: boolean
}) {
  const queryClient = useQueryClient()
  const [redeemed, setRedeemed] = useState<Promotion>()
  const canRedeem = Boolean(client.previewPromoCode && client.redeemPromoCode)
  const usage = useQuery({
    ...billing.usage({ client, organizationId }),
    enabled: canRedeem && Boolean(organizationId) && !notLinked,
    retry: false,
    refetchOnWindowFocus: false,
    // useAccess has just read it: take that answer instead of asking again, but read it again on a
    // later visit, when the offer may have been redeemed elsewhere or ended.
    staleTime: 30_000,
  })
  if (!canRedeem) return null
  const promotion = notLinked
    ? redeemed ?? null
    : usage.data
      ? (usage.data as BillingUsageWithPromotion).promotion ?? null
      : undefined
  // Once redeemed, the plan and the offer change: show the offer now, then read the usage again.
  const onRedeemed = (p: Promotion) => {
    const { queryKey } = billing.usage({ client, organizationId })
    setRedeemed(p)
    queryClient.setQueryData(queryKey, (u?: BillingUsageWithPromotion) => (u ? { ...u, promotion: p } : u))
    void queryClient.invalidateQueries({ queryKey })
  }
  if (!notLinked && usage.isError && promotion === undefined)
    return (
      <SectionCard title="Promo code">
        <Callout.Root color="red" role="alert">
          <Callout.Text>
            <Callout.TextHeading>Your promotion could not be loaded</Callout.TextHeading>
            {errorText(usage.error)}
          </Callout.Text>
          <Button size="sm" variant="outline" color="neutral" onClick={() => void usage.refetch()}>
            Retry
          </Button>
        </Callout.Root>
      </SectionCard>
    )
  if (promotion === undefined)
    return (
      <SectionCard title="Promo code">
        <CardSkeleton lines={2} />
      </SectionCard>
    )
  if (promotion)
    return (
      <SectionCard
        title="Active promotion"
        description="What your promo code gives, until when, and what happens after."
      >
        <ActivePromotion promotion={promotion} />
      </SectionCard>
    )
  if (readOnly) return null
  return <RedeemCode organizationId={organizationId} client={client} onRedeemed={onRedeemed} />
}
