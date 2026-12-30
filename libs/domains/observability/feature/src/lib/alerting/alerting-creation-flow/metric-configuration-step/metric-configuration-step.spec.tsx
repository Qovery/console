import { type AlertSeverity } from 'qovery-typescript-axios'
import { type ReactNode } from 'react'
import { act, renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { AlertingCreationFlowContext } from '../alerting-creation-flow'
import { type AlertConfiguration } from '../alerting-creation-flow.types'
import { MetricConfigurationStep } from './metric-configuration-step'

jest.mock('../../../hooks/use-alert-receivers/use-alert-receivers', () => ({
  useAlertReceivers: () => ({
    data: [
      { id: 'receiver-1', name: 'Slack', type: 'SLACK' },
      { id: 'receiver-2', name: 'Incident webhook', type: 'WEBHOOK' },
    ],
  }),
}))

const createAlert = (overrides: Partial<AlertConfiguration> = {}): AlertConfiguration => ({
  id: 'alert-1',
  name: 'CPU Alert',
  tag: 'cpu',
  for_duration: 'PT5M',
  condition: { kind: 'BUILT', function: 'AVG', operator: 'ABOVE', threshold: 80, promql: '' },
  severity: 'MEDIUM' as AlertSeverity,
  alert_receiver_ids: ['receiver-1'],
  presentation: { summary: 'My description' },
  skipped: false,
  ...overrides,
})

const renderWithContext = async (
  alerts: AlertConfiguration[] = [],
  selectedMetrics: string[] = ['cpu'],
  props: { isEdit?: boolean } = {},
  contextOverrides: { submissionUnavailableReason?: string } = {}
) => {
  const mockSetCurrentStepIndex = jest.fn()
  const mockSetAlerts = jest.fn()
  const mockOnNavigateToMetric = jest.fn()
  const mockOnComplete = jest.fn()

  const Wrapper = ({ children }: { children: ReactNode }) => (
    <AlertingCreationFlowContext.Provider
      value={{
        organizationId: 'org-123',
        selectedMetrics,
        serviceId: 'service-123',
        serviceName: 'My Service',
        currentStepIndex: 0,
        setCurrentStepIndex: mockSetCurrentStepIndex,
        alerts,
        setAlerts: mockSetAlerts,
        totalSteps: selectedMetrics.length,
        containerName: 'container-1',
        ingressName: 'ingress-1',
        onNavigateToMetric: mockOnNavigateToMetric,
        onComplete: mockOnComplete,
        isLoading: false,
        ...contextOverrides,
      }}
    >
      {children}
    </AlertingCreationFlowContext.Provider>
  )

  let renderResult: ReturnType<typeof renderWithProviders> | undefined
  await act(async () => {
    renderResult = renderWithProviders(
      <Wrapper>
        <MetricConfigurationStep {...props} />
      </Wrapper>
    )
  })

  if (!renderResult) {
    throw new Error('Render result is undefined')
  }

  return {
    ...renderResult,
    mockSetAlerts,
    mockOnComplete,
  }
}

describe('MetricConfigurationStep', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('should render metric configuration form', async () => {
    await renderWithContext()

    await waitFor(() => {
      expect(screen.getByText('Alert conditions')).toBeInTheDocument()
      expect(screen.getByText('Configuration')).toBeInTheDocument()
      expect(screen.getByText('My Service')).toBeInTheDocument()
      expect(screen.getAllByText('Alert name').length).toBeGreaterThan(0)
      expect(screen.getByText('Severity')).toBeInTheDocument()
    })
  })

  it('should render metric and metric type selectors', async () => {
    await renderWithContext()

    await waitFor(() => {
      expect(screen.getAllByText('Metric').length).toBeGreaterThan(0)
      expect(screen.getByText('Trigger condition')).toBeInTheDocument()
      expect(screen.getByText('Duration')).toBeInTheDocument()
    })
  })

  it('should render query preview with metric category and service name', async () => {
    await renderWithContext()

    await waitFor(() => {
      const notificationTexts = screen.getAllByText(/SEND A NOTIFICATION WHEN/i)
      expect(notificationTexts.length).toBeGreaterThan(0)
      const cpuTexts = screen.getAllByText(/cpu/i)
      expect(cpuTexts.length).toBeGreaterThan(0)
      expect(screen.getByText(/My Service/)).toBeInTheDocument()
    })
  })

  it('should render create button in normal mode when on last metric', async () => {
    await renderWithContext()

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /create/i })).toBeInTheDocument()
    })
  })

  it('should render include button in normal mode when more metrics remain', async () => {
    await renderWithContext([], ['cpu', 'memory'])

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /include/i })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /skip this alert/i })).toBeInTheDocument()
    })
  })

  it('should render save button in edit mode', async () => {
    await renderWithContext([createAlert({ id: 'alert-1' })], ['cpu'], { isEdit: true })

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /save/i })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /skip this alert/i })).not.toBeInTheDocument()
    })
  })

  it('should not render previous button on first step', async () => {
    await renderWithContext([], ['cpu', 'memory'])

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /previous/i })).not.toBeInTheDocument()
    })
  })

  it('should enable create button when form is valid', async () => {
    const validAlert = createAlert({ tag: 'cpu' })
    await renderWithContext([validAlert])

    await waitFor(() => {
      const createButton = screen.getByRole('button', { name: /create/i })
      expect(createButton).toBeEnabled()
    })
  })

  it('should pre-fill form with existing alert data in edit mode', async () => {
    const existingAlert = createAlert({
      id: 'alert-1',
      tag: 'cpu',
      condition: { kind: 'BUILT', function: 'AVG', operator: 'BELOW', threshold: 50, promql: '' },
    })

    await renderWithContext([existingAlert], ['cpu'], { isEdit: true })

    await waitFor(() => {
      const thresholdInput = screen.getByDisplayValue('50')
      expect(thresholdInput).toBeInTheDocument()
    })
  })

  it('should offer webhook channels in the notification channels picker', async () => {
    const { userEvent, mockSetAlerts } = await renderWithContext([createAlert()], ['cpu'], { isEdit: true })

    await userEvent.click(screen.getByLabelText('Notification channels'))
    const webhookOption = await screen.findByText('Incident webhook')
    expect(webhookOption.querySelector('.fa-webhook')).toBeInTheDocument()

    await userEvent.click(webhookOption)
    await userEvent.click(screen.getByRole('button', { name: /save/i }))

    await waitFor(() =>
      expect(mockSetAlerts).toHaveBeenCalledWith([
        expect.objectContaining({ alert_receiver_ids: ['receiver-1', 'receiver-2'] }),
      ])
    )
  })

  describe('RDS metrics', () => {
    const rdsAlert = (tag: AlertConfiguration['tag'], threshold: number) =>
      createAlert({
        tag,
        condition: { kind: 'BUILT', function: 'NONE', operator: 'ABOVE', threshold, promql: '' },
      })

    it('limits the CPU threshold to 100%', async () => {
      const { userEvent } = await renderWithContext([rdsAlert('rds_cpu', 80)], ['rds_cpu'], { isEdit: true })

      const thresholdInput = screen.getByDisplayValue('80')
      await userEvent.clear(thresholdInput)
      await userEvent.type(thresholdInput, '150')

      await waitFor(() => expect(screen.getByRole('button', { name: /save/i })).toBeDisabled())
    })

    it('accepts a connection threshold above 100', async () => {
      const { userEvent } = await renderWithContext([rdsAlert('rds_connections', 300)], ['rds_connections'], {
        isEdit: true,
      })

      const thresholdInput = screen.getByDisplayValue('300')
      await userEvent.clear(thresholdInput)
      await userEvent.type(thresholdInput, '500')

      await waitFor(() => expect(screen.getByRole('button', { name: /save/i })).toBeEnabled())
    })

    it('rejects a negative threshold', async () => {
      const { userEvent } = await renderWithContext([rdsAlert('rds_connections', 300)], ['rds_connections'], {
        isEdit: true,
      })

      const thresholdInput = screen.getByDisplayValue('300')
      await userEvent.clear(thresholdInput)
      await userEvent.type(thresholdInput, '-1')

      await waitFor(() => expect(screen.getByRole('button', { name: /save/i })).toBeDisabled())
    })

    it('explains why the alert cannot be created and disables the submit button', async () => {
      await renderWithContext(
        [rdsAlert('rds_cpu', 80)],
        ['rds_cpu'],
        {},
        {
          submissionUnavailableReason: 'Enable CloudWatch metrics on this cluster to create RDS alerts.',
        }
      )

      expect(screen.getByRole('alert')).toHaveTextContent(
        'Enable CloudWatch metrics on this cluster to create RDS alerts.'
      )
      expect(screen.getByRole('button', { name: /create/i })).toBeDisabled()
    })
  })
})
