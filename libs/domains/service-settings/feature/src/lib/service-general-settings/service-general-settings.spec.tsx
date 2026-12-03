import { type AnyService } from '@qovery/domains/services/data-access'
import { applicationFactoryMock, imageApplicationFactoryMock, organizationFactoryMock } from '@qovery/shared/factories'
import { act, renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { ServiceGeneralSettings } from './service-general-settings'

const mockEditService = jest.fn()
const mockServiceListeners = new Set<() => void>()
let mockService: AnyService

// Updates the service without remounting the form, like a query refetch does.
const setMockService = (service: AnyService) =>
  act(() => {
    mockService = service
    mockServiceListeners.forEach((listener) => listener())
  })

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ projectId: 'project-id', environmentId: 'environment-id', serviceId: 'service-id' }),
}))

jest.mock('@qovery/domains/environments/feature', () => ({
  useListDatabaseConfigurations: () => ({ data: undefined, isLoading: false }),
}))

jest.mock('@qovery/domains/organizations/feature', () => ({
  ContainerRegistryCreateEditModal: () => null,
  useAnnotationsGroups: () => ({ data: [] }),
  useLabelsGroups: () => ({ data: [] }),
}))

jest.mock('@qovery/domains/services/feature', () => ({
  ...jest.requireActual('@qovery/domains/services/feature'),
  useService: () => {
    jest.requireActual('react').useSyncExternalStore(
      (listener: () => void) => {
        mockServiceListeners.add(listener)
        return () => mockServiceListeners.delete(listener)
      },
      () => mockService
    )
    return { data: mockService }
  },
  useEditService: () => ({ mutate: mockEditService, isLoading: false }),
}))

jest.mock('./application-general-settings/application-general-settings', () => ({
  ApplicationGeneralSettings: () => {
    const { register } = jest.requireActual('react-hook-form').useFormContext()
    return (
      <>
        <input aria-label="Description" {...register('description')} />
        <input aria-label="Image tag" {...register('image_tag')} />
      </>
    )
  },
}))

describe('ServiceGeneralSettings', () => {
  const organization = organizationFactoryMock(1)[0]
  const imageApplication = imageApplicationFactoryMock(1)[0]
  const withTag = (tag: string) => ({
    ...imageApplication,
    source: { image: { ...imageApplication.source.image, tag } },
  })

  beforeEach(() => {
    mockEditService.mockReset()
    mockServiceListeners.clear()
    mockService = imageApplication
  })

  it('should not send the image source when only the description changes', async () => {
    const { userEvent } = renderWithProviders(<ServiceGeneralSettings organization={organization} />)

    const description = await screen.findByLabelText('Description')
    await userEvent.clear(description)
    await userEvent.type(description, 'New description')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(mockEditService).toHaveBeenCalledTimes(1))
    const { payload } = mockEditService.mock.calls[0][0]
    expect(payload.description).toBe('New description')
    expect(payload.source).toBeUndefined()
  })

  it('should not send the stale image source when the service refreshes while the form is open', async () => {
    const { userEvent } = renderWithProviders(<ServiceGeneralSettings organization={organization} />)
    await screen.findByLabelText('Description')

    setMockService(withTag('1.5.0'))
    const description = screen.getByLabelText('Description')
    await userEvent.clear(description)
    await userEvent.type(description, 'Edited during the refresh')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(mockEditService).toHaveBeenCalledTimes(1))
    const { payload } = mockEditService.mock.calls[0][0]
    expect(payload.description).toBe('Edited during the refresh')
    expect(payload.source).toBeUndefined()
  })

  it('should send the image source when the tag is edited', async () => {
    const { userEvent } = renderWithProviders(<ServiceGeneralSettings organization={organization} />)

    const tag = await screen.findByLabelText('Image tag')
    await userEvent.clear(tag)
    await userEvent.type(tag, '1.6.0')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(mockEditService).toHaveBeenCalledTimes(1))
    const { payload } = mockEditService.mock.calls[0][0]
    expect(payload.source).toEqual({
      image: { registry_id: 'registry-id', image_name: 'qovery/console', tag: '1.6.0' },
    })
  })

  it('should not send the saved image source again when only the description changes afterwards', async () => {
    mockEditService.mockImplementation((_, options) => options?.onSuccess?.())
    const { userEvent } = renderWithProviders(<ServiceGeneralSettings organization={organization} />)

    const tag = await screen.findByLabelText('Image tag')
    await userEvent.clear(tag)
    await userEvent.type(tag, '1.6.0')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(mockEditService).toHaveBeenCalledTimes(1))
    expect(mockEditService.mock.calls[0][0].payload.source.image.tag).toBe('1.6.0')

    setMockService(withTag('1.7.0'))
    const description = screen.getByLabelText('Description')
    await userEvent.clear(description)
    await userEvent.type(description, 'Edited after the save')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(mockEditService).toHaveBeenCalledTimes(2))
    const { payload } = mockEditService.mock.calls[1][0]
    expect(payload.description).toBe('Edited after the save')
    expect(payload.source).toBeUndefined()
  })

  it('should send the Git repository and no source for a Git application', async () => {
    mockService = applicationFactoryMock(1)[0]
    const { userEvent } = renderWithProviders(<ServiceGeneralSettings organization={organization} />)

    const description = await screen.findByLabelText('Description')
    await userEvent.clear(description)
    await userEvent.type(description, 'New description')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(mockEditService).toHaveBeenCalledTimes(1))
    const { payload } = mockEditService.mock.calls[0][0]
    expect(payload.source).toBeUndefined()
    expect(payload.git_repository).toBeDefined()
  })
})
