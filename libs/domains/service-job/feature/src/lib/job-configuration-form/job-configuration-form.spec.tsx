import { wrapWithReactHookForm } from '__tests__/utils/wrap-with-react-hook-form'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import selectEvent from 'react-select-event'
import { ServiceTypeEnum } from '@qovery/shared/enums'
import { type JobConfigureData, type JobGeneralData } from '@qovery/shared/interfaces'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { JobConfigurationForm, type JobConfigurationFormProps } from './job-configuration-form'

let mockKedaEnabled = false

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-1', environmentId: 'env-1' }),
}))

jest.mock('@qovery/domains/environments/feature', () => ({
  ...jest.requireActual('@qovery/domains/environments/feature'),
  useEnvironment: () => ({ data: { cluster_id: 'cluster-1' } }),
}))

jest.mock('@qovery/domains/clusters/feature', () => ({
  ...jest.requireActual('@qovery/domains/clusters/feature'),
  useCluster: () => ({ data: { id: 'cluster-1', keda: { enabled: mockKedaEnabled } } }),
}))

const props: JobConfigurationFormProps = {
  jobType: ServiceTypeEnum.CRON_JOB,
}

const defaultValues: JobConfigureData & Pick<JobGeneralData, 'image_entry_point' | 'cmd_arguments' | 'cmd'> = {
  port: 80,
  cmd: ['test'],
  nb_restarts: 0,
  schedule: '0 0 * * *',
  cmd_arguments: "['test']",
  event: 'test',
  image_entry_point: 'test',
  max_duration: 0,
}

// The settings page: saving refetches the job, whose trigger is then the saved one
function SavedTriggerForm() {
  const methods = useForm<JobConfigureData>({ defaultValues, mode: 'all' })
  const [savedTrigger, setSavedTrigger] = useState<'CRON' | 'KEDA'>('CRON')
  return (
    <FormProvider {...methods}>
      <JobConfigurationForm jobType={ServiceTypeEnum.CRON_JOB} savedTrigger={savedTrigger} />
      <button type="button" onClick={() => setSavedTrigger(methods.getValues('trigger') === 'KEDA' ? 'KEDA' : 'CRON')}>
        Save
      </button>
    </FormProvider>
  )
}

describe('JobConfigurationForm', () => {
  it('should render successfully', () => {
    const { baseElement } = renderWithProviders(
      wrapWithReactHookForm(<JobConfigurationForm {...props} />, {
        defaultValues,
      })
    )
    expect(baseElement).toBeTruthy()
  })

  describe('job is a lifecycle', () => {
    props.jobType = ServiceTypeEnum.LIFECYCLE_JOB

    it('should render 3 enabled box and 3 inputs', () => {
      renderWithProviders(
        wrapWithReactHookForm(<JobConfigurationForm jobType={ServiceTypeEnum.LIFECYCLE_JOB} />, {
          defaultValues,
        })
      )

      expect(screen.getAllByTestId('input-text')).toHaveLength(3)
      expect(screen.getAllByTestId('enabled-box')).toHaveLength(3)
    })
  })

  describe('job is a cron', () => {
    props.jobType = ServiceTypeEnum.CRON_JOB

    it('should render 4 inputs and 1 select', async () => {
      renderWithProviders(
        wrapWithReactHookForm(<JobConfigurationForm jobType={ServiceTypeEnum.CRON_JOB} />, {
          defaultValues,
        })
      )

      expect(screen.getAllByTestId('input-text')).toHaveLength(4)
      expect(screen.getByText('Timezone')).toBeInTheDocument()
    })

    it('should display the cron value in a human readable way', async () => {
      const { userEvent } = renderWithProviders(
        wrapWithReactHookForm(<JobConfigurationForm jobType={ServiceTypeEnum.CRON_JOB} />, {
          defaultValues,
        })
      )
      const inputSchedule = screen.getByLabelText('Schedule - Cron expression')

      await userEvent.clear(inputSchedule)
      await userEvent.type(inputSchedule, '9 * * * *')

      expect(await screen.findByText('At 9 minutes past the hour (Etc/UTC)')).toBeInTheDocument()
    })
  })

  describe('job trigger', () => {
    beforeEach(() => {
      mockKedaEnabled = false
    })

    it('should not offer KEDA when the cluster does not have it', () => {
      renderWithProviders(
        wrapWithReactHookForm(<JobConfigurationForm jobType={ServiceTypeEnum.CRON_JOB} />, { defaultValues })
      )

      expect(screen.queryByLabelText('Run this job')).not.toBeInTheDocument()
      expect(screen.getByLabelText('Schedule - Cron expression')).toBeInTheDocument()
    })

    it('should show the KEDA settings instead of the cron expression once KEDA is chosen', async () => {
      mockKedaEnabled = true
      renderWithProviders(
        wrapWithReactHookForm(<JobConfigurationForm jobType={ServiceTypeEnum.CRON_JOB} />, { defaultValues })
      )

      await selectEvent.select(screen.getByLabelText('Run this job'), 'Event-driven (KEDA)', {
        container: document.body,
      })

      expect(screen.getByLabelText('Max parallel jobs')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Add scaler' })).toBeInTheDocument()
      expect(screen.queryByLabelText('Schedule - Cron expression')).not.toBeInTheDocument()
    })

    it('should keep the KEDA settings of a job run by KEDA visible, and warn before switching it to cron', async () => {
      renderWithProviders(
        wrapWithReactHookForm(<JobConfigurationForm jobType={ServiceTypeEnum.CRON_JOB} savedTrigger="KEDA" />, {
          defaultValues: { ...defaultValues, trigger: 'KEDA', keda: { max_replica_count: 3 }, scalers: [] },
        })
      )

      expect(screen.getByLabelText('Max parallel jobs')).toHaveValue(3)

      await selectEvent.select(screen.getByLabelText('Run this job'), 'Cron schedule', {
        container: document.body,
      })

      expect(screen.getByText('Saving deletes the KEDA settings and scalers of this job.')).toBeInTheDocument()
    })

    it('should warn from the trigger saved last, not from the one the form started with', async () => {
      mockKedaEnabled = true
      const { userEvent } = renderWithProviders(<SavedTriggerForm />)

      await selectEvent.select(screen.getByLabelText('Run this job'), 'Event-driven (KEDA)', {
        container: document.body,
      })
      expect(screen.queryByText('Saving deletes the KEDA settings and scalers of this job.')).not.toBeInTheDocument()
      // Saved without leaving the page: the form keeps the values it started with
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      await selectEvent.select(screen.getByLabelText('Run this job'), 'Cron schedule', {
        container: document.body,
      })
      expect(screen.getByText('Saving deletes the KEDA settings and scalers of this job.')).toBeInTheDocument()
    })

    it('should not offer to change the trigger when the creation flow fixes it', () => {
      mockKedaEnabled = true
      renderWithProviders(
        wrapWithReactHookForm(<JobConfigurationForm jobType={ServiceTypeEnum.CRON_JOB} fixedTrigger="KEDA" />, {
          defaultValues: { ...defaultValues, trigger: 'KEDA', keda: { max_replica_count: 1 }, scalers: [] },
        })
      )

      expect(screen.queryByLabelText('Run this job')).not.toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'KEDA job scaling' })).toBeInTheDocument()
      expect(screen.getByLabelText('Max parallel jobs')).toBeInTheDocument()
    })

    it('should not offer KEDA to a lifecycle job', () => {
      mockKedaEnabled = true
      renderWithProviders(
        wrapWithReactHookForm(<JobConfigurationForm jobType={ServiceTypeEnum.LIFECYCLE_JOB} />, { defaultValues })
      )

      expect(screen.queryByLabelText('Run this job')).not.toBeInTheDocument()
    })
  })
})
