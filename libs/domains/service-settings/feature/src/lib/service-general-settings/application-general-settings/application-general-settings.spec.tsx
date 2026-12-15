import { wrapWithReactHookForm } from '__tests__/utils/wrap-with-react-hook-form'
import { BuildModeEnum } from 'qovery-typescript-axios'
import selectEvent from 'react-select-event'
import { getServiceGeneralDefaultValues } from '@qovery/domains/services/feature'
import { applicationFactoryMock, imageApplicationFactoryMock, organizationFactoryMock } from '@qovery/shared/factories'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { ApplicationGeneralSettings } from './application-general-settings'

jest.mock('@qovery/domains/organizations/feature', () => ({
  AnnotationSetting: () => null,
  EditGitRepositorySettings: () => <div>Git repository settings</div>,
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

describe('ApplicationGeneralSettings', () => {
  const service = applicationFactoryMock(1)[0]
  const imageApplication = imageApplicationFactoryMock(1)[0]
  const organization = organizationFactoryMock(1)[0]

  const renderSettings = (application = service) =>
    renderWithProviders(
      wrapWithReactHookForm(
        <ApplicationGeneralSettings
          service={application}
          organization={organization}
          openContainerRegistryCreateEditModal={jest.fn()}
        />,
        {
          defaultValues: {
            name: application.name,
            ...getServiceGeneralDefaultValues(application),
          },
        }
      )
    )

  const selectSource = (source: 'Git provider' | 'Container Registry') =>
    selectEvent.select(screen.getByLabelText('Application source'), source, { container: document.body })

  const expectGitApplicationForm = () => {
    expect(screen.getByText('Git repository settings')).toBeInTheDocument()
    expect(screen.getByText('Build and deploy')).toBeInTheDocument()
    expect(screen.getByText('Mode')).toBeInTheDocument()
    expect(screen.getByLabelText('Dockerfile path')).toBeInTheDocument()
    expect(screen.getByLabelText('Dockerfile stage (optional)')).toBeInTheDocument()
    expect(screen.getByText('Entrypoint and CMD inputs')).toBeInTheDocument()
    expect(screen.getByText('Auto-deploy section GIT')).toBeInTheDocument()
    expect(screen.queryByText('Git repository picker')).not.toBeInTheDocument()
    expect(screen.queryByText('Container registry settings')).not.toBeInTheDocument()
  }

  const expectImageApplicationForm = () => {
    expect(screen.getByText('Deploy')).toBeInTheDocument()
    expect(screen.getByText('Container registry settings')).toBeInTheDocument()
    expect(screen.getByText('Entrypoint and CMD inputs')).toBeInTheDocument()
    expect(screen.queryByText('Git repository settings')).not.toBeInTheDocument()
    expect(screen.queryByText('Git repository picker')).not.toBeInTheDocument()
    expect(screen.queryByText('Build and deploy')).not.toBeInTheDocument()
    expect(screen.queryByText('Mode')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Dockerfile path')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Dockerfile stage (optional)')).not.toBeInTheDocument()
    expect(screen.queryByText(/Auto-deploy section/)).not.toBeInTheDocument()
  }

  it('should render main sections', () => {
    renderSettings()

    expect(screen.getByText('General')).toBeInTheDocument()
    expect(screen.getByText('Source')).toBeInTheDocument()
    expect(screen.getByText('Build and deploy')).toBeInTheDocument()
  })

  it('should render the Git form, build settings and auto-deploy for a Git application', () => {
    renderSettings({ ...service, build_mode: BuildModeEnum.DOCKER })

    expect(screen.getByText('Git provider')).toBeInTheDocument()
    expectGitApplicationForm()
  })

  it('should render the registry image and no Git or build setting for an image application', () => {
    renderSettings(imageApplication)

    expect(screen.getByText('General')).toBeInTheDocument()
    expect(screen.getByText('Source')).toBeInTheDocument()
    expect(screen.getByText('Container Registry')).toBeInTheDocument()
    expectImageApplicationForm()
  })

  it('should show the image form, without auto-deploy, when a Git application switches to a registry image', async () => {
    renderSettings({ ...service, build_mode: BuildModeEnum.DOCKER })

    await selectSource('Container Registry')

    expect(screen.getByText('Container Registry')).toBeInTheDocument()
    expectImageApplicationForm()
  })

  it('should bring back the stored Git form when the switch to an image is undone', async () => {
    renderSettings({ ...service, build_mode: BuildModeEnum.DOCKER })

    await selectSource('Container Registry')
    await selectSource('Git provider')

    expect(screen.getByText('Git provider')).toBeInTheDocument()
    expectGitApplicationForm()
  })

  it('should let the user pick a repository and a Dockerfile when an image application switches to Git', async () => {
    renderSettings(imageApplication)

    await selectSource('Git provider')

    expect(screen.getByText('Git repository picker')).toBeInTheDocument()
    expect(screen.getByText('Build and deploy')).toBeInTheDocument()
    expect(screen.getByLabelText('Dockerfile path')).toHaveValue('Dockerfile')
    expect(screen.getByLabelText('Dockerfile stage (optional)')).toBeInTheDocument()
    expect(screen.getByText('Entrypoint and CMD inputs')).toBeInTheDocument()
    expect(screen.queryByText('Git repository settings')).not.toBeInTheDocument()
    expect(screen.queryByText('Container registry settings')).not.toBeInTheDocument()
    expect(screen.queryByText('Mode')).not.toBeInTheDocument()
    expect(screen.queryByText(/Auto-deploy section/)).not.toBeInTheDocument()
  })
})
