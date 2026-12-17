/*
 * Paying by bank transfer instead of by card (billing roles), from pricing-api: the organization asks,
 * Qovery accepts or declines, and once accepted the bank details show here (they are also emailed to the
 * billing contacts). The request form is shared with the plan change's card step.
 *
 *   <WireTransferCard organizationId={id} client={client} />
 */
import { useQueryClient } from '@tanstack/react-query'
import type { WireTransfer } from 'qovery-pricing-typescript-axios'
import { useState } from 'react'
import { match } from 'ts-pattern'
import { type PricingClient, billing } from '@qovery/shared/billing/data-access'
import { Button, Callout, CopyButton, InputTextArea } from '@qovery/shared/ui'
import { useWireTransfer } from './hooks/use-wire-transfer/use-wire-transfer'
import { CardSkeleton, SectionCard, errorText, notifySuccess } from './parts'
import { localDate } from './utils/format'
import { WIRE_MESSAGE_MAX, wireCanAsk, wireCardState, wireErrorText, wireTermsText } from './utils/wire-transfer-rules'

export interface WireTransferRequestFormProps {
  organizationId: string
  client: PricingClient
  onSent: (view: WireTransfer) => void
  onCancel: () => void
}

/** The optional message and "Send request". The answer is cached for the billing settings card. */
export function WireTransferRequestForm({ organizationId, client, onSent, onCancel }: WireTransferRequestFormProps) {
  const queryClient = useQueryClient()
  const [message, setMessage] = useState('')
  const [error, setError] = useState<{ field?: boolean; text: string }>()
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (!client.requestWireTransfer) return
    const text = message.trim()
    if (text.length > WIRE_MESSAGE_MAX)
      return setError({ field: true, text: `${WIRE_MESSAGE_MAX} characters at most.` })
    setBusy(true)
    setError(undefined)
    try {
      const view = await client.requestWireTransfer(organizationId, text || undefined)
      queryClient.setQueryData(billing.wireTransfer({ client, organizationId }).queryKey, view)
      notifySuccess(client, 'Request sent', 'Qovery reviews it and emails your billing contacts the bank details.')
      onSent(view)
    } catch (e) {
      setError({ text: wireErrorText(e) ?? errorText(e) })
    }
    setBusy(false)
  }

  return (
    <div className="flex flex-col gap-3">
      <InputTextArea
        name="wire_transfer_message"
        label="Message (optional)"
        value={message}
        onChange={(e) => setMessage(e.currentTarget.value)}
        hint="Anything Qovery should know: yearly billing, a purchase order number, who pays the invoices."
        error={error?.field ? error.text : undefined}
      />
      {error && !error.field && (
        <p role="alert" className="text-sm text-negative">
          {error.text}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="md" variant="plain" color="neutral" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" size="md" variant="outline" color="neutral" loading={busy} onClick={submit}>
          Send request
        </Button>
      </div>
    </div>
  )
}

export interface WireTransferCardProps {
  organizationId: string
  client: PricingClient
}

export function WireTransferCard({ organizationId, client }: WireTransferCardProps) {
  const { query } = useWireTransfer({ organizationId, client })
  const [editing, setEditing] = useState(false)
  const view = query.data
  const state = wireCardState(view)
  if (query.data !== undefined && state === 'hidden') return null

  const accepted = state === 'accepted'
  const askLabel =
    editing || !client.requestWireTransfer || !wireCanAsk(view)
      ? undefined
      : match(state)
          .with('declined', () => 'Ask again')
          .otherwise(() => 'Pay by bank transfer instead')
  const footer = askLabel ? (
    <Button size="md" variant="outline" color="neutral" onClick={() => setEditing(true)}>
      {askLabel}
    </Button>
  ) : undefined

  return (
    <SectionCard
      id="bank-transfer"
      title="Pay by bank transfer"
      description={
        accepted
          ? 'You pay your invoices by bank transfer: no card is charged.'
          : 'Pay your invoices by bank transfer instead of by card, for example when you switch to yearly billing. Qovery reviews each request and emails your billing contacts the bank details once it is accepted.'
      }
      footer={footer}
    >
      {query.isLoading && <CardSkeleton lines={2} />}
      {query.isError && (
        <Callout.Root color="red">
          <Callout.Text>
            <Callout.TextHeading>Bank transfer status could not be loaded</Callout.TextHeading>
            {errorText(query.error)}
          </Callout.Text>
          <Button size="sm" variant="outline" color="neutral" onClick={() => query.refetch()}>
            Retry
          </Button>
        </Callout.Root>
      )}
      {view && !editing && state === 'requested' && view.request && (
        <p className="text-sm text-neutral">
          Requested on {localDate(view.request.requested_at)} by {view.request.requested_by}.
        </p>
      )}
      {view && !editing && state === 'declined' && view.request && (
        <Callout.Root color="yellow">
          <Callout.Text>
            <Callout.TextHeading>Qovery declined your request</Callout.TextHeading>
            {view.request.note || 'Contact us to talk about how you pay.'}
          </Callout.Text>
        </Callout.Root>
      )}
      {view && accepted && <BankDetails view={view} />}
      {editing && (
        <WireTransferRequestForm
          organizationId={organizationId}
          client={client}
          onSent={() => setEditing(false)}
          onCancel={() => setEditing(false)}
        />
      )}
    </SectionCard>
  )
}

// pricing-api sends the line about the transfer reference with the bank details. The SDK has no `note`
// field yet: read it here until the SDK is bumped.
type BankDetailsWithNote = NonNullable<WireTransfer['bank_details']> & { note?: string }

function BankDetails({ view }: { view: WireTransfer }) {
  const bank: BankDetailsWithNote | null | undefined = view.bank_details
  if (!bank) {
    return (
      <p className="text-sm text-neutral">
        The bank details were emailed to your billing contacts. Contact us if you cannot find them.
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-neutral">
        Invoices are emailed to your billing contacts. {wireTermsText(bank.net_term_days)} Pay them in {bank.currency}{' '}
        to this account:
      </p>
      <dl className="flex flex-col divide-y divide-neutral rounded border border-neutral">
        {bank.rows.map((row, i) => (
          // Labels come from the server and may repeat (two address lines).
          <div key={`${row.label}-${i}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
            <dt className="w-48 shrink-0 text-neutral-subtle">{row.label}</dt>
            <dd className="flex min-w-0 flex-1 items-center gap-2">
              <span className="min-w-0 flex-1 break-words font-medium text-neutral">{row.value}</span>
              <CopyButton content={row.value} size="xs" iconOnly label={`Copy ${row.label}`} />
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-neutral-subtle">
        {bank.note || 'Put the reference on each transfer so Qovery can match it to the invoice.'} Transfers take a few
        days to arrive.
      </p>
      {view.request?.note && <p className="text-sm text-neutral-subtle">A note from Qovery: {view.request.note}</p>}
    </div>
  )
}
