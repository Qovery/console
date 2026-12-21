/*
 * The console's billing settings, from pricing-api's customer API (billing roles only), one card
 * per subject with its own action, like Vercel's billing settings:
 *  - Payment method: the card on file, "Update payment method" (Chargebee's own page: the card
 *    never reaches Qovery), and paying through AWS Marketplace or by bank transfer as the alternatives.
 *  - Billing information: what invoices carry and where they are sent, and the currency they are
 *    in (USD or EUR) when pricing-api offers the choice.
 *  - Billing contacts: who else receives the invoices, when Chargebee has some.
 *  - Promo code: the offer running, or the field to redeem a code (promo-code.tsx). An organization
 *    with no billing account yet sees only this card: a free offer creates its account.
 *
 *   <BillingSettingsPage organizationId={id} client={client} />
 */
import type { AwsMarketplace, BillingInfo, PaymentMethods } from 'qovery-pricing-typescript-axios'
import { useCallback, useEffect, useRef, useState } from 'react'
import { match } from 'ts-pattern'
import { BillingError, type BillingInfoWithCurrency, type PricingClient } from '@qovery/shared/billing/data-access'
import { Badge, Button, Callout, Icon, InputSelect, InputText, InputTextArea } from '@qovery/shared/ui'
import { BillingAlerts } from './billing-alerts'
import { useWireTransfer } from './hooks/use-wire-transfer/use-wire-transfer'
import { EmptyState } from './invoices-page'
import {
  type Access,
  BillingAccessError,
  BillingRolesOnly,
  CardSkeleton,
  DisabledActionTooltip,
  SectionCard,
  errorText,
  isBillingAccess,
  notifySuccess,
  openExternal,
  useAccess,
} from './parts'
import { PromotionCard } from './promo-code'
import {
  cardState,
  emptyBillingInfo,
  normalizeBillingInfo,
  paymentMethodLabel,
  validAwsAccountId,
  validOfferURL,
  validateBillingInfo,
} from './utils/billing-settings-rules'
import {
  currencyHint,
  currencySavedText,
  hasCurrencyChoice,
  suggestedCurrency,
  unavailableText,
} from './utils/currency-rules'
import { localDate } from './utils/format'
import { INTERNAL_NOTHING_BILLED } from './utils/subscription-rules'
import { WireTransferCard } from './wire-transfer'

export interface BillingSettingsPageProps {
  organizationId: string
  client: PricingClient
  /** The person's access when the host knows it; otherwise read from the usage API. */
  access?: Access
  /** Where Chargebee sends the person back after changing the card (a console URL); default: this page. */
  returnUrl?: string
  /** Shows <BillingAlerts> (an overdue invoice, a card that expires) at the top of the page (default). Hosts that place alerts themselves pass false. */
  alerts?: boolean
  /** Where the alerts' buttons go. */
  onNavigate?: (to: 'invoices' | 'billing') => void
  /** The person can read billing but not change it (a Qovery admin): no promo code field. */
  readOnly?: boolean
}

export function BillingSettingsPage({
  organizationId,
  client,
  access: given,
  returnUrl,
  alerts = true,
  onNavigate,
  readOnly,
}: BillingSettingsPageProps) {
  const { access, error: accessError, notLinked, retry: retryAccess } = useAccess(client, organizationId, given)
  if (notLinked && !readOnly && client.previewPromoCode && client.redeemPromoCode)
    return (
      <div className="flex flex-col gap-6">
        <p className="rounded border border-neutral bg-surface-neutral px-5 py-4 text-sm text-neutral-subtle">
          Billing is not set up for this organization yet. Got a promo code from Qovery? Redeem it below.
        </p>
        <PromotionCard organizationId={organizationId} client={client} notLinked />
      </div>
    )
  if (accessError && !isBillingAccess(access)) return <BillingAccessError error={accessError} onRetry={retryAccess} />
  if (!access)
    return (
      <div className="rounded border border-neutral bg-surface-neutral p-5">
        <CardSkeleton lines={4} />
      </div>
    )
  if (!isBillingAccess(access) || !client.paymentMethods) return <BillingRolesOnly />
  return (
    <div className="flex flex-col gap-6">
      {accessError && <BillingAccessError error={accessError} onRetry={retryAccess} refreshing />}
      <BillingSettings
        key={organizationId}
        {...{ organizationId, client, access, returnUrl, alerts, onNavigate, readOnly }}
      />
    </div>
  )
}

function BillingSettings({
  organizationId,
  client,
  access,
  returnUrl,
  alerts,
  onNavigate,
  readOnly,
}: BillingSettingsPageProps) {
  const { pm, paymentError, setPaymentError, loadPaymentMethods } = usePaymentMethods(client, organizationId)
  const [aws, setAws] = useState<AwsMarketplace>()
  const [awsError, setAwsError] = useState('')
  const loadAws = useCallback(() => {
    setAwsError('')
    client
      .awsMarketplace?.(organizationId)
      .then(setAws)
      .catch((e) => setAwsError(errorText(e)))
  }, [client, organizationId])
  useEffect(loadAws, [loadAws])
  const onAws = aws?.billing_channel === 'aws_marketplace' || aws?.request?.status === 'accepted'
  // Undefined while the status loads or when it failed: the payment method card then says nothing either way.
  const { paysByWire: onWireTransfer } = useWireTransfer({ organizationId, client })
  // One of Qovery's own organizations: no card, no billing information, nothing to pay.
  if (aws?.billing_channel === 'internal')
    return (
      <EmptyState
        title={INTERNAL_NOTHING_BILLED}
        body="This organization is one of Qovery's own: there is no payment method or billing information to manage."
      />
    )
  return (
    <div className="flex flex-col gap-8">
      {alerts && (
        <BillingAlerts
          organizationId={organizationId}
          client={client}
          access={access}
          onNavigate={onNavigate}
          paymentMethods={{ data: pm }}
        />
      )}
      <PromotionCard organizationId={organizationId} client={client} readOnly={readOnly} />
      <PaymentMethodCard
        {...{
          organizationId,
          client,
          onAws,
          onWireTransfer,
          returnUrl,
          pm,
          paymentError,
          setPaymentError,
          loadPaymentMethods,
        }}
      />
      {client.awsMarketplace && (
        <AwsMarketplaceCard
          {...{ organizationId, client, aws, onChange: setAws, onAws, loadError: awsError, onRetry: loadAws }}
        />
      )}
      {client.wireTransfer && !onAws && <WireTransferCard organizationId={organizationId} client={client} />}
      {client.billingInfo && <BillingInfoCard organizationId={organizationId} client={client} />}
    </div>
  )
}

// ------------------------------------------------------------------ payment method

function usePaymentMethods(client: PricingClient, organizationId: string) {
  const [pm, setPm] = useState<PaymentMethods>()
  const [paymentError, setPaymentError] = useState('')
  const loadPaymentMethods = useCallback(() => {
    client.paymentMethods!(organizationId)
      .then((x) => {
        setPm(x)
        setPaymentError('')
      })
      .catch((e) => {
        setPaymentError(
          e instanceof BillingError && e.code === 'INTERNAL_ACCOUNT'
            ? `${INTERNAL_NOTHING_BILLED}.`
            : e instanceof BillingError && e.code === 'BILLING_NOT_LINKED'
              ? 'Billing is not set up for this organization yet.'
              : errorText(e)
        )
      })
  }, [client, organizationId])
  useEffect(loadPaymentMethods, [loadPaymentMethods])
  return { pm, paymentError, setPaymentError, loadPaymentMethods }
}

function PaymentMethodCard({
  organizationId,
  client,
  onAws,
  onWireTransfer,
  returnUrl,
  pm,
  paymentError: error,
  setPaymentError: setError,
  loadPaymentMethods: load,
}: {
  organizationId: string
  client: PricingClient
  onAws: boolean
  /** Pays by bank transfer: Chargebee charges no card for the invoices. Undefined while it is not known. */
  onWireTransfer?: boolean
  returnUrl?: string
} & ReturnType<typeof usePaymentMethods>) {
  const [busy, setBusy] = useState(false)
  const [link, setLink] = useState('')
  const waiting = useRef(false)
  // Back from Chargebee's page (another tab): read the card again.
  useEffect(() => {
    const onFocus = () => {
      if (waiting.current) {
        waiting.current = false
        load()
      }
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [load])

  async function update() {
    setBusy(true)
    setError('')
    setLink('')
    try {
      const s = await client.paymentMethodSession!(organizationId, returnUrl ?? window.location.href)
      if (s.url) {
        waiting.current = true
        setLink(s.url)
        openExternal(s.url)
      }
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }

  if (onAws) {
    return (
      <SectionCard title="Payment method" description="How you pay for Qovery.">
        <p className="text-sm text-neutral">
          You pay through AWS Marketplace. Invoices come from AWS, and card payments do not apply.
        </p>
      </SectionCard>
    )
  }
  const actions = pm?.actions_available ?? false
  const secure = "You change it on Chargebee's secure page: card details never reach Qovery."
  const copy = match(onWireTransfer)
    .with(true, () => ({
      description: `You pay by bank transfer, so this card is not charged for your invoices. ${secure}`,
      add: 'Add a card (optional)',
      empty: 'No card on file. None is needed while you pay by bank transfer.',
    }))
    .with(false, () => ({
      description: `The card Chargebee charges for your invoices. ${secure}`,
      add: 'Add a payment method',
      empty: 'No payment method on file. Add a card so invoices are paid automatically.',
    }))
    .with(undefined, () => ({
      description: `Your card on file with Chargebee. ${secure}`,
      add: 'Add a payment method',
      empty: 'No payment method on file.',
    }))
    .exhaustive()
  return (
    <SectionCard
      title="Payment method"
      description={copy.description}
      footer={
        <>
          {link && (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full text-sm text-brand hover:underline"
            >
              The page did not open? Open it here
            </a>
          )}
          <DisabledActionTooltip
            reason={pm && !actions ? 'Payment method changes are not available for this billing account.' : undefined}
          >
            <Button
              size="md"
              variant="outline"
              color="neutral"
              loading={busy}
              disabled={!pm || !actions}
              onClick={update}
            >
              {pm && pm.payment_methods.length === 0 ? copy.add : 'Update payment method'}
            </Button>
          </DisabledActionTooltip>
        </>
      }
    >
      {!pm && !error && <CardSkeleton lines={2} />}
      {error && (
        <p role="alert" className="text-sm text-negative">
          {error}
        </p>
      )}
      {pm && pm.payment_methods.length === 0 && <p className="text-sm text-neutral-subtle">{copy.empty}</p>}
      {pm && pm.payment_methods.length > 0 && (
        <ul className="flex flex-col gap-2">
          {pm.payment_methods.map((m, i) => {
            const state = cardState(m)
            return (
              <li
                key={i}
                className="flex flex-wrap items-center gap-3 rounded border border-neutral bg-surface-neutral-component px-4 py-3"
              >
                <Icon
                  iconName={m.type === 'card' ? 'credit-card' : 'building-columns'}
                  iconStyle="regular"
                  className="text-neutral-subtle"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-neutral">{paymentMethodLabel(m)}</div>
                  {m.expiry_month && m.expiry_year ? (
                    <div className="text-sm text-neutral-subtle">
                      Expires {String(m.expiry_month).padStart(2, '0')}/{m.expiry_year}
                    </div>
                  ) : null}
                </div>
                {m.primary && (
                  <Badge className="font-medium" color="neutral" variant="surface" size="sm">
                    Default
                  </Badge>
                )}
                {state === 'expired' && (
                  <Badge className="font-medium" color="red" variant="surface" size="sm">
                    Expired
                  </Badge>
                )}
                {state === 'expiring' && (
                  <Badge className="font-medium" color="yellow" variant="surface" size="sm">
                    Expires soon
                  </Badge>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </SectionCard>
  )
}

// ------------------------------------------------------------------ AWS Marketplace

function AwsMarketplaceCard({
  organizationId,
  client,
  aws,
  onChange,
  onAws,
  loadError,
  onRetry,
}: {
  organizationId: string
  client: PricingClient
  aws?: AwsMarketplace
  onChange: (a: AwsMarketplace) => void
  onAws: boolean
  loadError: string
  onRetry: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [accountId, setAccountId] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState<{ field?: 'aws_account_id' | 'message'; text: string }>()
  const [busy, setBusy] = useState(false)
  const req = aws?.request
  const status = onAws ? 'accepted' : req && req.status !== 'closed' ? req.status : 'none'

  function edit() {
    setAccountId(req && req.status !== 'closed' ? req.aws_account_id : '')
    setMessage(req && req.status !== 'closed' ? req.message : '')
    setError(undefined)
    setEditing(true)
  }
  async function submit() {
    const id = accountId.replace(/[\s-]/g, '')
    if (!validAwsAccountId(id)) return setError({ field: 'aws_account_id', text: 'The AWS account ID is 12 digits.' })
    if (message.length > 1000) return setError({ field: 'message', text: '1000 characters at most.' })
    setBusy(true)
    setError(undefined)
    try {
      onChange(
        await client.requestAwsOffer!(organizationId, { aws_account_id: id, message: message.trim() || undefined })
      )
      setEditing(false)
      notifySuccess(
        client,
        'Request sent',
        'Your Qovery account manager prepares the private offer. It shows here when it is ready.'
      )
    } catch (e) {
      const be = e instanceof BillingError ? e : undefined
      setError({
        field:
          be?.code === 'INVALID_AWS_ACCOUNT_ID'
            ? 'aws_account_id'
            : be?.code === 'MESSAGE_TOO_LONG'
              ? 'message'
              : undefined,
        text:
          be?.code === 'TOO_MANY_REQUESTS'
            ? 'Too many requests today. Try again tomorrow, or contact your account manager.'
            : errorText(e),
      })
    }
    setBusy(false)
  }

  const form = (
    <div className="flex flex-col gap-3">
      <InputText
        name="aws_account_id"
        label="AWS account ID"
        value={accountId}
        onChange={(e) => setAccountId(e.target.value)}
        hint="The 12-digit ID of the AWS account that will accept the offer."
        error={error?.field === 'aws_account_id' ? error.text : undefined}
      />
      <InputTextArea
        name="aws_message"
        label="Message (optional)"
        value={message}
        onChange={(e) => setMessage(e.currentTarget.value)}
        hint="Anything your account manager should know: the plan, the term, a deadline."
        error={error?.field === 'message' ? error.text : undefined}
      />
      {error && !error.field && (
        <p role="alert" className="text-sm text-negative">
          {error.text}
        </p>
      )}
    </div>
  )
  const footer = !aws ? undefined : editing ? (
    <>
      <Button size="md" variant="plain" color="neutral" onClick={() => setEditing(false)}>
        Cancel
      </Button>
      <Button size="md" variant="outline" color="neutral" loading={busy} onClick={submit}>
        {status === 'none' ? 'Request a private offer' : 'Save request'}
      </Button>
    </>
  ) : status === 'none' ? (
    <Button size="md" variant="outline" color="neutral" onClick={edit}>
      Request a private offer
    </Button>
  ) : status === 'open' || status === 'offer_sent' ? (
    <Button size="md" variant="outline" color="neutral" onClick={edit}>
      Edit request
    </Button>
  ) : undefined

  return (
    <SectionCard
      title="Pay through AWS Marketplace"
      description="Use your AWS commitment to pay for Qovery: we send you a private offer, you accept it in AWS, and AWS bills you."
      footer={footer}
    >
      {!aws && !loadError && <CardSkeleton lines={2} />}
      {loadError && (
        <Callout.Root color="red">
          <Callout.Text>
            <Callout.TextHeading>AWS Marketplace status could not be loaded</Callout.TextHeading>
            {loadError}
          </Callout.Text>
          <Button size="sm" variant="outline" color="neutral" onClick={onRetry}>
            Retry
          </Button>
        </Callout.Root>
      )}
      {aws && !editing && status === 'open' && req && (
        <p className="text-sm text-neutral">
          Requested on {localDate(req.requested_at)} for AWS account <span>{req.aws_account_id}</span>. Your account
          manager is preparing the offer.
        </p>
      )}
      {aws && !editing && status === 'offer_sent' && (
        <div className="flex flex-col gap-2 text-sm">
          <div className="font-medium text-neutral">Your private offer is ready</div>
          {aws.offer?.note && <p className="text-neutral-subtle">{aws.offer.note}</p>}
          {aws.offer?.expires_at && (
            <p className="text-neutral-subtle">Accept it before {localDate(aws.offer.expires_at)}.</p>
          )}
          {validOfferURL(aws.offer?.url) ? (
            <a
              href={aws.offer!.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
            >
              Review and accept in AWS
              <Icon iconName="arrow-up-right-from-square" iconStyle="regular" />
            </a>
          ) : (
            <p className="text-neutral-subtle">Your account manager sends you the link to the offer.</p>
          )}
        </div>
      )}
      {aws && status === 'accepted' && (
        <p className="text-sm text-neutral">
          You pay through AWS Marketplace; invoices come from AWS. Contact your account manager to change the offer.
        </p>
      )}
      {editing && form}
    </SectionCard>
  )
}

// ------------------------------------------------------------------ billing information

type Field = keyof BillingInfo
const FIELDS: { k: Field; label: string; hint?: string; wide?: boolean; type?: 'email' }[] = [
  { k: 'company', label: 'Company name', hint: 'The legal name printed on invoices.', wide: true },
  {
    k: 'email',
    label: 'Billing email',
    hint: 'Invoices and receipts are sent to this address.',
    wide: true,
    type: 'email',
  },
  { k: 'first_name', label: 'First name', hint: 'The billing contact.' },
  { k: 'last_name', label: 'Last name' },
  { k: 'line1', label: 'Address', wide: true },
  { k: 'line2', label: 'Address line 2 (optional)', wide: true },
  { k: 'city', label: 'City' },
  { k: 'zip', label: 'Postal code' },
  { k: 'state', label: 'State or region (optional)' },
  { k: 'country', label: 'Country', hint: 'Two-letter code, e.g. FR, DE or US.' },
  {
    k: 'vat_number',
    label: 'VAT or tax ID (optional)',
    hint: 'With the country prefix, e.g. FR12345678901. Checked by our billing system.',
    wide: true,
  },
]

function BillingInfoCard({ organizationId, client }: { organizationId: string; client: PricingClient }) {
  const [saved, setSaved] = useState<BillingInfoWithCurrency>()
  const [form, setForm] = useState<BillingInfo>(emptyBillingInfo)
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // The billing currency, shown when pricing-api sends it (older versions do not).
  const [currency, setCurrency] = useState('')
  const [currencyPicked, setCurrencyPicked] = useState(false)
  const [currencyError, setCurrencyError] = useState('')
  const take = (v: BillingInfoWithCurrency) => {
    setSaved(v)
    setForm(FIELDS.reduce((b, f) => ({ ...b, [f.k]: v[f.k] ?? '' }), { ...emptyBillingInfo }))
    setCurrency(suggestedCurrency(v.billing_currency, v.country ?? '') ?? v.currency ?? '')
    setCurrencyPicked(false)
    setCurrencyError('')
  }
  useEffect(() => {
    client.billingInfo!(organizationId)
      .then(take)
      .catch((e) =>
        setError(
          e instanceof BillingError && e.code === 'INTERNAL_ACCOUNT'
            ? `${INTERNAL_NOTHING_BILLED}.`
            : e instanceof BillingError && e.code === 'BILLING_NOT_LINKED'
              ? 'Billing is not set up for this organization yet.'
              : errorText(e)
        )
      )
  }, [client, organizationId])

  const view = saved?.billing_currency
  const showCurrency = !!saved?.currency && !!view && (hasCurrencyChoice(view) || !!view.request)
  const currencyChanged = showCurrency && currency !== saved?.currency
  const suggested = !currencyPicked && currencyChanged && currency === suggestedCurrency(view, form.country)
  const dirty = !!saved && (FIELDS.some((f) => (saved[f.k] ?? '') !== form[f.k]) || currencyChanged)
  const actions = saved?.actions_available ?? false
  const set = (k: Field, v: string) => {
    const next = { ...form, [k]: v }
    setForm(next)
    if (touched[k]) setErrors((e) => ({ ...e, [k]: validateBillingInfo(next)[k] }))
    // A suggestion follows the country until the customer picks a currency themselves.
    if (k === 'country' && saved && !currencyPicked) {
      setCurrency(suggestedCurrency(saved.billing_currency, v) ?? saved.currency ?? '')
      setCurrencyError('')
    }
  }
  async function save() {
    const all = validateBillingInfo(form)
    setErrors(all)
    setTouched(FIELDS.reduce((t, f) => ({ ...t, [f.k]: true }), {}))
    if (Object.keys(all).length) return
    setBusy(true)
    setError('')
    setCurrencyError('')
    try {
      const v = await client.saveBillingInfo!(organizationId, {
        ...normalizeBillingInfo(form),
        ...(currencyChanged ? { currency } : {}),
      })
      take(v)
      // What was saved, not a new suggestion: a later save must not switch the currency unasked.
      setCurrency(v.currency ?? '')
      notifySuccess(
        client,
        'Billing information saved',
        v.currency_change ? currencySavedText(v.currency_change) : 'Your next invoices use it.'
      )
    } catch (e) {
      const be = e instanceof BillingError ? e : undefined
      if (be?.field && FIELDS.some((f) => f.k === be.field))
        setErrors((x) => ({ ...x, [be.field as Field]: be.message.replace(/^./, (c) => c.toUpperCase()) }))
      else if (be?.code === 'CURRENCY_NOT_AVAILABLE' || be?.code === 'CURRENCY_REQUEST_REQUIRED')
        setCurrencyError(
          be.code === 'CURRENCY_NOT_AVAILABLE'
            ? unavailableText({ currency, mode: 'unavailable', code: be.code })
            : 'Your subscription is billed already: we switch the currency at your next renewal.'
        )
      else setError(errorText(e))
    }
    setBusy(false)
  }

  return (
    <>
      <SectionCard
        title="Billing information"
        description="What your invoices carry and where they are sent. Changes apply to the next invoices."
        footer={
          saved && (
            <>
              {dirty && (
                <Button
                  size="md"
                  variant="plain"
                  color="neutral"
                  disabled={busy}
                  onClick={() => {
                    take(saved)
                    setCurrency(saved.currency ?? '')
                    setErrors({})
                    setTouched({})
                  }}
                >
                  Discard
                </Button>
              )}
              <DisabledActionTooltip
                reason={
                  !actions ? 'Billing information changes are not available for this billing account.' : undefined
                }
              >
                <Button size="md" loading={busy} disabled={busy || !dirty || !actions} onClick={save}>
                  Save
                </Button>
              </DisabledActionTooltip>
            </>
          )
        }
      >
        {!saved && !error && <CardSkeleton lines={5} />}
        {error && (
          <p role="alert" className="text-sm text-negative">
            {error}
          </p>
        )}
        {saved && (
          <form
            className="grid grid-cols-1 gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (dirty && actions && !busy) save()
            }}
            noValidate
          >
            {FIELDS.flatMap((f) => [
              <div key={f.k} className={f.wide || (f.k === 'state' && showCurrency) ? 'sm:col-span-2' : ''}>
                <InputText
                  name={`billing_${f.k}`}
                  label={f.label}
                  type={f.type}
                  value={form[f.k]}
                  hint={f.hint}
                  disabled={busy || !actions}
                  autoComplete={f.k === 'email' ? 'email' : f.k === 'company' ? 'organization' : undefined}
                  onChange={(e) => set(f.k, e.target.value)}
                  onBlur={() => {
                    setTouched((t) => ({ ...t, [f.k]: true }))
                    setErrors((x) => ({ ...x, [f.k]: validateBillingInfo(form)[f.k] }))
                  }}
                  error={errors[f.k]}
                />
              </div>,
              // The currency sits next to the country it is suggested from (the state then takes a row).
              ...(f.k === 'country' && showCurrency && view
                ? [
                    <div key="currency">
                      <InputSelect
                        label="Billing currency"
                        value={currency}
                        disabled={busy || !actions}
                        options={view.options.map((o) => ({
                          value: o.currency,
                          label: o.currency,
                          isDisabled: o.mode === 'unavailable',
                          disabledTooltip: o.mode === 'unavailable' ? unavailableText(o) : undefined,
                        }))}
                        onChange={(v) => {
                          setCurrency(v as string)
                          setCurrencyPicked(true)
                          setCurrencyError('')
                        }}
                        hint={currencyHint(view, currency, suggested)}
                        error={currencyError || undefined}
                        dataTestId="billing-currency"
                      />
                    </div>,
                  ]
                : []),
            ])}
          </form>
        )}
      </SectionCard>
      {saved && saved.contacts.length > 0 && (
        <SectionCard
          title="Billing contacts"
          description="They also receive your invoices. Ask your account manager to change this list."
        >
          <ul className="flex flex-col gap-1 text-sm">
            {saved.contacts.map((c) => (
              <li key={c.email} className="text-neutral">
                {c.name ? `${c.name} · ` : ''}
                <span className="text-neutral-subtle">{c.email}</span>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}
    </>
  )
}
