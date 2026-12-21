import { BillingApi, type Gate } from 'qovery-pricing-typescript-axios'
import { useState } from 'react'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { CreationFlowPaywall } from './creation-flow-paywall'

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-switch-action' }),
}))
jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useSupportChat: () => ({ showChat: jest.fn() }),
}))
jest.mock('posthog-js/react', () => ({
  useFeatureFlagEnabled: (flag: string) => flag === 'billing-paywall',
}))

const includedWithIntro = (action: string, sku: string, title: string): Gate => ({
  action,
  sku,
  name: title,
  allowed: true,
  reason: '',
  limit: false,
  used: 0,
  requested: 1,
  intro: {
    sku,
    title,
    headline: `${title} included`,
    benefits: [],
    plan: { code: 'GROWTH_2026', name: 'Growth' },
    cta: 'Continue',
  },
})

function SwitchableFlow() {
  const [action, setAction] = useState('blueprint.create')
  return (
    <>
      <button onClick={() => setAction('agentic_workflow.create')}>Switch action</button>
      <CreationFlowPaywall action={action} onExit={jest.fn()}>
        <p>Flow</p>
      </CreationFlowPaywall>
    </>
  )
}

describe('CreationFlowPaywall', () => {
  beforeEach(() => {
    const gates = [
      includedWithIntro('blueprint.create', 'service_catalog', 'Blueprints'),
      includedWithIntro('agentic_workflow.create', 'agents', 'Agents'),
    ]
    jest.spyOn(BillingApi.prototype, 'gates').mockImplementation(async (request) => {
      const actions = String(request.actions).split(',')
      return { data: { gates: gates.filter((g) => actions.includes(g.action)) }, status: 200 } as Awaited<
        ReturnType<BillingApi['gates']>
      >
    })
    jest
      .spyOn(BillingApi.prototype, 'gateIntro')
      .mockResolvedValue({ status: 204 } as Awaited<ReturnType<BillingApi['gateIntro']>>)
  })
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it("shows the new action's own intro when the action changes on the same mount", async () => {
    const { userEvent } = renderWithProviders(<SwitchableFlow />)

    await userEvent.click(await screen.findByRole('button', { name: /Continue/ }))
    expect(screen.getByText('Flow')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Switch action' }))

    expect(await screen.findByRole('button', { name: /Continue/ })).toBeInTheDocument()
    expect(screen.queryByText('Flow')).not.toBeInTheDocument()
  })
})
