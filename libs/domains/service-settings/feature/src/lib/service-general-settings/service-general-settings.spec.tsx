import selectEvent from 'react-select-event'
import { type Application, type Job } from '@qovery/domains/services/data-access'
import {
  applicationFactoryMock,
  cronjobFactoryMock,
  imageApplicationFactoryMock,
  organizationFactoryMock,
} from '@qovery/shared/factories'
import { act, renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { ServiceGeneralSettings } from './service-general-settings'

const mockEditService = jest.fn()
const mockEditServiceAsync = jest.fn()
let mockService: Application | Job
const mockServiceListeners = new Set<() => void>()
const mockSubscribeToService = (listener: () => void) => {
  mockServiceListeners.add(listener)
  return () => {
    mockServiceListeners.delete(listener)
  }
}

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ projectId: 'project-1', environmentId: 'env-1', serviceId: 'service-1' }),
}))

jest.mock('@qovery/domains/environments/feature', () => ({
  useListDatabaseConfigurations: () => ({ data: [], isLoading: false }),
}))

const MockRequiredInput = ({ name, label }: { name: string; label: string }) => {
  const { Controller, useFormContext } = jest.requireActual('react-hook-form')
  const { control } = useFormContext()

  return (
    <Controller
      name={name}
      control={control}
      rules={{ required: 'Value required' }}
      render={({ field }: { field: { value?: string; onChange: () => void } }) => (
        <input aria-label={label} value={field.value ?? ''} onChange={field.onChange} />
      )}
    />
  )
}

const MockPublicRepositoryButton = () => {
  const { useFormContext } = jest.requireActual('react-hook-form')
  const { setValue } = useFormContext()

  return (
    <button
      type="button"
      onClick={() => {
        setValue('is_public_repository', true)
        setValue('repository', 'https://github.com/qovery/public.git')
      }}
    >
      Use a public repository
    </button>
  )
}

jest.mock('@qovery/domains/organizations/feature', () => ({
  AnnotationSetting: () => null,
  ContainerRegistryCreateEditModal: () => null,
  EditGitRepositorySettings: () => (
    <>
      <div>Stored Git repository</div>
      <MockPublicRepositoryButton />
    </>
  ),
  GitRepositorySettings: () => {
    const { useFormContext } = jest.requireActual('react-hook-form')
    const { setValue } = useFormContext()

    return (
      <>
        <button
          type="button"
          onClick={() => {
            setValue('provider', 'GITHUB')
            setValue('git_repository', { url: 'https://github.com/qovery/api.git' })
            setValue('root_path', '/')
          }}
        >
          Pick the api repository
        </button>
        <MockPublicRepositoryButton />
        <MockRequiredInput name="branch" label="Branch" />
      </>
    )
  },
  LabelSetting: () => null,
  useAnnotationsGroups: () => ({ data: [] }),
  useLabelsGroups: () => ({ data: [] }),
}))

jest.mock('@qovery/domains/services/feature', () => ({
  ...jest.requireActual('@qovery/domains/services/feature'),
  AutoDeploySection: () => {
    const { useFormContext } = jest.requireActual('react-hook-form')
    return <div>{`Auto-deploy ${useFormContext().watch('auto_deploy') ? 'on' : 'off'}`}</div>
  },
  EntrypointCmdInputs: () => null,
  GeneralContainerSettings: () => (
    <>
      <MockRequiredInput name="registry" label="Registry" />
      <MockRequiredInput name="image_name" label="Image name" />
      <MockRequiredInput name="image_tag" label="Image tag" />
    </>
  ),
  GeneralSetting: () => {
    const { register } = jest.requireActual('react-hook-form').useFormContext()
    return <input aria-label="Description" {...register('description')} />
  },
  useService: () => {
    const { useSyncExternalStore } = jest.requireActual('react')
    return { data: useSyncExternalStore(mockSubscribeToService, () => mockService) }
  },
  useEditService: () => ({ mutate: mockEditService, mutateAsync: mockEditServiceAsync, isLoading: false }),
}))

describe('ServiceGeneralSettings', () => {
  const organization = organizationFactoryMock(1)[0]
  const gitApplication = { ...applicationFactoryMock(1)[0], name: 'api', auto_deploy: true }
  const imageApplication = { ...imageApplicationFactoryMock(1)[0], name: 'api' }
  const gitJob = { ...cronjobFactoryMock(1)[0], name: 'api' }
  const imageJob = { ...cronjobFactoryMock(1, true)[0], name: 'api' }

  type UserEvent = ReturnType<typeof renderWithProviders>['userEvent']

  const renderSettings = async (service: Application | Job) => {
    mockService = service
    const view = renderWithProviders(<ServiceGeneralSettings organization={organization} />)
    await waitFor(() => expect(saveButton()).toBeEnabled())
    return view
  }

  // As a refetch does: the stored service changes under a form that keeps its values
  const refetchService = (service: Application | Job) =>
    act(() => {
      mockService = service
      mockServiceListeners.forEach((listener) => listener())
    })

  const saveButton = () => screen.getByRole('button', { name: 'Save' })

  const selectSource = (source: 'Git provider' | 'Container Registry') =>
    selectEvent.select(screen.getByLabelText('Application source'), source, { container: document.body })

  const switchToImage = async (userEvent: UserEvent) => {
    await selectSource('Container Registry')
    await userEvent.clear(screen.getByLabelText('Registry'))
    await userEvent.type(screen.getByLabelText('Registry'), 'registry-id')
    await userEvent.type(screen.getByLabelText('Image name'), 'qovery/api')
    await userEvent.type(screen.getByLabelText('Image tag'), '2.0.0')
  }

  const switchToGit = async (userEvent: UserEvent) => {
    await selectSource('Git provider')
    await userEvent.click(screen.getByRole('button', { name: 'Pick the api repository' }))
    await userEvent.type(screen.getByLabelText('Branch'), 'main')
  }

  const save = async (userEvent: UserEvent) => {
    await waitFor(() => expect(saveButton()).toBeEnabled())
    await userEvent.click(saveButton())
  }

  const confirm = async (userEvent: UserEvent) => {
    await userEvent.type(screen.getByPlaceholderText('Enter the current name'), 'api')
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))
  }

  const sentPayload = () => mockEditServiceAsync.mock.calls[0][0].payload

  beforeEach(() => {
    jest.clearAllMocks()
    mockEditService.mockReset()
    mockEditServiceAsync.mockResolvedValue({})
  })

  it.each([
    ['a Git application', gitApplication],
    ['an image application', imageApplication],
    ['a Git job', gitJob],
    ['an image job', imageJob],
  ])('should save %s without confirmation when its source is kept', async (_, service) => {
    const { userEvent } = await renderSettings(service)

    await save(userEvent)

    await waitFor(() => expect(mockEditService).toHaveBeenCalledTimes(1))
    expect(mockEditService).toHaveBeenCalledWith(
      { serviceId: 'service-1', payload: expect.objectContaining({ name: 'api' }) },
      expect.anything()
    )
    expect(screen.queryByText('Confirm source change')).not.toBeInTheDocument()
    expect(mockEditServiceAsync).not.toHaveBeenCalled()
  })

  it('should ask to confirm, then send the image source, when a Git application switches to an image', async () => {
    const { userEvent } = await renderSettings(gitApplication)

    await switchToImage(userEvent)
    await save(userEvent)

    expect(await screen.findByText('Confirm source change')).toBeInTheDocument()
    expect(screen.getByText(/The new source is used from the next deployment/)).toBeInTheDocument()
    expect(screen.getByText(/Auto-deploy is turned off/)).toBeInTheDocument()
    expect(screen.queryByText(/Preview environments are turned off/)).not.toBeInTheDocument()
    expect(mockEditServiceAsync).not.toHaveBeenCalled()

    await confirm(userEvent)

    await waitFor(() => expect(mockEditServiceAsync).toHaveBeenCalledTimes(1))
    expect(mockEditServiceAsync.mock.calls[0][0].serviceId).toBe('service-1')
    expect(sentPayload()).toMatchObject({
      serviceType: 'APPLICATION',
      source: { image: { registry_id: 'registry-id', image_name: 'qovery/api', tag: '2.0.0' } },
      auto_deploy: false,
    })
    expect(sentPayload().git_repository).toBeUndefined()
    await waitFor(() => expect(screen.queryByText('Confirm source change')).not.toBeInTheDocument())
    expect(mockEditService).not.toHaveBeenCalled()
  })

  it('should ask to confirm, then send the Git source, when an image application switches to Git', async () => {
    const { userEvent } = await renderSettings(imageApplication)

    await switchToGit(userEvent)
    await save(userEvent)

    expect(await screen.findByText('Confirm source change')).toBeInTheDocument()
    expect(screen.getByText(/The new source is used from the next deployment/)).toBeInTheDocument()
    expect(screen.queryByText(/Auto-deploy is turned off/)).not.toBeInTheDocument()

    await confirm(userEvent)

    await waitFor(() => expect(mockEditServiceAsync).toHaveBeenCalledTimes(1))
    expect(sentPayload().source).toEqual({
      git_repository: {
        provider: 'GITHUB',
        url: 'https://github.com/qovery/api.git',
        branch: 'main',
        root_path: '/',
        dockerfile_path: 'Dockerfile',
      },
    })
  })

  it('should ask to confirm a job switch to an image, without the application auto-deploy warning', async () => {
    const { userEvent } = await renderSettings(gitJob)

    await switchToImage(userEvent)
    await save(userEvent)

    expect(await screen.findByText('Confirm source change')).toBeInTheDocument()
    expect(screen.queryByText(/Auto-deploy is turned off/)).not.toBeInTheDocument()

    await confirm(userEvent)

    await waitFor(() => expect(mockEditServiceAsync).toHaveBeenCalledTimes(1))
    expect(sentPayload().source).toEqual({
      image: { registry_id: 'registry-id', image_name: 'qovery/api', tag: '2.0.0' },
    })
  })

  it('should ask to confirm a job switch to Git', async () => {
    const { userEvent } = await renderSettings(imageJob)

    await switchToGit(userEvent)
    await save(userEvent)
    await screen.findByText('Confirm source change')
    await confirm(userEvent)

    await waitFor(() => expect(mockEditServiceAsync).toHaveBeenCalledTimes(1))
    expect(sentPayload().source).toEqual({
      docker: {
        git_repository: {
          provider: 'GITHUB',
          url: 'https://github.com/qovery/api.git',
          branch: 'main',
          root_path: '/',
        },
        dockerfile_path: 'Dockerfile',
      },
    })
  })

  it('should turn the auto-deploy of a job off with its source, and say so', async () => {
    const { userEvent } = await renderSettings({ ...imageJob, auto_deploy: true })

    await switchToGit(userEvent)
    await save(userEvent)

    expect(await screen.findByText(/Auto-deploy is turned off: turn it back on/)).toBeInTheDocument()

    await confirm(userEvent)

    await waitFor(() => expect(mockEditServiceAsync).toHaveBeenCalledTimes(1))
    expect(sentPayload().auto_deploy).toBe(false)
  })

  it('should turn the preview environments of a job off with its source, and say so', async () => {
    const { userEvent } = await renderSettings({ ...imageJob, auto_preview: true })

    await switchToGit(userEvent)
    await save(userEvent)

    expect(await screen.findByText(/Preview environments are turned off for this service/)).toBeInTheDocument()
    expect(screen.queryByText(/Auto-deploy is turned off/)).not.toBeInTheDocument()

    await confirm(userEvent)

    await waitFor(() => expect(mockEditServiceAsync).toHaveBeenCalledTimes(1))
    expect(sentPayload().auto_preview).toBe(false)
  })

  it('should not announce auto-deploy off for an application whose auto-deploy is already off', async () => {
    const { userEvent } = await renderSettings({ ...gitApplication, auto_deploy: false })

    await switchToImage(userEvent)
    await save(userEvent)

    expect(await screen.findByText('Confirm source change')).toBeInTheDocument()
    expect(screen.queryByText(/Auto-deploy is turned off/)).not.toBeInTheDocument()
  })

  it('should say that the preview environments of an application are turned off by the switch', async () => {
    const { userEvent } = await renderSettings({ ...gitApplication, auto_preview: true })

    await switchToImage(userEvent)
    await save(userEvent)

    expect(await screen.findByText(/Preview environments are turned off/)).toBeInTheDocument()
  })

  it('should leave auto-deploy off, in the request and in the form, when an application switches to an image and back', async () => {
    const { userEvent } = await renderSettings(gitApplication)

    await switchToImage(userEvent)
    await save(userEvent)
    await screen.findByText('Confirm source change')
    await confirm(userEvent)
    await waitFor(() => expect(screen.queryByText('Confirm source change')).not.toBeInTheDocument())

    refetchService(imageApplication)
    await switchToGit(userEvent)
    await save(userEvent)
    await screen.findByText('Confirm source change')
    await confirm(userEvent)

    await waitFor(() => expect(mockEditServiceAsync).toHaveBeenCalledTimes(2))
    expect(mockEditServiceAsync.mock.calls[1][0].payload.auto_deploy).toBe(false)

    refetchService({ ...gitApplication, auto_deploy: false })

    expect(await screen.findByText('Auto-deploy off')).toBeInTheDocument()
  })

  it('should save the stored repository when a public repository draft is dropped by a source change', async () => {
    const { userEvent } = await renderSettings(gitApplication)

    await userEvent.click(screen.getByRole('button', { name: 'Use a public repository' }))
    await selectSource('Container Registry')
    await selectSource('Git provider')
    await save(userEvent)

    await waitFor(() => expect(mockEditService).toHaveBeenCalledTimes(1))
    const { payload } = mockEditService.mock.calls[0][0]
    expect(payload.git_repository.url).toBe(gitApplication.git_repository?.url)
    expect(payload.auto_deploy).toBe(true)
  })

  it('should keep the auto-deploy of an image job when a public repository draft is dropped', async () => {
    const { userEvent } = await renderSettings({ ...imageJob, auto_deploy: true })

    await selectSource('Git provider')
    await userEvent.click(screen.getByRole('button', { name: 'Use a public repository' }))
    await selectSource('Container Registry')
    await save(userEvent)

    await waitFor(() => expect(mockEditService).toHaveBeenCalledTimes(1))
    expect(mockEditService.mock.calls[0][0].payload.auto_deploy).toBe(true)
    expect(screen.queryByText('Confirm source change')).not.toBeInTheDocument()
  })

  it('should block the save until the new source is filled, and allow it again when the switch is undone', async () => {
    const { userEvent } = await renderSettings(gitApplication)

    await selectSource('Container Registry')
    await waitFor(() => expect(saveButton()).toBeDisabled())

    await selectSource('Git provider')
    await save(userEvent)

    await waitFor(() => expect(mockEditService).toHaveBeenCalledTimes(1))
    expect(mockEditService.mock.calls[0][0].payload.source).toBeUndefined()
    expect(screen.queryByText('Confirm source change')).not.toBeInTheDocument()
  })

  it('should send nothing when the switch is not confirmed', async () => {
    const { userEvent } = await renderSettings(gitApplication)

    await switchToImage(userEvent)
    await save(userEvent)
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByText('Confirm source change')).not.toBeInTheDocument())
    expect(mockEditServiceAsync).not.toHaveBeenCalled()
    expect(mockEditService).not.toHaveBeenCalled()
  })

  it('should keep the confirmation and the chosen source when the API refuses the switch', async () => {
    mockEditServiceAsync.mockRejectedValue({ name: 'Bad Request', message: 'auto_deploy cannot be true' })
    const { userEvent } = await renderSettings(gitApplication)

    await switchToImage(userEvent)
    await save(userEvent)
    await screen.findByText('Confirm source change')
    await confirm(userEvent)

    await waitFor(() => expect(mockEditServiceAsync).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled())
    expect(screen.getByText('Confirm source change')).toBeInTheDocument()
    expect(screen.getByLabelText('Image name')).toHaveValue('qovery/api')
  })

  describe('image source of an image application', () => {
    const withTag = (tag: string) => ({
      ...imageApplication,
      source: { image: { ...imageApplication.source.image, tag } },
    })

    const editDescription = async (userEvent: UserEvent, description: string) => {
      await userEvent.clear(screen.getByLabelText('Description'))
      await userEvent.type(screen.getByLabelText('Description'), description)
    }

    it('should not send the image source when only the description changes', async () => {
      const { userEvent } = await renderSettings(imageApplication)

      await editDescription(userEvent, 'New description')
      await save(userEvent)

      await waitFor(() => expect(mockEditService).toHaveBeenCalledTimes(1))
      const { payload } = mockEditService.mock.calls[0][0]
      expect(payload.description).toBe('New description')
      expect(payload.source).toBeUndefined()
    })

    it('should not send the stale image source when the service refreshes while the form is open', async () => {
      const { userEvent } = await renderSettings(imageApplication)

      refetchService(withTag('1.5.0'))
      await editDescription(userEvent, 'Edited during the refresh')
      await save(userEvent)

      await waitFor(() => expect(mockEditService).toHaveBeenCalledTimes(1))
      const { payload } = mockEditService.mock.calls[0][0]
      expect(payload.description).toBe('Edited during the refresh')
      expect(payload.source).toBeUndefined()
    })

    it('should send the image source when the tag is edited', async () => {
      const { userEvent } = await renderSettings(imageApplication)

      await userEvent.clear(screen.getByLabelText('Image tag'))
      await userEvent.type(screen.getByLabelText('Image tag'), '1.6.0')
      await save(userEvent)

      await waitFor(() => expect(mockEditService).toHaveBeenCalledTimes(1))
      expect(mockEditService.mock.calls[0][0].payload.source).toEqual({
        image: { registry_id: 'registry-id', image_name: 'qovery/console', tag: '1.6.0' },
      })
    })

    it('should not send the saved image source again when only the description changes afterwards', async () => {
      mockEditService.mockImplementation((_, options) => options?.onSuccess?.())
      const { userEvent } = await renderSettings(imageApplication)

      await userEvent.clear(screen.getByLabelText('Image tag'))
      await userEvent.type(screen.getByLabelText('Image tag'), '1.6.0')
      await save(userEvent)
      await waitFor(() => expect(mockEditService).toHaveBeenCalledTimes(1))
      expect(mockEditService.mock.calls[0][0].payload.source.image.tag).toBe('1.6.0')

      refetchService(withTag('1.7.0'))
      await editDescription(userEvent, 'Edited after the save')
      await save(userEvent)

      await waitFor(() => expect(mockEditService).toHaveBeenCalledTimes(2))
      const { payload } = mockEditService.mock.calls[1][0]
      expect(payload.description).toBe('Edited after the save')
      expect(payload.source).toBeUndefined()
    })

    it('should not send the image again after a switch to it, when only the description changes afterwards', async () => {
      const { userEvent } = await renderSettings(gitApplication)

      await switchToImage(userEvent)
      await save(userEvent)
      await screen.findByText('Confirm source change')
      await confirm(userEvent)
      await waitFor(() => expect(screen.queryByText('Confirm source change')).not.toBeInTheDocument())

      refetchService(imageApplication)
      await editDescription(userEvent, 'Edited after the switch')
      await save(userEvent)

      await waitFor(() => expect(mockEditService).toHaveBeenCalledTimes(1))
      const { payload } = mockEditService.mock.calls[0][0]
      expect(payload.description).toBe('Edited after the switch')
      expect(payload.source).toBeUndefined()
    })

    it('should send the Git repository and no source for a Git application', async () => {
      const { userEvent } = await renderSettings(gitApplication)

      await editDescription(userEvent, 'New description')
      await save(userEvent)

      await waitFor(() => expect(mockEditService).toHaveBeenCalledTimes(1))
      const { payload } = mockEditService.mock.calls[0][0]
      expect(payload.source).toBeUndefined()
      expect(payload.git_repository).toBeDefined()
    })
  })
})
