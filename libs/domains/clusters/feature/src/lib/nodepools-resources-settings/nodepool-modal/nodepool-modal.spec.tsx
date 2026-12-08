import { useFeatureFlagEnabled } from 'posthog-js/react'
import { type Cluster, WeekdayEnum } from 'qovery-typescript-axios'
import selectEvent from 'react-select-event'
import { fireEvent, renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { toCapacityReservationIdsValue } from '../../utils/capacity-reservation-ids'
import { NodepoolModal, type NodepoolModalProps } from './nodepool-modal'

jest.mock('posthog-js/react', () => ({ useFeatureFlagEnabled: jest.fn() }))

const mockUseFeatureFlagEnabled = useFeatureFlagEnabled as jest.MockedFunction<typeof useFeatureFlagEnabled>

const mockCluster = {
  region: 'us-east-1',
}

const defaultProps: NodepoolModalProps = {
  type: 'stable' as const,
  cluster: mockCluster as Cluster,
  onChange: jest.fn(),
  defaultValues: {
    limits: {
      enabled: true,
      max_cpu_in_vcpu: 8,
      max_memory_in_gibibytes: 16,
      max_gpu: 0,
    },
  },
}

const waitForFormValidation = () => waitFor(() => expect(screen.getByText('Confirm')).toBeEnabled())

describe('NodepoolModal', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseFeatureFlagEnabled.mockReturnValue(true)
  })

  it('should render correctly for stable type', async () => {
    renderWithProviders(<NodepoolModal {...defaultProps} type="stable" />)

    expect(screen.getByText('Nodepool stable')).toBeInTheDocument()
    expect(screen.getByLabelText('vCPU')).toBeInTheDocument()
    expect(screen.getByLabelText('Memory (GiB)')).toBeInTheDocument()
    expect(screen.getByText('Consolidation schedule')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Block node drift' })).not.toBeChecked()
    expect(screen.queryByLabelText('Drift blocking start time (UTC)')).not.toBeInTheDocument()
    // The default values are validated on mount
    await waitForFormValidation()
  })

  it('should render correctly for default type', async () => {
    renderWithProviders(<NodepoolModal {...defaultProps} type="default" />)

    expect(screen.getByText('Nodepool default')).toBeInTheDocument()
    expect(screen.getByLabelText('vCPU')).toBeInTheDocument()
    expect(screen.getByLabelText('Memory (GiB)')).toBeInTheDocument()
    expect(screen.getByText('Operates every day, 24 hours a day')).toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: 'Block node drift' })).not.toBeInTheDocument()
    // The default values are validated on mount
    await waitForFormValidation()
  })

  it('should render correctly for cronjob type', async () => {
    renderWithProviders(<NodepoolModal {...defaultProps} type="cronjob" />)

    expect(screen.getByText('Nodepool cronjob')).toBeInTheDocument()
    expect(screen.getByLabelText('vCPU')).toBeInTheDocument()
    expect(screen.getByLabelText('Memory (GiB)')).toBeInTheDocument()
    expect(screen.getByText('Consolidation schedule')).toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: 'Block node drift' })).not.toBeInTheDocument()
    // The default values are validated on mount
    await waitForFormValidation()
  })

  it('omits drift blocking when saving an unconfigured stable nodepool', async () => {
    const onChangeMock = jest.fn()
    const { userEvent } = renderWithProviders(<NodepoolModal {...defaultProps} onChange={onChangeMock} />)

    await waitFor(() => expect(screen.getByText('Confirm')).toBeEnabled())
    await userEvent.click(screen.getByText('Confirm'))

    await waitFor(() => expect(onChangeMock).toHaveBeenCalledTimes(1))
    expect(onChangeMock.mock.calls[0][0].stable_override).not.toHaveProperty('drift_blocking')
  })

  it('saves one daily drift blocking window with all seven weekdays', async () => {
    const onChangeMock = jest.fn()
    const { userEvent } = renderWithProviders(<NodepoolModal {...defaultProps} onChange={onChangeMock} />)

    await userEvent.click(screen.getByRole('switch', { name: 'Block node drift' }))
    expect(screen.queryByLabelText('Days')).not.toBeInTheDocument()

    // XXX: userEvent.type does not work with this time input because showPicker() throws in jsdom.
    fireEvent.change(screen.getByLabelText('Drift blocking start time (UTC)'), { target: { value: '21:00' } })
    await userEvent.type(screen.getByLabelText('Drift blocking duration'), '23h')
    await waitFor(() => expect(screen.getByText('Confirm')).toBeEnabled())
    await userEvent.click(screen.getByText('Confirm'))

    await waitFor(() => {
      expect(onChangeMock).toHaveBeenCalledWith({
        stable_override: expect.objectContaining({
          drift_blocking: {
            enabled: true,
            days: Object.values(WeekdayEnum),
            start_time: 'PT21:00',
            duration: 'PT23H',
          },
        }),
      })
    })
  })

  it('rejects a drift blocking window longer than 23 hours', async () => {
    const onChangeMock = jest.fn()
    const { userEvent } = renderWithProviders(<NodepoolModal {...defaultProps} onChange={onChangeMock} />)

    await userEvent.click(screen.getByRole('switch', { name: 'Block node drift' }))
    fireEvent.change(screen.getByLabelText('Drift blocking start time (UTC)'), { target: { value: '21:00' } })
    await userEvent.type(screen.getByLabelText('Drift blocking duration'), '23h1m')
    await userEvent.click(screen.getByText('Confirm'))

    expect(
      screen.getByText('Duration must be between 1 minute and 23 hours to allow drift every day.')
    ).toBeInTheDocument()
    expect(onChangeMock).not.toHaveBeenCalled()
  })

  it('loads an existing drift window and sends enabled false when turned off', async () => {
    const onChangeMock = jest.fn()
    const { userEvent } = renderWithProviders(
      <NodepoolModal
        {...defaultProps}
        onChange={onChangeMock}
        defaultValues={{
          ...defaultProps.defaultValues,
          drift_blocking: {
            enabled: true,
            days: Object.values(WeekdayEnum),
            start_time: 'PT04:30',
            duration: 'PT2H',
          },
        }}
      />
    )

    expect(screen.getByRole('switch', { name: 'Block node drift' })).toBeChecked()
    expect(screen.getByLabelText('Drift blocking start time (UTC)')).toHaveValue('04:30')
    expect(screen.getByLabelText('Drift blocking duration')).toHaveValue('2H')

    await userEvent.click(screen.getByRole('switch', { name: 'Block node drift' }))
    await waitFor(() => expect(screen.getByText('Confirm')).toBeEnabled())
    await userEvent.click(screen.getByText('Confirm'))

    await waitFor(() => {
      expect(onChangeMock).toHaveBeenCalledWith({
        stable_override: expect.objectContaining({
          drift_blocking: {
            enabled: false,
            days: Object.values(WeekdayEnum),
            start_time: 'PT04:30',
            duration: 'PT2H',
          },
        }),
      })
    })
  })

  it('preserves an existing disabled drift configuration when saving other stable settings', async () => {
    const onChangeMock = jest.fn()
    const { userEvent } = renderWithProviders(
      <NodepoolModal
        {...defaultProps}
        onChange={onChangeMock}
        defaultValues={{
          ...defaultProps.defaultValues,
          drift_blocking: { enabled: false, days: [], start_time: '', duration: '' },
        }}
      />
    )

    await waitFor(() => expect(screen.getByText('Confirm')).toBeEnabled())
    await userEvent.click(screen.getByText('Confirm'))

    await waitFor(() => {
      expect(onChangeMock).toHaveBeenCalledWith({
        stable_override: expect.objectContaining({
          drift_blocking: { enabled: false, days: [], start_time: '', duration: '' },
        }),
      })
    })
  })

  it('hides drift blocking and preserves its existing configuration when the flag is off', async () => {
    mockUseFeatureFlagEnabled.mockReturnValue(false)
    const onChangeMock = jest.fn()
    const driftBlocking = {
      enabled: true,
      days: Object.values(WeekdayEnum),
      start_time: 'PT04:30',
      duration: 'PT2H',
    }
    const { userEvent } = renderWithProviders(
      <NodepoolModal
        {...defaultProps}
        onChange={onChangeMock}
        defaultValues={{ ...defaultProps.defaultValues, drift_blocking: driftBlocking }}
      />
    )

    expect(screen.queryByRole('switch', { name: 'Block node drift' })).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('Confirm')).toBeEnabled())
    await userEvent.click(screen.getByText('Confirm'))

    await waitFor(() => {
      expect(onChangeMock).toHaveBeenCalledWith({
        stable_override: expect.objectContaining({ drift_blocking: driftBlocking }),
      })
    })
  })

  it('should validate minimum values for CPU and Memory', async () => {
    const { userEvent } = renderWithProviders(<NodepoolModal {...defaultProps} />)

    const cpuInput = screen.getByLabelText('vCPU')
    const memoryInput = screen.getByLabelText('Memory (GiB)')

    await userEvent.clear(cpuInput)
    await userEvent.type(cpuInput, '2')
    await userEvent.clear(memoryInput)
    await userEvent.type(memoryInput, '5')

    const submitButton = screen.getByText('Confirm')
    await userEvent.click(submitButton)

    expect(screen.getByText('Minimum allowed is: 6 vCPU.')).toBeInTheDocument()
    expect(screen.getByText('Minimum allowed is: 10 GiB.')).toBeInTheDocument()
  })

  it('should show consolidation fields when enabled for stable type', async () => {
    const { userEvent } = renderWithProviders(<NodepoolModal {...defaultProps} />)

    const consolidationToggle = screen.getByText('Consolidation schedule')
    await userEvent.click(consolidationToggle)

    expect(screen.getByLabelText(/Start time/)).toBeInTheDocument()
    expect(screen.getByLabelText('Duration')).toBeInTheDocument()
    expect(screen.getByLabelText('Days')).toBeInTheDocument()
  })

  it('should submit form with correct values', async () => {
    const onChangeMock = jest.fn()
    const { userEvent } = renderWithProviders(<NodepoolModal {...defaultProps} onChange={onChangeMock} />)

    const cpuInput = screen.getByLabelText('vCPU')
    const memoryInput = screen.getByLabelText('Memory (GiB)')

    await userEvent.clear(cpuInput)
    await userEvent.type(cpuInput, '8')
    await userEvent.clear(memoryInput)
    await userEvent.type(memoryInput, '16')

    const consolidationToggle = screen.getByText('Consolidation schedule')
    await userEvent.click(consolidationToggle)

    const startTimeInput = screen.getByLabelText(/Start time/)

    // XXX: fireEvent is necessary here because userEvent.type is not working properly with time inputs
    // `showPicker()` in our input provides error
    fireEvent.change(startTimeInput, { target: { value: '21:00' } })

    const durationInput = screen.getByLabelText('Duration')
    await userEvent.type(durationInput, '8h00m')

    const daysSelect = screen.getByLabelText('Days')
    await selectEvent.select(daysSelect, 'Monday', {
      container: document.body,
    })

    const submitButton = screen.getByText('Confirm')
    await waitFor(() => {
      expect(submitButton).toBeEnabled()
    })

    await userEvent.click(submitButton)

    await waitFor(() => {
      expect(onChangeMock).toHaveBeenCalledWith({
        stable_override: {
          limits: {
            enabled: true,
            max_cpu_in_vcpu: '8',
            max_memory_in_gibibytes: '16',
            max_gpu: 0,
          },
          consolidation: {
            enabled: true,
            days: ['MONDAY'],
            start_time: 'PT21:00',
            duration: 'PT8H00M',
          },
          spot_enabled: false,
        },
      })
    })
  })

  it.each(['stable', 'default', 'gpu', 'cronjob'] as const)(
    'should render the spot toggle for the %s nodepool',
    async (type) => {
      renderWithProviders(<NodepoolModal {...defaultProps} type={type} />)

      expect(screen.getByRole('switch', { name: 'Enable spot instances' })).toBeInTheDocument()
      // The default values are validated on mount
      await waitForFormValidation()
    }
  )

  it.each([
    [
      'stable' as const,
      'Run this nodepool on spot instances. Not recommended: it hosts single-instance applications and containerized databases that cannot tolerate interruptions.',
    ],
    [
      'default' as const,
      'Run workloads on spot instances to reduce costs. Interrupted pods are automatically rescheduled on a new node.',
    ],
    [
      'gpu' as const,
      'Run GPU workloads on spot instances to reduce costs. Spot capacity for GPU instance types can be limited in some regions.',
    ],
    [
      'cronjob' as const,
      'Run jobs on spot instances to reduce costs. A job interrupted by a spot reclaim is rescheduled on a new node.',
    ],
  ])('should describe what spot instances mean for the %s nodepool', async (type, description) => {
    renderWithProviders(<NodepoolModal {...defaultProps} type={type} />)

    expect(screen.getByText(description)).toBeInTheDocument()
    // The default values are validated on mount
    await waitForFormValidation()
  })

  it('should seed the spot toggle from defaultValues', async () => {
    renderWithProviders(
      <NodepoolModal
        {...defaultProps}
        type="default"
        defaultValues={{ ...defaultProps.defaultValues, spot_enabled: true }}
      />
    )

    expect(screen.getByRole('switch', { name: 'Enable spot instances' })).toBeChecked()
    // The default values are validated on mount
    await waitForFormValidation()
  })

  it('should render the spot toggle off when defaultValues carry no spot value', async () => {
    renderWithProviders(<NodepoolModal {...defaultProps} type="default" />)

    expect(screen.getByRole('switch', { name: 'Enable spot instances' })).not.toBeChecked()
    // The default values are validated on mount
    await waitForFormValidation()
  })

  it('should emit spot_enabled on save', async () => {
    const onChangeMock = jest.fn()
    const { userEvent } = renderWithProviders(
      <NodepoolModal {...defaultProps} type="default" onChange={onChangeMock} />
    )

    await userEvent.click(screen.getByRole('switch', { name: 'Enable spot instances' }))
    await userEvent.click(screen.getByText('Confirm'))

    await waitFor(() => {
      expect(onChangeMock).toHaveBeenCalledWith({
        default_override: expect.objectContaining({ spot_enabled: true }),
      })
    })
  })

  it('should warn about interruption-sensitive workloads when stable spot instances are enabled', async () => {
    const { userEvent } = renderWithProviders(<NodepoolModal {...defaultProps} type="stable" />)

    expect(screen.queryByText(/The stable nodepool hosts interruption-sensitive workloads/)).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('switch', { name: 'Enable spot instances' }))

    expect(screen.getByText(/The stable nodepool hosts interruption-sensitive workloads/)).toBeInTheDocument()
  })

  it('should not warn when default nodepool spot instances are enabled', async () => {
    const { userEvent } = renderWithProviders(<NodepoolModal {...defaultProps} type="default" />)

    await userEvent.click(screen.getByRole('switch', { name: 'Enable spot instances' }))

    expect(screen.queryByText(/The stable nodepool hosts interruption-sensitive workloads/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Activating spot instances on a production cluster/)).not.toBeInTheDocument()
  })

  it('should warn on the gpu nodepool only for a production cluster', async () => {
    const { userEvent } = renderWithProviders(
      <NodepoolModal {...defaultProps} type="gpu" cluster={{ ...mockCluster, production: true } as Cluster} />
    )

    await userEvent.click(screen.getByRole('switch', { name: 'Enable spot instances' }))

    expect(screen.getByText(/Activating spot instances on a production cluster/)).toBeInTheDocument()
  })

  it('should not warn on the gpu nodepool for a non-production cluster', async () => {
    const { userEvent } = renderWithProviders(<NodepoolModal {...defaultProps} type="gpu" />)

    await userEvent.click(screen.getByRole('switch', { name: 'Enable spot instances' }))

    expect(screen.queryByText(/Activating spot instances on a production cluster/)).not.toBeInTheDocument()
  })

  it('should disable the gpu spot toggle while capacity reservation ids are set', async () => {
    renderWithProviders(
      <NodepoolModal
        {...defaultProps}
        type="gpu"
        defaultValues={{
          ...defaultProps.defaultValues,
          capacity_reservation_ids: toCapacityReservationIdsValue(['cr-0a1b2c3d4e5f60718']),
        }}
      />
    )

    expect(screen.getByRole('switch', { name: 'Enable spot instances' })).toBeDisabled()
    expect(
      screen.getByText(
        'Spot instances cannot run in capacity reservations: remove the capacity reservation ids to enable them.'
      )
    ).toBeInTheDocument()
    await waitForFormValidation()
  })

  it('should keep the gpu spot toggle enabled when the capacity reservation list is empty', async () => {
    renderWithProviders(
      <NodepoolModal
        {...defaultProps}
        type="gpu"
        defaultValues={{ ...defaultProps.defaultValues, capacity_reservation_ids: toCapacityReservationIdsValue([]) }}
      />
    )

    expect(screen.getByRole('switch', { name: 'Enable spot instances' })).toBeEnabled()
    await waitForFormValidation()
  })

  it('should let the gpu spot toggle be turned off when spot and capacity reservation ids are both set', async () => {
    const { userEvent } = renderWithProviders(
      <NodepoolModal
        {...defaultProps}
        type="gpu"
        defaultValues={{
          ...defaultProps.defaultValues,
          spot_enabled: true,
          capacity_reservation_ids: toCapacityReservationIdsValue(['cr-0a1b2c3d4e5f60718']),
        }}
      />
    )

    const spotToggle = screen.getByRole('switch', { name: 'Enable spot instances' })
    expect(spotToggle).toBeEnabled()

    await userEvent.click(spotToggle)

    expect(spotToggle).not.toBeChecked()
    expect(spotToggle).toBeDisabled()
  })
})
