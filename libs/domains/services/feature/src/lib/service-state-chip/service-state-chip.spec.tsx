import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { databaseFactoryMock } from '@qovery/shared/factories'
import { StatusChip } from '@qovery/shared/ui'
import { renderWithProviders } from '@qovery/shared/util-tests'
import { queries } from '@qovery/state/util-queries'
import ServiceStateChip from './service-state-chip'

jest.mock('../hooks/use-deployment-status/use-deployment-status', () => {
  return {
    ...jest.requireActual('../hooks/use-deployment-status/use-deployment-status'),
    useDeploymentStatus: () => ({
      data: {
        state: 'BUILDING',
        last_deployment_date: '2023-08-11T13:33:32.083371Z',
      },
    }),
  }
})

const mockUseRunningStatus = jest.fn()

jest.mock('../hooks/use-running-status/use-running-status', () => ({
  useRunningStatus: () => mockUseRunningStatus(),
}))

describe('ServiceStateChip', () => {
  const [containerDatabase] = databaseFactoryMock(1)
  const managedDatabase = { ...containerDatabase, mode: 'MANAGED' as const }

  it('should render successfully', () => {
    const { baseElement } = renderWithProviders(<ServiceStateChip mode="deployment" />)
    expect(baseElement).toBeTruthy()
  })
  it('should match snapshot with deployment status', () => {
    const { container } = renderWithProviders(
      <ServiceStateChip mode="deployment" environmentId="123" serviceId="321" />
    )
    expect(container).toMatchSnapshot()
  })
  it('should match snapshot with running status', () => {
    mockUseRunningStatus.mockReturnValue({ data: { state: 'STARTING' } })
    const { container } = renderWithProviders(
      <ServiceStateChip mode="running" environmentId="123" service={containerDatabase} />
    )
    expect(container).toMatchSnapshot()
  })

  it('shows the filled green check for a running service', () => {
    mockUseRunningStatus.mockReturnValue({ data: { state: 'RUNNING' } })
    const { container } = renderWithProviders(
      <ServiceStateChip mode="running" environmentId="123" service={containerDatabase} />
    )

    const health = container.querySelector('svg')
    expect(health).toHaveClass('text-positive')
    expect(health).toHaveAttribute('fill', 'currentColor')
    expect(health).toMatchSnapshot()
  })

  it.each([
    [{ state: 'DEPLOYED' }, 'RUNNING'],
    [{ state: 'READY', execution_id: 'previous' }, 'RUNNING'],
    [{ state: 'READY' }, 'UNKNOWN'],
    [{ state: 'STOPPED' }, 'STOPPED'],
  ] as const)('shows the same managed database health as the service list for %j', (deployment, status) => {
    const client = new QueryClient()
    client.setQueryData(queries.services.deploymentStatus('123', managedDatabase.id).queryKey, deployment)
    const { container } = renderWithProviders(
      <QueryClientProvider client={client}>
        <ServiceStateChip mode="running" environmentId="123" service={managedDatabase} />
        <StatusChip variant="deployment" status={status} />
      </QueryClientProvider>
    )

    const [health, expected] = Array.from(container.querySelectorAll('svg'))
    expect(health).toBeInTheDocument()
    expect(health).toEqual(expected)
  })
})
