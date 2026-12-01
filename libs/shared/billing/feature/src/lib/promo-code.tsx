/*
 * Promo codes on the billing settings page (billing roles): "Redeem a code" checks the code first
 * (what it gives, until when, what follows), then applies it. Once applied, "Active promotion"
 * says what is offered, until when and what happens after. A refused code is said in plain words:
 * pricing-api's message names the rule that failed.
 */
import { useCallback, useEffect, useState } from 'react'
import {
  BillingError,
  type BillingUsageWithPromotion,
  type PricingClient,
  type Promotion,
} from '@qovery/shared/billing/data-access'
import { Button, Icon, InputText } from '@qovery/shared/ui'
import { CardSkeleton, SectionCard, notifySuccess } from './parts'
import { Fact } from './plan-change'
import { localDate } from './utils/format'
import { grantText, promoCodeReady, promoErrorText, promotionLine } from './utils/promo-rules'

/** What an offer gives, from when to when, and what follows. preview: not redeemed yet. */
export function ActivePromotion({ promotion: p, preview }: { promotion: Promotion; preview?: boolean }) {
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
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Fact label="Plan">
          {p.plan_name}
          {p.percent_off >= 100 ? ', free' : `, ${p.percent_off}% off`}
        </Fact>
        <Fact label={preview ? 'Lasts' : 'Ends'}>
          {preview
            ? `${p.months} month${p.months === 1 ? '' : 's'}, until ${localDate(p.ends_at)}`
            : localDate(p.ends_at)}
        </Fact>
        <Fact label="After">{p.then.plan_name}</Fact>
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
      <Button size="md" loading={busy} onClick={() => void redeem()}>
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
      disabled={!promoCodeReady(code)}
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

/** The running offer, or the field to redeem a code. The settings page shows it to billing roles only. */
export function PromotionCard({ organizationId, client }: { organizationId: string; client: PricingClient }) {
  const [promotion, setPromotion] = useState<Promotion | null>()
  const load = useCallback(() => {
    client
      .billingUsage(organizationId)
      .then((u) => setPromotion((u as BillingUsageWithPromotion).promotion ?? null))
      .catch(() => setPromotion(null))
  }, [client, organizationId])
  useEffect(load, [load])
  if (!client.previewPromoCode || !client.redeemPromoCode) return null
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
  return <RedeemCode organizationId={organizationId} client={client} onRedeemed={setPromotion} />
}
