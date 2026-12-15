import { type Job } from '@qovery/domains/services/data-access'
import * as servicesDomain from '@qovery/domains/services/feature'
import { cronjobFactoryMock, lifecycleJobFactoryMock } from '@qovery/shared/factories'
import { Section } from '@qovery/shared/ui'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { JobConfiguration } from './job-configuration'

const useServiceSpy = jest.spyOn(servicesDomain, 'useService') as jest.Mock
const useEditServiceSpy = jest.spyOn(servicesDomain, 'useEditService') as jest.Mock

const mockJobApplication = cronjobFactoryMock(1)[0] as Job
const mockLifecycleJobApplication = lifecycleJobFactoryMock(1)[0] as Job
const mockEditService = jest.fn()

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({
    organizationId: 'org-1',
    projectId: 'project-1',
    environmentId: 'env-1',
    serviceId: 'service-1',
  }),
}))

// The Monaco code editor doesn't run in jsdom: a textarea stands in for the scaler configuration
jest.mock('@qovery/shared/ui', () => ({
  ...jest.requireActual('@qovery/shared/ui'),
  CodeEditor: ({ value, onChange }: { value?: string; onChange?: (value?: string) => void }) => (
    <textarea data-testid="code-editor" value={value} onChange={(event) => onChange?.(event.target.value)} />
  ),
}))

jest.mock('@qovery/domains/environments/feature', () => ({
  ...jest.requireActual('@qovery/domains/environments/feature'),
  useEnvironment: () => ({ data: { cluster_id: 'cluster-1' } }),
}))

jest.mock('@qovery/domains/clusters/feature', () => ({
  ...jest.requireActual('@qovery/domains/clusters/feature'),
  useCluster: () => ({ data: { id: 'cluster-1', keda: { enabled: true } } }),
}))

const render = () => {
  return renderWithProviders(
    <Section>
      <JobConfiguration />
    </Section>
  )
}

describe('PageSettingsPortsFeature with CRON JOB service', () => {
  beforeEach(() => {
    useServiceSpy.mockReturnValue({
      data: mockJobApplication,
    })
    useEditServiceSpy.mockReturnValue({
      mutate: mockEditService,
      isLoading: false,
    })
  })

  it('should call edit service with correct payload', async () => {
    const { userEvent } = render()

    const inputCron = screen.getByLabelText('Schedule - Cron expression')
    const inputNbRestarts = screen.getByLabelText('Number of restarts')
    const inputMaxDuration = screen.getByLabelText('Max duration in seconds')
    const inputPort = screen.getByLabelText('Port')

    await userEvent.clear(inputCron)
    await userEvent.type(inputCron, '9 * * * *')

    await userEvent.clear(inputNbRestarts)
    await userEvent.type(inputNbRestarts, '12')

    await userEvent.clear(inputMaxDuration)
    await userEvent.type(inputMaxDuration, '123')

    await userEvent.clear(inputPort)
    await userEvent.type(inputPort, '123')

    const submitButton = screen.getByRole('button', { name: 'Save' })
    expect(submitButton).toBeEnabled()

    await userEvent.click(submitButton)

    expect(mockEditService.mock.calls[0][0].payload.schedule).toEqual({
      cronjob: {
        arguments: [],
        entrypoint: '/',
        scheduled_at: '9 * * * *',
        timezone: 'UTC',
      },
    })
    expect(mockEditService.mock.calls[0][0].payload.max_duration_seconds).toBe('123')
    expect(mockEditService.mock.calls[0][0].payload.max_nb_restart).toBe('12')
    expect(mockEditService.mock.calls[0][0].payload.port).toBe('123')
  })
})

describe('PageSettingsPortsFeature with LIFECYCLE JOB service', () => {
  beforeEach(() => {
    useServiceSpy.mockReturnValue({
      data: mockLifecycleJobApplication,
    })
    useEditServiceSpy.mockReturnValue({
      mutate: mockEditService,
      isLoading: false,
    })
  })
  it('should call edit service with correct payload', async () => {
    const { userEvent } = render()

    const checkboxDelete = screen.getByLabelText('Delete')
    await userEvent.click(checkboxDelete)

    const entrypoints = screen.getAllByLabelText('Image Entrypoint')
    const cmds = screen.getAllByLabelText('CMD Arguments')

    await userEvent.clear(entrypoints[0])
    await userEvent.type(entrypoints[0], '/')

    await userEvent.clear(cmds[0])

    const inputNbRestarts = screen.getByLabelText('Number of restarts')
    const inputMaxDuration = screen.getByLabelText('Max duration in seconds')
    const inputPort = screen.getByLabelText('Port')

    await userEvent.clear(inputNbRestarts)
    await userEvent.type(inputNbRestarts, '12')

    await userEvent.clear(inputMaxDuration)
    await userEvent.type(inputMaxDuration, '123')

    await userEvent.clear(inputPort)
    await userEvent.type(inputPort, '123')

    const submitButton = screen.getByRole('button', { name: 'Save' })
    await userEvent.click(submitButton)

    // The factory job runs on start, stop and delete: clicking Delete turns it off
    await waitFor(() => {
      expect(mockEditService.mock.calls[0][0].payload.schedule).toEqual({
        lifecycle_type: undefined,
        on_start: {
          entrypoint: '/',
          arguments: undefined,
        },
        on_stop: {
          entrypoint: undefined,
          arguments: undefined,
        },
        on_delete: undefined,
      })

      expect(mockEditService.mock.calls[0][0].payload.max_duration_seconds).toBe('123')
      expect(mockEditService.mock.calls[0][0].payload.max_nb_restart).toBe('12')
      expect(mockEditService.mock.calls[0][0].payload.port).toBe('123')
    })
  })
})

describe('PageSettingsPortsFeature with a job run by KEDA', () => {
  const kedaSchedule = {
    entrypoint: '/app/worker',
    arguments: ['--queue', 'orders'],
    polling_interval_seconds: 30,
    max_replica_count: 2,
    scalers: [
      {
        id: 'scaler-1',
        created_at: '2026-12-01T00:00:00Z',
        scaler_type: 'aws-sqs-queue',
        enabled: true,
        role: 'PRIMARY',
        config_yaml: 'metadata:\n  queueLength: "5"',
      },
    ],
  }
  const mockKedaJob = { ...mockJobApplication, job_type: 'KEDA', schedule: { keda: kedaSchedule } } as unknown as Job

  beforeEach(() => {
    mockEditService.mockClear()
    useServiceSpy.mockReturnValue({
      data: mockKedaJob,
    })
    useEditServiceSpy.mockReturnValue({
      mutate: mockEditService,
      isLoading: false,
    })
  })

  it('should save the KEDA settings, keeping the scaler id and the command of the job', async () => {
    const { userEvent } = render()

    const inputMaxParallelJobs = screen.getByLabelText('Max parallel jobs')
    await userEvent.clear(inputMaxParallelJobs)
    await userEvent.type(inputMaxParallelJobs, '4')

    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(mockEditService.mock.calls[0][0].payload.schedule).toEqual({
        keda: {
          entrypoint: '/app/worker',
          arguments: ['--queue', 'orders'],
          max_replica_count: 4,
          min_replica_count: null,
          polling_interval_seconds: 30,
          successful_jobs_history_limit: null,
          failed_jobs_history_limit: null,
          scaling_strategy: null,
          multiple_scalers_calculation: null,
          scalers: [
            {
              id: 'scaler-1',
              scaler_type: 'aws-sqs-queue',
              enabled: true,
              role: 'PRIMARY',
              config_json: undefined,
              config_yaml: 'metadata:\n  queueLength: "5"',
              trigger_authentication: undefined,
            },
          ],
        },
      })
    })
  })

  it('should not save a job run by KEDA without a scaler', async () => {
    useServiceSpy.mockReturnValue({
      data: { ...mockKedaJob, schedule: { keda: { ...kedaSchedule, scalers: [] } } },
    })
    render()

    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it.each([
    ['a type', { scaler_type: '' }],
    ['a configuration', { config_yaml: '   ' }],
  ])('should not save a job run by KEDA whose only scaler has no %s', (_, incomplete) => {
    useServiceSpy.mockReturnValue({
      data: {
        ...mockKedaJob,
        schedule: { keda: { ...kedaSchedule, scalers: [{ ...kedaSchedule.scalers[0], ...incomplete }] } },
      },
    })
    render()

    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })
})

describe('JobConfiguration with a KEDA job', () => {
  const kedaScaler = (id: string, overrides: Record<string, unknown> = {}) => ({
    id,
    created_at: '',
    scaler_type: 'aws-sqs-queue',
    enabled: true,
    role: 'PRIMARY',
    config_yaml: `metadata:\n  queueURL: ${id}`,
    ...overrides,
  })
  const mockKedaJob = {
    ...mockJobApplication,
    job_type: 'KEDA',
    schedule: {
      keda: {
        entrypoint: '/app/worker',
        arguments: ['--once'],
        polling_interval_seconds: 30,
        max_replica_count: 5,
        scalers: [
          kedaScaler('scaler-1'),
          // A safety scaler turned off outside the console
          kedaScaler('scaler-2', { scaler_type: 'prometheus', enabled: false, role: 'SAFETY' }),
        ],
      },
    },
  } as unknown as Job

  beforeEach(() => {
    mockEditService.mockClear()
    useServiceSpy.mockReturnValue({ data: mockKedaJob })
    useEditServiceSpy.mockReturnValue({ mutate: mockEditService, isLoading: false })
  })

  it('should send back the enabled and role of each existing scaler', async () => {
    const { userEvent } = render()

    const pollingInterval = screen.getByLabelText('Polling interval (seconds)')
    await userEvent.clear(pollingInterval)
    await userEvent.type(pollingInterval, '60')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    const { scalers } = mockEditService.mock.calls[0][0].payload.schedule.keda
    expect(
      scalers.map(({ id, enabled, role }: { id: string; enabled: boolean; role: string }) => [id, enabled, role])
    ).toEqual([
      ['scaler-1', true, 'PRIMARY'],
      ['scaler-2', false, 'SAFETY'],
    ])
  })

  it('keeps the second scaler’s values when the first scaler is removed', async () => {
    const { userEvent } = render()
    const auth = 'secretTargetRef: []'
    await userEvent.click(screen.getAllByTestId('code-editor')[3])
    await userEvent.paste(auth)
    await userEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0])

    expect(screen.getByLabelText('Scaler Type')).toHaveValue('prometheus')
    const [configEditor, authEditor] = screen.getAllByTestId('code-editor')
    expect(configEditor).toHaveValue('metadata:\n  queueURL: scaler-2')
    expect(authEditor).toHaveValue(auth)

    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(mockEditService.mock.calls[0][0].payload.schedule.keda.scalers).toEqual([
      expect.objectContaining({
        id: 'scaler-2',
        scaler_type: 'prometheus',
        config_yaml: 'metadata:\n  queueURL: scaler-2',
        trigger_authentication: { config_yaml: auth },
      }),
    ])
  })

  it('should show an error on a scaler without a configuration, instead of dropping it', async () => {
    const { userEvent } = render()

    await userEvent.clear(screen.getAllByTestId('code-editor')[2])

    expect(await screen.findByText('A configuration is required.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })
})
