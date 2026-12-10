import { wrapWithReactHookForm } from '__tests__/utils/wrap-with-react-hook-form'
import selectEvent from 'react-select-event'
import { type Job } from '@qovery/domains/services/data-access'
import { getServiceGeneralDefaultValues } from '@qovery/domains/services/feature'
import { cronjobFactoryMock, lifecycleJobFactoryMock, organizationFactoryMock } from '@qovery/shared/factories'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { JobGeneralSettings } from './job-general-settings'

jest.mock('@qovery/domains/organizations/feature', () => ({
  AnnotationSetting: () => null,
  EditGitRepositorySettings: ({ rootPathLabel }: { rootPathLabel?: string }) => (
    <div>{`Git repository settings ${rootPathLabel ?? ''}`}</div>
  ),
  GitRepositorySettings: () => <div>Git repository picker</div>,
  LabelSetting: () => null,
}))

jest.mock('@qovery/domains/services/feature', () => ({
  ...jest.requireActual('@qovery/domains/services/feature'),
  AutoDeploySection: ({ source }: { source: string }) => <div>{`Auto-deploy section ${source}`}</div>,
  EntrypointCmdInputs: () => <div>Entrypoint and CMD inputs</div>,
  GeneralContainerSettings: () => <div>Container registry settings</div>,
  GeneralSetting: () => null,
}))

describe('JobGeneralSettings', () => {
  const gitCronJob = cronjobFactoryMock(1)[0]
  const imageCronJob = cronjobFactoryMock(1, true)[0]
  const gitLifecycleJob = lifecycleJobFactoryMock(1)[0]
  const imageLifecycleJob = lifecycleJobFactoryMock(1, true)[0]
  const organization = organizationFactoryMock(1)[0]

  const withLifecycleType = (job: Job, lifecycleType: 'GENERIC' | 'TERRAFORM' | 'CLOUDFORMATION') =>
    ({ ...job, schedule: { ...job.schedule, lifecycle_type: lifecycleType } }) as Job

  const renderSettings = (job: Job) =>
    renderWithProviders(
      wrapWithReactHookForm(
        <JobGeneralSettings
          service={job}
          organization={organization}
          openContainerRegistryCreateEditModal={jest.fn()}
        />,
        {
          defaultValues: {
            name: job.name,
            ...getServiceGeneralDefaultValues(job),
          },
        }
      )
    )

  const selectSource = (source: 'Git provider' | 'Container Registry') =>
    selectEvent.select(screen.getByLabelText('Application source'), source, { container: document.body })

  it('should render main sections', () => {
    renderSettings(gitCronJob)

    expect(screen.getByText('General')).toBeInTheDocument()
    expect(screen.getByText('Source')).toBeInTheDocument()
  })

  it('should render the Git form, build settings and auto-deploy for a Git cron job', () => {
    renderSettings(gitCronJob)

    expect(screen.getByText('Git provider')).toBeInTheDocument()
    expect(screen.getByText(/Git repository settings/)).toBeInTheDocument()
    expect(screen.getByText('Build and deploy')).toBeInTheDocument()
    expect(screen.getByText('Mode')).toBeInTheDocument()
    expect(screen.getByLabelText('Dockerfile path')).toBeInTheDocument()
    expect(screen.getByText('Entrypoint and CMD inputs')).toBeInTheDocument()
    expect(screen.getByText('Auto-deploy section GIT')).toBeInTheDocument()
    expect(screen.queryByText('Container registry settings')).not.toBeInTheDocument()
  })

  it('should keep the Dockerfile out of the general settings of a Git lifecycle job', () => {
    renderSettings(withLifecycleType(gitLifecycleJob, 'TERRAFORM'))

    expect(screen.getByText('Git repository settings Manifest folder path')).toBeInTheDocument()
    expect(screen.getByText('Build and deploy')).toBeInTheDocument()
    expect(screen.queryByLabelText('Dockerfile path')).not.toBeInTheDocument()
    expect(screen.queryByText('Entrypoint and CMD inputs')).not.toBeInTheDocument()
    expect(screen.getByText('Auto-deploy section GIT')).toBeInTheDocument()
  })

  it('should render the registry image and its auto-deploy for an image job', () => {
    renderSettings(imageCronJob)

    expect(screen.getByText('Container Registry')).toBeInTheDocument()
    expect(screen.getByText('Container registry settings')).toBeInTheDocument()
    expect(screen.getByText('Deploy')).toBeInTheDocument()
    expect(screen.getByText('Auto-deploy section CONTAINER_REGISTRY')).toBeInTheDocument()
    expect(screen.queryByText(/Git repository/)).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Dockerfile path')).not.toBeInTheDocument()
  })

  it('should show the image form when a Git job switches to a registry image', async () => {
    renderSettings(gitCronJob)

    await selectSource('Container Registry')

    expect(screen.getByText('Container registry settings')).toBeInTheDocument()
    expect(screen.getByText('Deploy')).toBeInTheDocument()
    expect(screen.getByText('Entrypoint and CMD inputs')).toBeInTheDocument()
    expect(screen.queryByText(/Git repository/)).not.toBeInTheDocument()
    expect(screen.queryByText('Mode')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Dockerfile path')).not.toBeInTheDocument()
    expect(screen.queryByText(/Auto-deploy section/)).not.toBeInTheDocument()
  })

  it('should bring back the stored Git form when the switch to an image is undone', async () => {
    renderSettings(gitCronJob)

    await selectSource('Container Registry')
    await selectSource('Git provider')

    expect(screen.getByText(/Git repository settings/)).toBeInTheDocument()
    expect(screen.getByText('Mode')).toBeInTheDocument()
    expect(screen.getByText('Auto-deploy section GIT')).toBeInTheDocument()
    expect(screen.queryByText('Git repository picker')).not.toBeInTheDocument()
  })

  it.each([
    ['cron', imageCronJob],
    ['lifecycle', imageLifecycleJob],
  ])('should let the user pick a repository and a Dockerfile when an image %s job switches to Git', async (_, job) => {
    renderSettings(job)

    await selectSource('Git provider')

    expect(screen.getByText('Git repository picker')).toBeInTheDocument()
    expect(screen.getByText('Build and deploy')).toBeInTheDocument()
    expect(screen.getByLabelText('Dockerfile path')).toHaveValue('Dockerfile')
    expect(screen.getByLabelText('Dockerfile stage (optional)')).toBeInTheDocument()
    expect(screen.queryByText('Container registry settings')).not.toBeInTheDocument()
    expect(screen.queryByText(/Auto-deploy section/)).not.toBeInTheDocument()
  })

  it.each(['TERRAFORM', 'CLOUDFORMATION'] as const)(
    'should keep the Git source of a %s lifecycle job, as at creation',
    (lifecycleType) => {
      renderSettings(withLifecycleType(gitLifecycleJob, lifecycleType))

      expect(screen.getByLabelText('Application source')).toBeDisabled()
    }
  )

  it('should let a generic lifecycle job switch its source', () => {
    renderSettings(withLifecycleType(gitLifecycleJob, 'GENERIC'))

    expect(screen.getByLabelText('Application source')).toBeEnabled()
  })
})
