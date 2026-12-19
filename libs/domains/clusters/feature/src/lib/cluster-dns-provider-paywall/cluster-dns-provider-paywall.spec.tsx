import { BillingApi, type Gate } from 'qovery-pricing-typescript-axios'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { ClusterDnsProviderPaywall } from './cluster-dns-provider-paywall'

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-1', clusterId: 'cluster-1' }),
  useNavigate: () => jest.fn(),
}))
jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useSupportChat: () => ({ showChat: jest.fn() }),
}))
const mockBillingFlag = jest.fn(() => true)
jest.mock('posthog-js/react', () => ({
  useFeatureFlagEnabled: (flag: string) => flag === 'billing-paywall' && mockBillingFlag(),
}))

const gate = (allowed: boolean): Gate => ({
  action: 'dns_provider.edit',
  sku: 'dns.custom_provider',
  name: 'Custom DNS provider',
  allowed,
  reason: allowed ? undefined : 'not_in_plan',
  limit: 0,
  used: 0,
  requested: 1,
  paywall: allowed
    ? undefined
    : {
        sku: 'dns.custom_provider',
        title: 'Custom DNS provider',
        message: 'Custom DNS provider is not included in your plan.',
        headline: 'Use your own DNS provider',
        benefits: [],
        audience: 'billing',
        options: [{ type: 'contact_sales', label: 'Talk to us' }],
      },
})

function renderPaywall() {
  return renderWithProviders(
    <ClusterDnsProviderPaywall>
      <form aria-label="DNS provider form">
        <button type="submit">Save</button>
      </form>
    </ClusterDnsProviderPaywall>
  )
}

describe('ClusterDnsProviderPaywall', () => {
  beforeEach(() => {
    mockBillingFlag.mockReturnValue(true)
  })
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('shows the full-page paywall and no form when the gate is locked', async () => {
    jest.spyOn(BillingApi.prototype, 'gates').mockResolvedValue({
      data: { gates: [gate(false)] },
      status: 200,
    } as Awaited<ReturnType<BillingApi['gates']>>)
    renderPaywall()

    expect(await screen.findByRole('heading', { level: 1, name: 'Custom DNS provider' })).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'DNS provider form' })).not.toBeInTheDocument()
  })

  it('shows the form when the gate is open', async () => {
    const gates = jest.spyOn(BillingApi.prototype, 'gates').mockResolvedValue({
      data: { gates: [gate(true)] },
      status: 200,
    } as Awaited<ReturnType<BillingApi['gates']>>)
    renderPaywall()

    expect(await screen.findByRole('form', { name: 'DNS provider form' })).toBeInTheDocument()
    expect(gates).toHaveBeenCalledWith(expect.objectContaining({ actions: 'dns_provider.edit' }))
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it('shows the form when the gates cannot be read', async () => {
    jest.spyOn(BillingApi.prototype, 'gates').mockRejectedValue(new Error('pricing-api down'))
    renderPaywall()

    expect(await screen.findByRole('form', { name: 'DNS provider form' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it('shows the form without reading the gates when the billing-paywall flag is off', async () => {
    mockBillingFlag.mockReturnValue(false)
    const gates = jest.spyOn(BillingApi.prototype, 'gates')
    renderPaywall()

    expect(await screen.findByRole('form', { name: 'DNS provider form' })).toBeInTheDocument()
    expect(gates).not.toHaveBeenCalled()
  })

  it('shows the loader, neither paywall nor form, while the gates are read', () => {
    jest.spyOn(BillingApi.prototype, 'gates').mockReturnValue(new Promise(() => undefined))
    renderPaywall()

    expect(screen.getByTestId('spinner')).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'DNS provider form' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })
})
