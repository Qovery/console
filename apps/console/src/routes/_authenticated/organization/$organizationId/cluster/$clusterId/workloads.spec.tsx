import { type ReactNode } from 'react'
import { type z } from 'zod'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { Route } from './workloads'

const mockNavigate = jest.fn()

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  createFileRoute: () => (options: { component: unknown }) => ({
    options,
    useSearch: () => ({ nodepool: 'stable' }),
    useNavigate: () => mockNavigate,
  }),
  useParams: () => ({ organizationId: 'org-1', clusterId: 'cluster-1' }),
}))

jest.mock('@qovery/domains/clusters/feature', () => ({ useClusterMetricsSocket: jest.fn() }))

jest.mock('@qovery/domains/cluster-metrics/feature', () => ({
  ClusterWorkloads: ({
    nodepool,
    onNodepoolChange,
  }: {
    nodepool?: string
    onNodepoolChange: (nodepool?: string) => void
  }) => (
    <>
      <output>{nodepool}</output>
      <button onClick={() => onNodepoolChange('gpu')}>gpu</button>
      <button onClick={() => onNodepoolChange(undefined)}>All nodepools</button>
    </>
  ),
}))

const RouteComponent = Route.options.component as () => ReactNode

describe('Cluster workloads route', () => {
  const searchSchema = Route.options.validateSearch as z.ZodType

  it('keeps the nodepool of the URL', () => {
    expect(searchSchema.parse({ nodepool: 'stable' })).toEqual({ nodepool: 'stable' })
    expect(searchSchema.parse({})).toEqual({})
  })

  it.each([123, true])('falls back to all nodepools when the router parsed the nodepool as %p', (nodepool) => {
    expect(searchSchema.parse({ nodepool })).toEqual({ nodepool: undefined })
  })

  it.each([
    { choice: 'gpu', nodepool: 'gpu' },
    { choice: 'All nodepools', nodepool: undefined },
  ])('replaces the nodepool of the URL with $choice', async ({ choice, nodepool }) => {
    const { userEvent } = renderWithProviders(<RouteComponent />)
    expect(screen.getByRole('status')).toHaveTextContent('stable')

    await userEvent.click(screen.getByRole('button', { name: choice }))

    expect(mockNavigate).toHaveBeenCalledTimes(1)
    const [{ search, replace }] = mockNavigate.mock.calls[0]
    expect(replace).toBe(true)
    expect(search({ nodepool: 'stable', other: 'kept' })).toEqual({ nodepool, other: 'kept' })
  })
})
