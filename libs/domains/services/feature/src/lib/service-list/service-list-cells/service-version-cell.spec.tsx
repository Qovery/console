import { type Helm, type Terraform } from '@qovery/domains/services/data-access'
import { isContainerGitSource } from '@qovery/shared/enums'
import {
  applicationFactoryMock,
  containerFactoryMock,
  gitContainerFactoryMock,
  imageApplicationFactoryMock,
} from '@qovery/shared/factories'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { useBlueprintUpdate } from '../../hooks/use-blueprint-update/use-blueprint-update'
import { ServiceVersionCell } from './service-version-cell'

jest.mock('../../hooks/use-blueprint-update/use-blueprint-update', () => ({
  useBlueprintUpdate: jest.fn(),
}))

jest.mock('../../hooks/use-commits/use-commits', () => ({
  useCommits: () => ({ data: [], isLoading: false, error: null }),
}))

const blueprintService = {
  id: 'service-id',
  name: 'AWS S3 Bucket',
  service_type: 'TERRAFORM',
  serviceType: 'TERRAFORM',
  icon_uri: 'app://qovery-console/s3',
  environment: { id: 'environment-id' },
  blueprint_id: 'blueprint-id',
  tag: 'AWS/s3/1.2.3',
  terraform_files_source: {
    git: {
      git_repository: {
        provider: 'GITHUB',
        url: 'https://github.com/qovery-blueprints/s3.git',
        name: 'qovery-blueprints/s3',
      },
    },
  },
} as Terraform

const helmBlueprintService = {
  id: 'helm-service-id',
  name: 'Redis',
  service_type: 'HELM',
  serviceType: 'HELM',
  icon_uri: 'app://qovery-console/redis',
  environment: { id: 'environment-id' },
  blueprint_id: 'blueprint-id',
  source: {
    repository: {
      repository: { name: 'bitnami', url: 'https://charts.bitnami.com/bitnami' },
      chart_name: 'redis',
      chart_version: '25.3.11',
    },
  },
} as Helm

// The engine pins a terraform blueprint's generated service to the blueprint tag as its git branch.
const withBlueprintTag = (service: Terraform, tag: string) =>
  ({
    ...service,
    terraform_files_source: {
      git: { git_repository: { ...service.terraform_files_source?.git?.git_repository, branch: tag } },
    },
  }) as Terraform

describe('ServiceVersionCell', () => {
  it.each([
    { isUpToDate: true, status: 'Blueprint is up to date' },
    { isUpToDate: false, status: 'Blueprint update available' },
  ])('renders the $status state for a blueprint service', ({ isUpToDate, status }) => {
    jest.mocked(useBlueprintUpdate).mockReturnValue({
      data: { is_up_to_date: isUpToDate, current_tag: 'AWS/mysql/8/2.3.4' },
      isLoading: false,
    } as ReturnType<typeof useBlueprintUpdate>)

    renderWithProviders(<ServiceVersionCell service={blueprintService} />)

    expect(useBlueprintUpdate).toHaveBeenCalledWith({ blueprintId: 'blueprint-id' })
    expect(screen.getByText('qovery-blueprints/s3')).toBeInTheDocument()
    expect(screen.getByText('v8')).toBeInTheDocument()
    expect(screen.getByText(status)).toBeInTheDocument()
  })

  it('does not render the default service version', () => {
    jest.mocked(useBlueprintUpdate).mockReturnValue({
      data: { is_up_to_date: true, current_tag: 'AWS/mysql/default/2.3.4' },
      isLoading: false,
    } as ReturnType<typeof useBlueprintUpdate>)

    renderWithProviders(<ServiceVersionCell service={blueprintService} />)

    expect(screen.queryByText('vdefault')).not.toBeInTheDocument()
  })

  it('flags a blueprint service pinned to a prerelease tag', () => {
    jest.mocked(useBlueprintUpdate).mockReturnValue({
      data: { is_up_to_date: false, current_tag: 'AWS/mysql/8/2.4.0-pr45.a1b2c3d-rc' },
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useBlueprintUpdate>)

    renderWithProviders(<ServiceVersionCell service={blueprintService} />)

    expect(screen.getByText('RC test')).toBeInTheDocument()
    expect(screen.queryByText('v8')).not.toBeInTheDocument()
    expect(screen.queryByText('Blueprint update available')).not.toBeInTheDocument()
  })

  it('falls back to the pinned git branch when the update check cannot resolve the tag', () => {
    jest.mocked(useBlueprintUpdate).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
    } as ReturnType<typeof useBlueprintUpdate>)

    renderWithProviders(
      <ServiceVersionCell service={withBlueprintTag(blueprintService, 'AWS/s3/default/1.3.0-pr45.a1b2c3d-rc')} />
    )

    expect(screen.getByText('RC test')).toBeInTheDocument()
  })

  // react-query keeps the last successful data when a refetch fails, and `update-service-rc`
  // repoints a live service onto a tag the catalog cannot resolve.
  it('ignores a cached update once the check starts failing', () => {
    jest.mocked(useBlueprintUpdate).mockReturnValue({
      data: { is_up_to_date: false, current_tag: 'AWS/s3/default/1.2.3', latest_tag: 'AWS/s3/default/1.3.0' },
      isLoading: false,
      isError: true,
    } as ReturnType<typeof useBlueprintUpdate>)

    renderWithProviders(
      <ServiceVersionCell service={withBlueprintTag(blueprintService, 'AWS/s3/default/1.3.0-pr45.a1b2c3d-rc')} />
    )

    expect(screen.getByText('RC test')).toBeInTheDocument()
    expect(screen.queryByText('Blueprint update available')).not.toBeInTheDocument()
  })

  it('drops a stale update action for a released tag the check can no longer resolve', () => {
    jest.mocked(useBlueprintUpdate).mockReturnValue({
      data: { is_up_to_date: false, current_tag: 'AWS/mysql/8/2.3.4', latest_tag: 'AWS/mysql/8/2.4.0' },
      isLoading: false,
      isError: true,
    } as ReturnType<typeof useBlueprintUpdate>)

    renderWithProviders(<ServiceVersionCell service={withBlueprintTag(blueprintService, 'AWS/mysql/8/2.3.4')} />)

    expect(screen.queryByText('Blueprint update available')).not.toBeInTheDocument()
    expect(screen.queryByText('RC test')).not.toBeInTheDocument()
    // The major still comes off the pinned branch, so it survives the check failing.
    expect(screen.getByText('v8')).toBeInTheDocument()
  })

  it('shows no version when the check fails and the pinned branch is not a blueprint tag', () => {
    jest.mocked(useBlueprintUpdate).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
    } as ReturnType<typeof useBlueprintUpdate>)

    renderWithProviders(<ServiceVersionCell service={withBlueprintTag(blueprintService, 'AWS/s3/1.2.3')} />)

    // Reading that by position would render "vs3".
    expect(screen.queryByText('vs3')).not.toBeInTheDocument()
    expect(screen.getByText('qovery-blueprints/s3')).toBeInTheDocument()
  })

  it('does not flag a released blueprint the catalog no longer publishes', () => {
    jest.mocked(useBlueprintUpdate).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
    } as ReturnType<typeof useBlueprintUpdate>)

    renderWithProviders(<ServiceVersionCell service={withBlueprintTag(blueprintService, 'AWS/s3/default/1.2.3')} />)

    expect(screen.getByText('qovery-blueprints/s3')).toBeInTheDocument()
    expect(screen.queryByText('RC test')).not.toBeInTheDocument()
  })

  it('shows the service catalog as the target of a helm blueprint, not its chart repository', () => {
    jest.mocked(useBlueprintUpdate).mockReturnValue({
      data: { is_up_to_date: true, current_tag: 'HELM/redis/8/1.1.0' },
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useBlueprintUpdate>)

    renderWithProviders(<ServiceVersionCell service={helmBlueprintService} />)

    expect(screen.getByRole('link', { name: 'Qovery/service-catalog' })).toHaveAttribute(
      'href',
      'https://github.com/Qovery/service-catalog.git'
    )
    expect(screen.queryByText('bitnami')).not.toBeInTheDocument()
    expect(screen.getByText('redis')).toBeInTheDocument()
  })

  it('keeps the chart repository of a helm service that no blueprint created', () => {
    const { blueprint_id: _, ...helmService } = helmBlueprintService

    renderWithProviders(<ServiceVersionCell service={helmService as Helm} />)

    expect(screen.getByText('bitnami')).toBeInTheDocument()
    expect(screen.queryByText('Qovery/service-catalog')).not.toBeInTheDocument()
  })

  it('shows a helm blueprint chart version read-only when the update check cannot answer', () => {
    jest.mocked(useBlueprintUpdate).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
    } as ReturnType<typeof useBlueprintUpdate>)

    renderWithProviders(<ServiceVersionCell service={helmBlueprintService} />)

    expect(screen.getByText('25.3.11')).toBeInTheDocument()
    expect(screen.queryByText('RC test')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Deploy from another version' })).not.toBeInTheDocument()
  })

  it('replaces the chart version actions of a helm blueprint service on a prerelease tag', () => {
    jest.mocked(useBlueprintUpdate).mockReturnValue({
      data: { is_up_to_date: false, current_tag: 'HELM/redis/7/1.1.0-pr45.a1b2c3d-rc' },
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useBlueprintUpdate>)

    renderWithProviders(<ServiceVersionCell service={helmBlueprintService} />)

    expect(screen.getByText('RC test')).toBeInTheDocument()
    expect(screen.queryByText('25.3.11')).not.toBeInTheDocument()
  })

  it('keeps the chart version actions of a helm blueprint service on a released tag', () => {
    jest.mocked(useBlueprintUpdate).mockReturnValue({
      data: { is_up_to_date: true, current_tag: 'HELM/redis/8/1.1.0' },
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useBlueprintUpdate>)

    renderWithProviders(<ServiceVersionCell service={helmBlueprintService} />)

    expect(screen.getByText('25.3.11')).toBeInTheDocument()
    expect(screen.queryByText('RC test')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Deploy from another version' })).toBeInTheDocument()
  })

  it('renders a helm blueprint chart version without waiting on the update check', () => {
    jest.mocked(useBlueprintUpdate).mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
    } as ReturnType<typeof useBlueprintUpdate>)

    renderWithProviders(<ServiceVersionCell service={helmBlueprintService} />)

    expect(screen.getByText('25.3.11')).toBeInTheDocument()
    // The check may still come back saying this is a prerelease pin.
    expect(screen.queryByRole('button', { name: 'Deploy from another version' })).not.toBeInTheDocument()
  })

  it('opens the blueprint update confirmation modal when no input is required', async () => {
    jest.mocked(useBlueprintUpdate).mockReturnValue({
      data: {
        is_up_to_date: false,
        current_tag: 'AWS/s3/1.2.3',
        latest_tag: 'AWS/s3/2.0.0',
        new_required_values: [],
        new_optional_values: [],
        now_required_values: [],
        updated_values: [],
        removed_values: [],
        engine_diff: { updated_values: [] },
      },
      isLoading: false,
    } as ReturnType<typeof useBlueprintUpdate>)

    const { userEvent } = renderWithProviders(<ServiceVersionCell service={blueprintService} />)

    await userEvent.click(screen.getByRole('button', { name: 'Blueprint update available' }))

    expect(
      await screen.findByRole('heading', { name: 'AWS S3 Bucket blueprint update from 1.2.3 to 2.0.0' })
    ).toBeInTheDocument()
    expect(
      screen.queryByText('No configuration input is required. Continue to preview the update.')
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Preview changes' })).toBeInTheDocument()
  })

  it('shows the image and the image version action for an image container', () => {
    const container = containerFactoryMock(1)[0]

    renderWithProviders(<ServiceVersionCell service={container} />)

    expect(screen.getByText(container.image_name)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Deploy from another version' })).toBeInTheDocument()
  })

  it('shows the Git source, deployed commit and commit picker of a Git container without its image', () => {
    const container = gitContainerFactoryMock(1)[0]

    renderWithProviders(<ServiceVersionCell service={container} />)

    expect(screen.getByText('qovery/console')).toBeInTheDocument()
    expect(screen.getByText('main')).toBeInTheDocument()
    expect(screen.getByText('4f3a1c2')).toBeInTheDocument()
    expect(screen.queryByText(container.image_name)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Deploy from another version' })).toBeInTheDocument()
  })

  it('shows no commit for a Git container that has not been built from Git yet', () => {
    const container = gitContainerFactoryMock(1)[0]
    if (!isContainerGitSource(container.source)) throw new Error('The Git container factory must have a Git source')
    const notYetBuiltContainer = {
      ...container,
      source: { git_repository: { ...container.source.git_repository, deployed_commit_id: undefined } },
    }

    renderWithProviders(<ServiceVersionCell service={notYetBuiltContainer} />)

    expect(screen.getByText('qovery/console')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Deploy from another version' })).not.toBeInTheDocument()
  })

  it('shows the image, the tag and the image version action for an image application', () => {
    const application = imageApplicationFactoryMock(1)[0]

    renderWithProviders(<ServiceVersionCell service={application} />)

    expect(screen.getByText('docker hub')).toBeInTheDocument()
    expect(screen.getByText('qovery/console')).toBeInTheDocument()
    expect(screen.getByText('1.4.2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Deploy from another version' })).toBeInTheDocument()
  })

  it('shows the Git source of a Git application without a registry image', () => {
    const application = applicationFactoryMock(1)[0]

    renderWithProviders(<ServiceVersionCell service={application} />)

    expect(screen.getByText(application.git_repository?.name ?? '')).toBeInTheDocument()
    expect(screen.getByText(application.git_repository?.branch ?? '')).toBeInTheDocument()
    expect(screen.queryByText('docker hub')).not.toBeInTheDocument()
    expect(screen.queryByText('qovery/console')).not.toBeInTheDocument()
  })
})
