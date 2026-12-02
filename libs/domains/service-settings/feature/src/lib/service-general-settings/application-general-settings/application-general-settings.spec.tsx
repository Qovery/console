import { wrapWithReactHookForm } from '__tests__/utils/wrap-with-react-hook-form'
import { BuildModeEnum } from 'qovery-typescript-axios'
import { applicationFactoryMock, imageApplicationFactoryMock, organizationFactoryMock } from '@qovery/shared/factories'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { ApplicationGeneralSettings } from './application-general-settings'

jest.mock('@qovery/domains/organizations/feature', () => ({
  AnnotationSetting: () => null,
  EditGitRepositorySettings: () => <div>Git repository settings</div>,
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
            build_mode: application.build_mode,
            dockerfile_path: application.dockerfile_path ?? 'Dockerfile',
          },
        }
      )
    )

  it('should render main sections', () => {
    renderSettings()

    expect(screen.getByText('General')).toBeInTheDocument()
    expect(screen.getByText('Source')).toBeInTheDocument()
    expect(screen.getByText('Build and deploy')).toBeInTheDocument()
  })

  it('should render the Git form, build settings and auto-deploy for a Git application', () => {
    renderSettings({ ...service, build_mode: BuildModeEnum.DOCKER })

    expect(screen.getByText('Git repository settings')).toBeInTheDocument()
    expect(screen.getByText('Mode')).toBeInTheDocument()
    expect(screen.getByLabelText('Dockerfile path')).toBeInTheDocument()
    expect(screen.getByLabelText('Dockerfile stage (optional)')).toBeInTheDocument()
    expect(screen.getByText('Entrypoint and CMD inputs')).toBeInTheDocument()
    expect(screen.getByText('Auto-deploy section GIT')).toBeInTheDocument()
    expect(screen.queryByText('Container registry settings')).not.toBeInTheDocument()
  })

  it('should render the registry image and no Git or build setting for an image application', () => {
    renderSettings(imageApplication)

    expect(screen.getByText('General')).toBeInTheDocument()
    expect(screen.getByText('Source')).toBeInTheDocument()
    expect(screen.getByText('Deploy')).toBeInTheDocument()
    expect(screen.getByText('Container registry settings')).toBeInTheDocument()
    expect(screen.getByText('Entrypoint and CMD inputs')).toBeInTheDocument()
    expect(screen.queryByText('Git repository settings')).not.toBeInTheDocument()
    expect(screen.queryByText('Build and deploy')).not.toBeInTheDocument()
    expect(screen.queryByText('Mode')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Dockerfile path')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Dockerfile stage (optional)')).not.toBeInTheDocument()
    expect(screen.queryByText(/Auto-deploy section/)).not.toBeInTheDocument()
  })
})
