import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { PlanProposal } from 'qovery-pricing-typescript-axios'
import type { ReactNode } from 'react'
import type { PricingClient } from '@qovery/shared/billing/data-access'
import { useProposal } from './use-proposal'

const proposal = { id: 7, status: 'sent' } as unknown as PlanProposal

describe('useProposal', () => {
  it('reports a seen event again when the source changes on a mounted hook', async () => {
    const proposalEvent = jest.fn(async () => undefined)
    const client = {
      mode: 'live',
      proposals: jest.fn(async () => ({ proposal })),
      proposalEvent,
    } as unknown as PricingClient
    const queryClient = new QueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { rerender } = renderHook(
      ({ source }: { source: 'card' | 'bar' }) => useProposal('org-1', client, true, source),
      { wrapper, initialProps: { source: 'card' } }
    )

    await waitFor(() => expect(proposalEvent).toHaveBeenCalledWith('org-1', 7, 'seen', 'card'))
    rerender({ source: 'bar' })
    await waitFor(() => expect(proposalEvent).toHaveBeenCalledWith('org-1', 7, 'seen', 'bar'))
    rerender({ source: 'bar' })
    expect(proposalEvent).toHaveBeenCalledTimes(2)
  })
})
