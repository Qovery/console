import { renderWithProviders } from '@qovery/shared/util-tests'
import EnvironmentStateChip from './environment-state-chip'

jest.mock('../hooks/use-deployment-status/use-deployment-status', () => {
  return {
    ...jest.requireActual('../hooks/use-deployment-status/use-deployment-status'),
    useDeploymentStatus: () => ({
      data: {
        state: 'BUILDING',
        last_deployment_state: 'DEPLOYED',
        last_deployment_date: '2023-08-11T13:33:32.083371Z',
      },
    }),
  }
})

const mockUseRunningStatus = jest.fn()

jest.mock('../hooks/use-running-status/use-running-status', () => ({
  useRunningStatus: () => mockUseRunningStatus(),
}))

describe('EnvironmentStatusChip', () => {
  it('should render successfully', () => {
    const { baseElement } = renderWithProviders(<EnvironmentStateChip mode="deployment" />)
    expect(baseElement).toBeTruthy()
  })
  it('should match snapshot with deployment status', () => {
    const { container } = renderWithProviders(<EnvironmentStateChip mode="deployment" environmentId="123" />)
    expect(container).toMatchSnapshot()
  })
  it('should match snapshot with running status', () => {
    mockUseRunningStatus.mockReturnValue({ data: { state: 'STARTING' } })
    const { container } = renderWithProviders(<EnvironmentStateChip mode="running" environmentId="123" />)
    expect(container).toMatchSnapshot()
  })

  it('distinguishes a healthy environment from its successful last operation', () => {
    mockUseRunningStatus.mockReturnValue({ data: { state: 'RUNNING' } })
    const { container } = renderWithProviders(
      <>
        <EnvironmentStateChip mode="running" environmentId="123" />
        <EnvironmentStateChip mode="last-deployment" environmentId="123" variant="monochrome" />
      </>
    )

    const [health, lastOperation] = Array.from(container.querySelectorAll('svg'))
    expect(health).toHaveClass('text-positive')
    expect(health).toHaveAttribute('fill', 'currentColor')
    expect(lastOperation).toHaveClass('text-neutral-subtle')
    expect(lastOperation).toHaveAttribute('fill', 'none')
  })
})
