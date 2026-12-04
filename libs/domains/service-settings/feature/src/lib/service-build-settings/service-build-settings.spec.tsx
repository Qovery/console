import { type BuildSettings } from 'qovery-typescript-axios'
import { type Application, type Job, type Terraform } from '@qovery/domains/services/data-access'
import {
  applicationFactoryMock,
  cronjobFactoryMock,
  imageApplicationFactoryMock,
  terraformFactoryMock,
} from '@qovery/shared/factories'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { ServiceBuildSettings } from './service-build-settings'

const mockEditService = jest.fn()
const mockNavigate = jest.fn()
const mockService = { data: undefined as Application | Job | Terraform | undefined }

const mockDefaultAdvancedSettings = {
  data: undefined as Record<string, unknown> | undefined,
}

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  Navigate: (props: unknown) => {
    mockNavigate(props)
    return null
  },
  useParams: () => ({ organizationId: 'org-1', projectId: 'proj-1', environmentId: 'env-1', serviceId: 'svc-1' }),
}))

jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useSupportChat: () => ({ showChat: jest.fn() }),
}))

jest.mock('@qovery/domains/services/feature', () => ({
  useService: () => mockService,
  useDefaultAdvancedSettings: () => mockDefaultAdvancedSettings,
  useEditService: () => ({ mutate: mockEditService, isLoading: false }),
}))

const buildSettings: BuildSettings = {
  timeout_max_sec: 1800,
  cpu_max_in_milli: 4000,
  ram_max_in_gib: 8,
  ephemeral_storage_in_gib: 10,
  disable_buildkit_cache: false,
  skip_git_submodules: false,
}

const applicationDefaultAdvancedSettings: Record<string, unknown> = {
  'build.timeout_max_sec': 1800,
  'build.cpu_max_in_milli': 4000,
  'build.ram_max_in_gib': 8,
  'build.ephemeral_storage_in_gib': 10,
  'build.disable_buildkit_cache': false,
  'build.skip_git_submodules': false,
  'network.ingress.enable_cors': true,
}

const terraformDefaultAdvancedSettings: Record<string, unknown> = {
  'build.timeout_max_sec': 1800,
  'build.cpu_max_in_milli': 4000,
  'build.ram_max_in_gib': 8,
  'build.ephemeral_storage_in_gib': 10,
  'build.skip_git_submodules': false,
  'network.ingress.enable_cors': true,
}

const mockApplication = {
  ...applicationFactoryMock(1)[0],
  build_settings: buildSettings,
  build_settings_editable: true,
} as Application
const mockJob = { ...cronjobFactoryMock(1)[0], build_settings: buildSettings, build_settings_editable: true } as Job
const mockTerraform = {
  ...terraformFactoryMock(1)[0],
  build_settings: { ...buildSettings, disable_buildkit_cache: undefined },
  build_settings_editable: true,
} as Terraform
const mockApplicationDisabled = {
  ...applicationFactoryMock(1)[0],
  build_settings: buildSettings,
  build_settings_editable: false,
} as Application

async function setup(service: Application | Job | Terraform, defaultAdvancedSettings?: Record<string, unknown>) {
  mockService.data = service
  mockDefaultAdvancedSettings.data = defaultAdvancedSettings ?? applicationDefaultAdvancedSettings
  mockEditService.mockClear()
  const result = renderWithProviders(<ServiceBuildSettings />)
  if ('build_settings_editable' in service && service.build_settings_editable) {
    // Wait for the initial form validation to settle
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled())
  }
  return result
}

describe('ServiceBuildSettings', () => {
  beforeEach(() => {
    mockNavigate.mockClear()
  })

  it('should send an image application, which builds nothing, back to the general settings', () => {
    mockService.data = imageApplicationFactoryMock(1)[0]

    renderWithProviders(<ServiceBuildSettings />)

    expect(mockNavigate).toHaveBeenCalledWith({
      to: '/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/settings/general',
      params: { organizationId: 'org-1', projectId: 'proj-1', environmentId: 'env-1', serviceId: 'svc-1' },
      replace: true,
    })
    expect(screen.queryByText('Build settings')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('should not redirect a Git application', async () => {
    await setup(mockApplication)

    expect(screen.getByText('Build settings')).toBeInTheDocument()
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it('should render number inputs for timeout, CPU, RAM, and ephemeral storage', async () => {
    await setup(mockApplication)
    expect(screen.getByLabelText(/timeout/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/cpu/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/ram/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/ephemeral storage/i)).toBeInTheDocument()
  })

  it('should render toggle switches for BuildKit cache and Git submodules for Application', async () => {
    await setup(mockApplication)
    expect(screen.getByRole('switch', { name: /buildkit cache/i })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: /git submodules/i })).toBeInTheDocument()
  })

  it('should render toggle switches for BuildKit cache and Git submodules for Job', async () => {
    await setup(mockJob)
    expect(screen.getByRole('switch', { name: /buildkit cache/i })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: /git submodules/i })).toBeInTheDocument()
  })

  it('should NOT render BuildKit cache toggle for Terraform', async () => {
    await setup(mockTerraform, terraformDefaultAdvancedSettings)
    expect(screen.queryByRole('switch', { name: /buildkit cache/i })).not.toBeInTheDocument()
    expect(screen.getByRole('switch', { name: /git submodules/i })).toBeInTheDocument()
  })

  it('should pre-populate form fields with the service build_settings', async () => {
    await setup({
      ...mockApplication,
      build_settings: { ...buildSettings, timeout_max_sec: 2400, disable_buildkit_cache: true },
    } as Application)
    expect(screen.getByLabelText(/timeout/i)).toHaveValue(2400)
    expect(screen.getByLabelText(/cpu/i)).toHaveValue(4000)
    expect(screen.getByLabelText(/ram/i)).toHaveValue(8)
    expect(screen.getByLabelText(/ephemeral storage/i)).toHaveValue(10)
    expect(screen.getByRole('switch', { name: /buildkit cache/i })).toBeChecked()
  })

  it('should leave ephemeral storage empty with the default as placeholder when it is null', async () => {
    await setup({
      ...mockApplication,
      build_settings: { ...buildSettings, ephemeral_storage_in_gib: null },
    } as Application)
    const input = screen.getByLabelText(/ephemeral storage/i)
    expect(input).toHaveValue(null)
    expect(input).toHaveAttribute('placeholder', '10')
  })

  it('should call editService with build_settings in the payload on submit', async () => {
    const { userEvent } = await setup(mockApplication)

    const timeoutInput = screen.getByLabelText(/timeout/i)
    await userEvent.clear(timeoutInput)
    await userEvent.type(timeoutInput, '3600')

    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(mockEditService).toHaveBeenCalledWith(
      expect.objectContaining({
        serviceId: 'svc-1',
        payload: expect.objectContaining({
          build_settings: expect.objectContaining({
            timeout_max_sec: 3600,
            cpu_max_in_milli: 4000,
            ram_max_in_gib: 8,
            ephemeral_storage_in_gib: 10,
            disable_buildkit_cache: false,
            skip_git_submodules: false,
          }),
        }),
      }),
      expect.anything()
    )
  })

  it('should not include disable_buildkit_cache in build_settings for Terraform', async () => {
    const { userEvent } = await setup(mockTerraform, terraformDefaultAdvancedSettings)

    const timeoutInput = screen.getByLabelText(/timeout/i)
    await userEvent.clear(timeoutInput)
    await userEvent.type(timeoutInput, '3600')

    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(mockEditService).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({
          build_settings: expect.not.objectContaining({
            disable_buildkit_cache: expect.anything(),
          }),
        }),
      }),
      expect.anything()
    )
  })

  it('should send all build_settings fields even when only one is modified', async () => {
    const { userEvent } = await setup(mockApplication)

    const cpuInput = screen.getByLabelText(/cpu/i)
    await userEvent.clear(cpuInput)
    await userEvent.type(cpuInput, '8000')

    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    const payload = mockEditService.mock.calls[0][0].payload
    expect(payload.build_settings).toEqual(
      expect.objectContaining({
        timeout_max_sec: 1800,
        cpu_max_in_milli: 8000,
        ram_max_in_gib: 8,
        ephemeral_storage_in_gib: 10,
        disable_buildkit_cache: false,
        skip_git_submodules: false,
      })
    )
  })

  it('should show Save button when build_settings_editable is true', async () => {
    await setup(mockApplication)
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('should disable all inputs when build_settings_editable is false', async () => {
    await setup(mockApplicationDisabled)
    expect(screen.getByLabelText(/timeout/i)).toBeDisabled()
    expect(screen.getByLabelText(/cpu/i)).toBeDisabled()
    expect(screen.getByLabelText(/ram/i)).toBeDisabled()
    expect(screen.getByLabelText(/ephemeral storage/i)).toBeDisabled()
  })

  it('should show a callout message when build_settings_editable is false', async () => {
    await setup(mockApplicationDisabled)
    expect(screen.getByText(/not available for your organization/i)).toBeInTheDocument()
  })

  it('should not show Save button when build_settings_editable is false', async () => {
    await setup(mockApplicationDisabled)
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })
})
