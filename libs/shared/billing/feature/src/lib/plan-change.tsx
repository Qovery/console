import * as Dialog from '@radix-ui/react-dialog'
import { useQueryClient } from '@tanstack/react-query'
/*
 * Change plan: pick a plan (monthly or yearly, the current one marked), review what changes and
 * what it costs today and on the next invoice, then confirm. A paid plan without a card on file
 * asks for one first (Chargebee's page) and comes back, or asks Qovery to pay by bank transfer instead. When this organization cannot change its
 * plan from the console (read-only billing, an account not handed over yet, a contract, AWS
 * Marketplace, a cancellation scheduled), the flow still compares and quotes, and says what to
 * do instead of confirming. When the change applies follows the organization's rules: at the
 * renewal (the default), now (prorated), or the customer's pick, the renewal preselected.
 * With `proposal` (a plan Qovery staff suggested), it opens on the review of that plan and period
 * and quotes and confirms through the proposal, so its concession applies; picking another plan
 * makes it a plain plan change.
 * Currency: when pricing-api offers another one (USD or EUR), a switch next to the period prices
 * the plans in it. An organization not billed yet confirms the plan in that currency (pricing-api
 * switches it first); one already billed asks Qovery, who switch it at the renewal.
 */
import type {
  BillingUsage,
  Period,
  PlanChangeResult,
  PlanOption,
  PlanProposal,
  PublicPlans,
} from 'qovery-pricing-typescript-axios'
import { useEffect, useMemo, useRef, useState } from 'react'
import { match } from 'ts-pattern'
import {
  BillingError,
  type EffectiveAt,
  type PlanOptionsWithCurrency,
  type PricingClient,
} from '@qovery/shared/billing/data-access'
import { Badge, Button, Callout, Heading, Icon, Modal, RadioGroup } from '@qovery/shared/ui'
import { CompactSelect } from './compact-select'
import { hideProposal } from './hooks/use-proposal/use-proposal'
import { useWireTransfer } from './hooks/use-wire-transfer/use-wire-transfer'
import { openPaymentMethodPage } from './invoices-page'
import { errorText } from './parts'
import { ProposalNote } from './proposals'
import { pickerCurrencyNote } from './utils/currency-rules'
import { date, money, monthly, valueText } from './utils/format'
import { isProposalChange } from './utils/proposal-rules'
import { changeBlockedText, changeKind, newIdempotencyKey } from './utils/subscription-rules'
import { billAt, canApplyAt, optionTiming, timingsOf } from './utils/timing-rules'
import { planCardWire } from './utils/wire-transfer-rules'
import { WireTransferRequestForm } from './wire-transfer'

/** A labelled figure in a review (what changes, today, the next invoice). */
export function Fact({ label, children, hint }: { label: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="rounded border border-neutral bg-surface-neutral p-4">
      <div className="mb-1 text-sm text-neutral-subtle">{label}</div>
      <div className="text-sm font-medium text-neutral">{children}</div>
      {hint && <div className="mt-0.5 text-sm text-neutral-subtle">{hint}</div>}
    </div>
  )
}

export function PlanChangeFlow({
  organizationId,
  client,
  usage,
  preselect,
  prePeriod,
  direct,
  onClose,
  onDone,
  onContactSales,
  proposal,
}: {
  organizationId: string
  client: PricingClient
  usage: BillingUsage
  preselect?: string
  prePeriod?: Period
  /** Open straight on the review of preselect billed prePeriod (the yearly offer: one confirmation). */
  direct?: boolean
  onClose: () => void
  onDone: () => void
  onContactSales?: () => void
  /** A plan proposal to review: its plan, period and concession. */
  proposal?: PlanProposal
}) {
  const queryClient = useQueryClient()
  const [options, setOptions] = useState<PlanOptionsWithCurrency>()
  // The currency the plans are priced in (undefined: the organization's own).
  const [currency, setCurrency] = useState<string>()
  const [asked, setAsked] = useState(false)
  const [plans, setPlans] = useState<PublicPlans>()
  const [period, setPeriod] = useState<Period>(proposal?.period ?? prePeriod ?? usage.billing.period)
  const [pick, setPick] = useState<string | undefined>(proposal?.plan.code ?? preselect)
  const [step, setStep] = useState<'choose' | 'card' | 'review' | 'done'>('choose')
  // The card step's alternative to a card: the bank transfer request form (open or not, the only local state),
  // and what pricing-api knows (a request waiting, a transfer accepted), read when the card step opens.
  const [wireForm, setWireForm] = useState(false)
  const wireTransfer = useWireTransfer({ organizationId, client, enabled: step === 'card' })
  const { wire, canAsk: canAskWire } = planCardWire({
    form: wireForm,
    canSend: Boolean(client.requestWireTransfer),
    status: wireTransfer.status,
  })
  const [result, setResult] = useState<PlanChangeResult>()
  const [key, setKey] = useState('')
  /** When the change applies, among the quote's timings (the default first). */
  const [at, setAt] = useState<EffectiveAt>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Only the latest read counts: an answer for a currency switched away from is dropped.
  const loads = useRef(0)
  const load = () => {
    const n = ++loads.current
    return client
      .planOptions?.(organizationId, currency)
      .then((o) => {
        if (n !== loads.current) return
        setError('')
        setOptions(o)
      })
      .catch((e) => {
        if (n === loads.current) setError(errorText(e))
      })
  }
  useEffect(() => {
    client
      .publicPlans()
      .then(setPlans)
      .catch(() => undefined)
  }, [client, organizationId])
  useEffect(() => {
    load()
  }, [client, organizationId, currency]) // eslint-disable-line react-hooks/exhaustive-deps
  // A proposal, and the yearly offer (direct), open straight on their review, once the plans are read.
  const [opened, setOpened] = useState(false)
  useEffect(() => {
    if (!(proposal || (direct && pick)) || opened || !options) return
    setOpened(true)
    review()
  }, [proposal, direct, options]) // eslint-disable-line react-hooks/exhaustive-deps
  const cur = options?.currency ?? usage.billing.currency
  const accountCurrency = options?.account_currency ?? cur
  // The plans on screen are for another currency than the one chosen: their prices are still loading.
  const stale = !!options && (currency ?? accountCurrency) !== cur
  // The other currencies pricing-api offers this organization (none from older versions).
  const currencies = (options?.currencies ?? []).filter((o) => o.mode !== 'current' && o.mode !== 'unavailable')
  const currencyOption = cur !== accountCurrency ? options?.currency_option : undefined
  const switching = currencyOption?.mode === 'now'
  const askOnly = currencyOption?.mode === 'request' || currencyOption?.mode === 'requested'
  const changeOptions = switching ? { currency: cur } : undefined
  const soldIn = (o: PlanOption & { currencies?: string[] }) => !o.currencies || o.currencies.includes(cur)
  const currentPeriod = options?.period ?? usage.billing.period
  const blocked = changeBlockedText(options?.change, 'plan')
  const saving = Math.max(
    0,
    ...(plans?.plans ?? []).flatMap((p) => p.yearly_saving.filter((s) => s.currency === cur).map((s) => s.saving_pct))
  )
  const priceOf = (o: PlanOption) => {
    const p = plans?.plans.find((x) => x.code === o.plan.code)
    if (!p) {
      if (!o.quote || o.quote.period !== period) return null
      return period === 'year'
        ? { amount: Math.round(o.quote.total / 12), yearly: o.quote.total }
        : { amount: o.quote.total }
    }
    const m = monthly(p.prices, cur, period)
    return m == null
      ? null
      : {
          amount: m,
          yearly:
            period === 'year' ? p.prices.find((x) => x.currency === cur && x.period === 'year')?.amount : undefined,
        }
  }
  // The current plan is selectable on the other billing period (monthly to yearly and back).
  const selectable = (o: PlanOption) => !o.current || period !== currentPeriod
  const contactOnly = (o: PlanOption) =>
    soldIn(o) && (!priceOf(o) || plans?.plans.find((x) => x.code === o.plan.code)?.contact_sales)
  const chosen = options?.results.find((o) => o.plan.code === pick)
  const q = result?.quote
  const timings = q ? timingsOf(q) : []
  // In review, and when a preview confirms (nothing sent, so the quote is not replaced), the picked timing.
  const picked = step === 'review' || (step === 'done' && client.mode === 'preview')
  const when = picked ? at ?? q?.effective_at : q?.effective_at
  const bill = result ? (picked ? billAt(result, at) : result.bill) : undefined
  const recommended = useMemo(
    () =>
      options?.results.find((o) => !o.current && o.quote?.direction === 'upgrade' && o.quote.conflicts.length === 0)
        ?.plan.code,
    [options]
  )

  // The proposal's own change goes through the proposal (its concession); another pick does not.
  const viaProposal = isProposalChange(proposal, pick, period)
  const unsupportedProposal = viaProposal && (!client.quoteProposal || !client.acceptProposal)
  const canConfirm = client.mode === 'live' && !blocked && (viaProposal ? !!client.acceptProposal : !!client.changePlan)
  // With a choice, the customer picks when it applies; a proposal keeps its own time.
  const picksTiming = timings.length > 1 && !viaProposal
  const canApply = !!q && (picksTiming && at ? canApplyAt(q, at) : q.can_apply)
  const timingOptions = picksTiming && at ? { effectiveAt: at } : undefined
  const confirmOptions = changeOptions || timingOptions ? { ...changeOptions, ...timingOptions } : undefined
  async function review() {
    if (!pick || busy || stale || (!viaProposal && !client.quotePlanChange)) return
    if (unsupportedProposal) {
      setError('This proposal cannot be reviewed here. Contact Qovery for help.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const r =
        viaProposal && proposal
          ? await client.quoteProposal!(organizationId, proposal.id)
          : await client.quotePlanChange!(organizationId, pick, period, changeOptions)
      setResult(r)
      setAt(timingsOf(r.quote)[0])
      setKey(newIdempotencyKey())
      setStep(
        r.quote.total > 0 && options?.payment_method_on_file === false && r.quote.direction !== 'same'
          ? 'card'
          : 'review'
      )
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }
  async function addCard() {
    setError('')
    try {
      await openPaymentMethodPage(client, organizationId)
    } catch (e) {
      setError(errorText(e))
    }
  }
  async function cardAdded() {
    const n = ++loads.current
    setBusy(true)
    setError('')
    try {
      const o = await client.planOptions!(organizationId, currency)
      if (n === loads.current) {
        setOptions(o)
        // pricing-api counts an organization paying by bank transfer as having a payment method.
        if (o.payment_method_on_file === false)
          setError(
            wire === 'accepted'
              ? 'Your bank transfer is not active on your billing account yet. Try again in a minute, or contact us.'
              : 'No payment method yet. Add one on the page that opened, then try again.'
          )
        else setStep('review')
      }
    } catch (e) {
      if (n === loads.current) setError(errorText(e))
    }
    setBusy(false)
  }
  // Already billed: the switch is asked of Qovery, apart from any plan change.
  async function askCurrency() {
    if (busy || !client.changeBillingCurrency || client.mode === 'preview') return
    setBusy(true)
    setError('')
    try {
      await client.changeBillingCurrency(organizationId, cur)
      setAsked(true)
      load()
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }
  async function confirm() {
    if (busy || !pick || !canApply || unsupportedProposal) return
    if (client.mode === 'preview') {
      setStep('done')
      return
    }
    if (!canConfirm) return
    setBusy(true)
    setError('')
    try {
      setResult(
        viaProposal && proposal
          ? await client.acceptProposal!(organizationId, proposal.id, key)
          : await client.changePlan!(organizationId, pick, period, key, confirmOptions)
      )
      if (viaProposal && proposal) await hideProposal(queryClient, organizationId, client, proposal.id)
      setStep('done')
      onDone()
    } catch (e) {
      if (e instanceof BillingError && e.code === 'PAYMENT_METHOD_REQUIRED') setStep('card')
      setError(errorText(e))
    }
    setBusy(false)
  }

  const title =
    step === 'choose'
      ? 'Change plan'
      : step === 'card'
        ? wire === 'accepted'
          ? 'Pay by bank transfer'
          : 'Add a payment method'
        : step === 'review'
          ? `${q ? changeKind(q, currentPeriod) : 'Review'}: ${chosen?.plan.name ?? ''}`
          : 'Done'
  return (
    <Modal
      externalOpen
      setExternalOpen={(o) => {
        if (!o && !busy) onClose()
      }}
      width="min(760px, calc(100vw - 24px))"
      buttonClose={false}
      dismissible={!busy}
    >
      <div className="flex max-h-[75vh] flex-col text-sm">
        <div className="flex items-start gap-3 border-b border-neutral px-5 py-4">
          <div className="min-w-0 flex-1">
            <Dialog.Title asChild>
              <Heading level={2} className="break-words pr-8">
                {title}
              </Heading>
            </Dialog.Title>
            <p className="mt-1 text-sm text-neutral-subtle">
              {step === 'choose' &&
                `You are on ${usage.plan.name}, billed ${currentPeriod === 'year' ? 'yearly' : 'monthly'}.`}
              {step === 'card' &&
                match(wire)
                  .with('accepted', () => 'You pay by bank transfer: continue to review and confirm the change.')
                  .with(
                    'open',
                    () => 'Your bank transfer request is waiting for Qovery. To change the plan now, add a card.'
                  )
                  .with('form', () => 'Pay the new plan by card, or ask Qovery to let you pay by bank transfer.')
                  .otherwise(() => 'The new plan is paid by card. Add one, then come back here.')}
              {step === 'review' && 'Check what changes and what you pay before you confirm.'}
            </p>
          </div>
          <Button
            type="button"
            aria-label="Close"
            iconOnly
            size="md"
            variant="plain"
            color="neutral"
            disabled={busy}
            onClick={onClose}
          >
            <Icon iconName="xmark" iconStyle="solid" />
          </Button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
          {client.mode === 'preview' && step !== 'done' && (
            <Callout.Root color="sky">
              <Callout.Text>Preview: quotes are real, nothing is applied.</Callout.Text>
            </Callout.Root>
          )}
          {blocked && step !== 'done' && (
            <Callout.Root color="neutral">
              <Callout.Icon>
                <Icon iconName="circle-info" iconStyle="regular" />
              </Callout.Icon>
              <Callout.Text>
                <Callout.TextHeading>{blocked.title}</Callout.TextHeading>
                {blocked.body}
              </Callout.Text>
            </Callout.Root>
          )}

          {step === 'choose' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <CompactSelect
                    ariaLabel="Billing period"
                    value={period}
                    disabled={busy}
                    onChange={(v) => {
                      if (busy) return
                      setPeriod(v as Period)
                      setPick(undefined)
                    }}
                    options={[
                      { value: 'month', label: 'Monthly' },
                      { value: 'year', label: saving ? `Yearly (save ${Math.round(saving)}%)` : 'Yearly' },
                    ]}
                  />
                  {currencies.length > 0 && !proposal && (
                    <CompactSelect
                      ariaLabel="Currency"
                      // The choice, even while its prices load (cur follows the answer).
                      value={currency ?? accountCurrency}
                      disabled={busy}
                      onChange={(v) => {
                        if (busy) return
                        setCurrency(v === accountCurrency ? undefined : v)
                        setPick(undefined)
                        setAsked(false)
                      }}
                      options={[
                        accountCurrency,
                        ...currencies.map((o) => o.currency).filter((c) => c !== accountCurrency),
                      ].map((c) => ({ value: c, label: c }))}
                    />
                  )}
                </div>
                {options?.scheduled_change && (
                  <span className="text-sm text-neutral-subtle">
                    {options.scheduled_change.name} is planned from {date(options.scheduled_change.effective_on)}
                  </span>
                )}
              </div>
              {currencyOption && !stale && (
                <p className="text-sm text-neutral-subtle" data-testid="currency-note">
                  {asked
                    ? `Switch to ${cur} requested: we'll confirm it before your renewal.`
                    : pickerCurrencyNote(currencyOption)}
                </p>
              )}
              {(!options || stale) && !error && <div className="text-sm text-neutral-subtle">Loading plans…</div>}
              <RadioGroup.Root
                className="flex flex-col gap-2"
                value={pick ?? ''}
                disabled={busy || stale}
                onValueChange={setPick}
              >
                {options?.results.map((o) => {
                  const price = priceOf(o)
                  const sales = contactOnly(o)
                  const disabled = !selectable(o) || !!sales || !soldIn(o)
                  return (
                    <label
                      key={o.plan.code}
                      htmlFor={`plan-${o.plan.code}`}
                      className={`flex items-start gap-3 rounded border p-4 transition-colors ${disabled ? 'cursor-default' : 'cursor-pointer hover:bg-surface-neutral-subtle'} ${pick === o.plan.code ? 'border-brand-strong bg-surface-neutral' : 'border-neutral'}`}
                    >
                      <RadioGroup.Item
                        id={`plan-${o.plan.code}`}
                        value={o.plan.code}
                        disabled={disabled}
                        className="mt-0.5"
                      />
                      {/* On a phone the price goes under the plan, so the badges keep the full width */}
                      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-neutral">{o.plan.name}</span>
                            {o.current && (
                              <Badge className="font-medium" color="neutral" variant="surface" size="sm">
                                {period === currentPeriod
                                  ? 'Current plan'
                                  : `Current plan, billed ${currentPeriod === 'year' ? 'yearly' : 'monthly'}`}
                              </Badge>
                            )}
                            {recommended === o.plan.code && (
                              <Badge className="font-medium" color="brand" variant="surface" size="sm">
                                Recommended
                              </Badge>
                            )}
                            {optionTiming(o.quote) === 'renewal' && (
                              <Badge className="font-medium" color="neutral" variant="surface" size="sm">
                                From your renewal
                              </Badge>
                            )}
                            {optionTiming(o.quote) === 'choice' && (
                              <Badge className="font-medium" color="neutral" variant="surface" size="sm">
                                Now or at your renewal
                              </Badge>
                            )}
                          </div>
                          <div className="text-sm text-neutral-subtle">
                            {o.highlights.map((h) => `${valueText(h.value)} ${h.sku.split('.')[0]}`).join(' · ')}
                          </div>
                          {o.quote && o.quote.conflicts.length > 0 && (
                            <div className="mt-1 text-sm text-warning">
                              {o.quote.conflicts.length} limit{o.quote.conflicts.length > 1 ? 's' : ''} above this plan
                              today
                            </div>
                          )}
                        </div>
                        <div className="whitespace-nowrap text-sm text-neutral sm:text-right">
                          {!soldIn(o) ? (
                            <span className="text-neutral-subtle">Not available in {cur} yet</span>
                          ) : sales ? (
                            onContactSales ? (
                              <button type="button" className="text-brand hover:underline" onClick={onContactSales}>
                                Talk to sales
                              </button>
                            ) : (
                              'On request'
                            )
                          ) : (
                            price && (
                              <>
                                {money(price.amount, cur)}
                                <span className="text-sm text-neutral-subtle"> / month</span>
                                {price.yearly != null && (
                                  <div className="text-sm text-neutral-subtle">
                                    {money(price.yearly, cur)} billed yearly
                                  </div>
                                )}
                              </>
                            )
                          )}
                        </div>
                      </div>
                    </label>
                  )
                })}
              </RadioGroup.Root>
            </>
          )}

          {step === 'card' && wire === 'accepted' && (
            <div>
              <Button size="md" loading={busy} onClick={cardAdded}>
                Continue
              </Button>
            </div>
          )}
          {step === 'card' && wire !== 'accepted' && (
            <div className="flex flex-col gap-3 text-sm text-neutral">
              <p>
                Your card is saved on Chargebee's secure page, never by Qovery. It opens in a new tab: add the card
                there, then come back to finish the change.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="md" onClick={addCard}>
                  <Icon iconName="credit-card" iconStyle="regular" />
                  Add a payment method
                </Button>
                <Button size="md" variant="outline" color="neutral" loading={busy} onClick={cardAdded}>
                  I added it, continue
                </Button>
              </div>
              {canAskWire && wire === 'none' && (
                <div>
                  <Button size="md" variant="plain" color="neutral" onClick={() => setWireForm(true)}>
                    <Icon iconName="building-columns" iconStyle="regular" />
                    Pay by bank transfer instead
                  </Button>
                </div>
              )}
              {wire === 'form' && (
                <div className="flex flex-col gap-3 rounded border border-neutral p-4">
                  <p className="text-neutral-subtle">
                    Ask Qovery to invoice you and let you pay by bank transfer. Once accepted, you can confirm this
                    change without a card.
                  </p>
                  {/* The form writes pricing-api's answer into the query cache: open or accepted follows from it. */}
                  <WireTransferRequestForm
                    organizationId={organizationId}
                    client={client}
                    onSent={() => setWireForm(false)}
                    onCancel={() => setWireForm(false)}
                  />
                </div>
              )}
              {wire === 'open' && (
                <Callout.Root color="sky">
                  <Callout.Text>
                    <Callout.TextHeading>Request sent</Callout.TextHeading>
                    Qovery emails your billing contacts the bank details once it is accepted. Then come back to confirm
                    this change without a card.
                  </Callout.Text>
                </Callout.Root>
              )}
            </div>
          )}

          {step === 'review' && q && (
            <div className="flex flex-col gap-4">
              {viaProposal && proposal && <ProposalNote proposal={proposal} />}
              {q.direction === 'same' ? (
                <p className="text-sm text-neutral">{q.message}</p>
              ) : (
                <>
                  {picksTiming && (
                    <div className="flex flex-col gap-2">
                      <span className="text-sm font-medium text-neutral">When it applies</span>
                      <RadioGroup.Root
                        className="flex flex-col gap-2"
                        value={at ?? ''}
                        disabled={busy}
                        onValueChange={(v) => {
                          if (v === at) return
                          setAt(v as EffectiveAt)
                          setKey(newIdempotencyKey())
                        }}
                      >
                        {timings.map((t) => {
                          const b = billAt(result ?? {}, t)
                          const ok = canApplyAt(q, t)
                          return (
                            <label
                              key={t}
                              htmlFor={`when-${t}`}
                              className={`flex items-start gap-3 rounded border p-4 transition-colors ${ok ? 'cursor-pointer hover:bg-surface-neutral-subtle' : 'cursor-default'} ${at === t ? 'border-brand-strong bg-surface-neutral' : 'border-neutral'}`}
                            >
                              <RadioGroup.Item id={`when-${t}`} value={t} disabled={!ok} className="mt-0.5" />
                              <div className="min-w-0 flex-1 text-sm">
                                <div className="font-medium text-neutral">
                                  {t === 'now'
                                    ? 'Apply now'
                                    : `At renewal on ${date(b?.effective_on ?? options?.term_end ?? usage.billing.term_end)}`}
                                </div>
                                <div className="text-neutral-subtle">
                                  {t === 'term_end'
                                    ? 'Nothing is charged today. You keep your current plan until then.'
                                    : !ok
                                      ? 'Sort out the limits below first.'
                                      : b && b.due_today > 0
                                        ? `${money(b.due_today, b.currency)} charged today, prorated for the rest of your term. New limits apply at once.`
                                        : 'Nothing to pay today. New limits apply at once.'}
                                </div>
                              </div>
                            </label>
                          )
                        })}
                      </RadioGroup.Root>
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Fact label="What changes" hint={`Billed ${q.period === 'year' ? 'yearly' : 'monthly'}`}>
                      {usage.plan.name} → {chosen?.plan.name}
                    </Fact>
                    <Fact
                      label="Takes effect"
                      hint={
                        when === 'now'
                          ? 'New limits apply at once'
                          : timings.length === 1
                            ? 'Plan changes apply at your renewal. You keep your current plan until then'
                            : 'You keep your current plan until then'
                      }
                    >
                      {when === 'now'
                        ? 'Today'
                        : date(bill?.effective_on ?? options?.term_end ?? usage.billing.term_end)}
                    </Fact>
                    <Fact
                      label="Today"
                      hint={
                        bill && bill.charge_today > 0 ? (
                          <>
                            {money(bill.charge_today, q.currency)} for {chosen?.plan.name}{' '}
                            {q.period === currentPeriod
                              ? `until ${date(bill.next_invoice_on)}`
                              : `for the first ${q.period}`}
                            , less {money(bill.credit_today, q.currency)} unused on {usage.plan.name}
                            {bill.credit_left > 0
                              ? `. ${money(bill.credit_left, q.currency)} stays as credit for your next invoices`
                              : ''}
                          </>
                        ) : (
                          'Nothing is charged today'
                        )
                      }
                    >
                      {bill ? money(bill.due_today, q.currency) : '—'}
                    </Fact>
                    <Fact
                      label="Next invoice"
                      hint={bill ? `On ${date(bill.next_invoice_on)}, then every ${q.period}` : undefined}
                    >
                      {money(bill?.next_invoice ?? q.total, q.currency)}
                      <span className="text-sm font-normal text-neutral-subtle"> / {q.period}</span>
                    </Fact>
                  </div>
                  {result?.concession && (
                    <p className="text-sm text-positive">
                      {result.concession.label}: {money(result.concession.amount, q.currency)} less per {q.period},
                      already taken off above.
                    </p>
                  )}
                  {result?.discount && (
                    <p className="text-sm text-positive">
                      {result.discount.label}: {result.discount.percent}% off,{' '}
                      {money(result.discount.amount, q.currency)} less per {q.period}.
                    </p>
                  )}
                  {q.auto_addons.length > 0 && (
                    <div className="rounded border border-neutral p-4 text-sm">
                      <div className="mb-1 font-medium text-neutral">Added to keep what you use today</div>
                      {q.auto_addons.map((a) => (
                        <div key={a.code} className="flex justify-between text-neutral-subtle">
                          <span>
                            {a.quantity} × {a.name}
                          </span>
                          <span>
                            {money(a.amount, q.currency)} / {q.period}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {q.kept_addons.length > 0 && (
                    <div className="text-sm text-neutral-subtle">
                      Kept: {q.kept_addons.map((a) => `${a.quantity} × ${a.name}`).join(', ')}
                    </div>
                  )}
                  {q.projected_overage > 0 && (
                    <div className="text-sm text-neutral-subtle">
                      At today's usage, about {money(q.projected_overage, q.currency)} per {q.period} would be billed
                      above the plan.
                    </div>
                  )}
                  {q.conflicts.length > 0 && (
                    <Callout.Root color="yellow">
                      <Callout.Text>
                        <Callout.TextHeading>Before the switch</Callout.TextHeading>
                        {q.conflicts.map((c) => (
                          <div key={c.sku}>{c.fix}</div>
                        ))}
                      </Callout.Text>
                    </Callout.Root>
                  )}
                  {q.message && <p className="text-sm text-neutral-subtle">{q.message}</p>}
                  <p className="text-sm text-neutral-subtle">
                    Amounts are estimates before tax: Chargebee computes the exact invoice.
                  </p>
                </>
              )}
            </div>
          )}

          {step === 'done' && q && (
            <Callout.Root color={result?.applied ? 'green' : 'sky'}>
              <Callout.Text>
                <Callout.TextHeading>
                  {!result?.applied
                    ? 'Preview: this is what the customer would get'
                    : q.direction === 'same'
                      ? `You keep ${usage.plan.name}`
                      : when === 'now'
                        ? `You are now on ${chosen?.plan.name}`
                        : `${chosen?.plan.name} starts on ${date(bill?.effective_on ?? options?.term_end ?? usage.billing.term_end)}`}
                </Callout.TextHeading>
                {!result?.applied
                  ? `${money(q.total, q.currency)} per ${q.period}, ${when === 'now' ? 'from today' : 'at the end of the term'}. Nothing was changed.`
                  : q.direction === 'same'
                    ? 'The change planned for the renewal is cancelled.'
                    : when === 'now'
                      ? `Your new limits apply right away. The billing roles get an email.${switching ? ` You are billed in ${cur} from now on.` : ''}`
                      : 'Until then nothing changes. You can keep your current plan from the usage page.'}
              </Callout.Text>
            </Callout.Root>
          )}
          {error && (
            <Callout.Root color="red">
              <Callout.Text>{error}</Callout.Text>
            </Callout.Root>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-3 border-t border-neutral px-5 py-4">
          {step === 'choose' && (
            <>
              {blocked?.contact && onContactSales && (
                <Button size="lg" variant="outline" color="neutral" onClick={onContactSales}>
                  Contact us
                </Button>
              )}
              {askOnly ? (
                <Button
                  size="lg"
                  disabled={
                    busy ||
                    stale ||
                    asked ||
                    currencyOption?.mode === 'requested' ||
                    !client.changeBillingCurrency ||
                    client.mode === 'preview'
                  }
                  loading={busy}
                  onClick={askCurrency}
                >
                  {asked || currencyOption?.mode === 'requested' ? `${cur} requested` : `Ask to be billed in ${cur}`}
                </Button>
              ) : (
                <Button size="lg" disabled={!pick || busy || stale} loading={busy} onClick={review}>
                  Review
                </Button>
              )}
            </>
          )}
          {step === 'card' && (
            <Button
              size="lg"
              variant="plain"
              color="neutral"
              onClick={() => {
                // Leaving the card step closes the request form: it opens again only when asked.
                setWireForm(false)
                setStep('choose')
              }}
            >
              Back
            </Button>
          )}
          {step === 'review' && (
            <>
              <Button size="lg" variant="plain" color="neutral" onClick={() => setStep('choose')}>
                Back
              </Button>
              {blocked?.contact && onContactSales ? (
                <Button size="lg" onClick={onContactSales}>
                  Contact us
                </Button>
              ) : (
                <Button
                  size="lg"
                  loading={busy}
                  disabled={busy || !canApply || !(canConfirm || client.mode === 'preview')}
                  onClick={confirm}
                >
                  {q?.direction === 'same'
                    ? 'Keep my current plan'
                    : when === 'now'
                      ? bill && bill.due_today > 0
                        ? `Confirm and pay ${money(bill.due_today, bill.currency)}`
                        : 'Confirm'
                      : 'Schedule the change'}
                </Button>
              )}
            </>
          )}
          {step === 'done' && (
            <Button size="lg" onClick={onClose}>
              Close
            </Button>
          )}
        </div>
      </div>
    </Modal>
  )
}
