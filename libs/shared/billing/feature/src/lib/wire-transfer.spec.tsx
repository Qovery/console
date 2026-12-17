import type { WireTransfer } from 'qovery-pricing-typescript-axios'
import { type PricingClient } from '@qovery/shared/billing/data-access'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { WireTransferCard } from './wire-transfer'

const view = (over: Partial<WireTransfer> = {}): WireTransfer => ({
  payment_mode: 'card',
  available: { available: true },
  request: null,
  bank_details: null,
  ...over,
})

const request = (over: Partial<NonNullable<WireTransfer['request']>> = {}): WireTransfer['request'] => ({
  id: 7,
  status: 'open',
  message: '',
  requested_by: 'owner@northwind.example',
  requested_at: '2026-12-06T09:00:00Z',
  decided_at: null,
  note: '',
  ...over,
})

const client = (over: Partial<PricingClient> = {}): PricingClient => ({
  mode: 'live',
  publicPlans: jest.fn(),
  billingUsage: jest.fn(),
  spendLimits: jest.fn(),
  wireTransfer: jest.fn().mockResolvedValue(view()),
  requestWireTransfer: jest.fn().mockResolvedValue(view({ request: request(), available: { available: false } })),
  ...over,
})

describe('WireTransferCard', () => {
  it('should send a request with the optional message and show it as requested', async () => {
    const c = client()
    const { userEvent } = renderWithProviders(<WireTransferCard organizationId="org-1" client={c} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Pay by bank transfer instead' }))
    await userEvent.type(screen.getByLabelText('Message (optional)'), 'We switch to yearly billing')
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))

    expect(c.requestWireTransfer).toHaveBeenCalledWith('org-1', 'We switch to yearly billing')
    expect(await screen.findByText(/Requested on Dec 6, 2026 by owner@northwind.example/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pay by bank transfer instead' })).not.toBeInTheDocument()
  })

  it('should keep the form and say why when the request is refused', async () => {
    const { BillingError } = jest.requireActual('@qovery/shared/billing/data-access')
    const c = client({
      requestWireTransfer: jest
        .fn()
        .mockRejectedValue(new BillingError(409, 'AWS_MARKETPLACE', 'this organization pays through AWS Marketplace')),
    })
    const { userEvent } = renderWithProviders(<WireTransferCard organizationId="org-1" client={c} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Pay by bank transfer instead' }))
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('this organization pays through AWS Marketplace')
    expect(screen.getByRole('button', { name: 'Send request' })).toBeInTheDocument()
  })

  it('should show the shared billing text when the billing system does not answer', async () => {
    const { BillingError } = jest.requireActual('@qovery/shared/billing/data-access')
    const c = client({
      requestWireTransfer: jest
        .fn()
        .mockRejectedValue(new BillingError(503, 'BILLING_UNAVAILABLE', 'chargebee timeout')),
    })
    const { userEvent } = renderWithProviders(<WireTransferCard organizationId="org-1" client={c} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Pay by bank transfer instead' }))
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The billing system did not answer. Try again in a minute.'
    )
  })

  it('should keep a copy button for each bank detail, even when two share a label', async () => {
    const c = client({
      wireTransfer: jest.fn().mockResolvedValue(
        view({
          payment_mode: 'wire_transfer',
          available: { available: false, code: 'ALREADY_WIRE_TRANSFER' },
          bank_details: {
            currency: 'EUR',
            net_term_days: 1,
            rows: [
              { label: 'Address', value: '1 Main Street' },
              { label: 'Address', value: '75001 Paris' },
            ],
          },
        })
      ),
    })
    renderWithProviders(<WireTransferCard organizationId="org-1" client={c} />)

    expect(await screen.findByText('75001 Paris')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Copy Address' })).toHaveLength(2)
    expect(screen.getByText(/Each invoice is due 1 day after its date/)).toBeInTheDocument()
  })

  it('should show the note of a declined request and let the person ask again', async () => {
    const c = client({
      wireTransfer: jest
        .fn()
        .mockResolvedValue(view({ request: request({ status: 'declined', note: 'Card only below $500 a month' }) })),
    })
    renderWithProviders(<WireTransferCard organizationId="org-1" client={c} />)

    expect(await screen.findByText('Qovery declined your request')).toBeInTheDocument()
    expect(screen.getByText('Card only below $500 a month')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ask again' })).toBeInTheDocument()
  })

  it('should show the bank details and the payment terms once accepted', async () => {
    const c = client({
      wireTransfer: jest.fn().mockResolvedValue(
        view({
          payment_mode: 'wire_transfer',
          available: { available: false, code: 'ALREADY_WIRE_TRANSFER' },
          request: request({ status: 'accepted' }),
          bank_details: {
            currency: 'EUR',
            net_term_days: 30,
            rows: [
              { label: 'Account holder', value: "Example Holder SAS (Qovery's legal entity)" },
              { label: 'IBAN', value: 'FR76 3000 6000 0112 3456 7890 189' },
              { label: 'Reference', value: 'QVY-7K3M9PX' },
            ],
            note: 'Put this reference in the payment reference field of every transfer. It tells us the transfer is yours. To pay one invoice, add its number: QVY-7K3M9PX-INV1042.',
          } as NonNullable<WireTransfer['bank_details']>,
        })
      ),
    })
    renderWithProviders(<WireTransferCard organizationId="org-1" client={c} />)

    expect(await screen.findByText('FR76 3000 6000 0112 3456 7890 189')).toBeInTheDocument()
    expect(screen.getByText('QVY-7K3M9PX')).toBeInTheDocument()
    expect(screen.getByText(/To pay one invoice, add its number: QVY-7K3M9PX-INV1042\./)).toBeInTheDocument()
    expect(screen.getByText(/Each invoice is due 30 days after its date\. Pay them in EUR/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy IBAN' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy Reference' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pay by bank transfer instead' })).not.toBeInTheDocument()
  })

  it('should show a request already waiting for Qovery when the page loads', async () => {
    const c = client({
      wireTransfer: jest
        .fn()
        .mockResolvedValue(view({ available: { available: false, code: 'REQUEST_OPEN' }, request: request() })),
    })
    renderWithProviders(<WireTransferCard organizationId="org-1" client={c} />)

    expect(await screen.findByText(/Requested on Dec 6, 2026 by owner@northwind.example/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pay by bank transfer instead' })).not.toBeInTheDocument()
  })

  it('should say when the status could not be loaded and read it again on Retry', async () => {
    const wireTransfer = jest.fn().mockRejectedValueOnce(new Error('Network Error')).mockResolvedValue(view())
    const { userEvent } = renderWithProviders(
      <WireTransferCard organizationId="org-1" client={client({ wireTransfer })} />
    )

    expect(await screen.findByText('Bank transfer status could not be loaded')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByRole('button', { name: 'Pay by bank transfer instead' })).toBeInTheDocument()
    expect(wireTransfer).toHaveBeenCalledTimes(2)
  })

  it('should not offer a request when this console cannot send one', async () => {
    renderWithProviders(<WireTransferCard organizationId="org-1" client={client({ requestWireTransfer: undefined })} />)

    expect(await screen.findByText('Pay by bank transfer')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pay by bank transfer instead' })).not.toBeInTheDocument()
  })

  it('should stay hidden for an organization that pays another way', async () => {
    const wireTransfer = jest.fn().mockResolvedValue(view({ payment_mode: 'aws_marketplace' }))
    renderWithProviders(<WireTransferCard organizationId="org-1" client={client({ wireTransfer })} />)

    await waitFor(() => expect(screen.queryByText('Pay by bank transfer')).not.toBeInTheDocument())
    expect(wireTransfer).toHaveBeenCalledWith('org-1')
  })
})
