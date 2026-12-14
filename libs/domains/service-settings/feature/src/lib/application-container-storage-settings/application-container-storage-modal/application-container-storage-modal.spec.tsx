import { StorageTypeEnum } from 'qovery-typescript-axios'
import { type Application } from '@qovery/domains/services/data-access'
import { applicationFactoryMock } from '@qovery/shared/factories'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import {
  ApplicationContainerStorageModal,
  type ApplicationContainerStorageModalProps,
} from './application-container-storage-modal'

const mockEditService = jest.fn()
const mockEnableAlertClickOutside = jest.fn()
const onClose = jest.fn()

const buildApplication = (size = 20) => {
  const application = applicationFactoryMock(1)[0] as Application
  application.storage = [
    {
      id: 'storage-1',
      size,
      mount_point: '/data',
      type: StorageTypeEnum.FAST_SSD,
    },
  ]
  return application
}

jest.mock('@qovery/domains/services/feature', () => ({
  useEditService: () => ({
    mutateAsync: mockEditService,
    isLoading: false,
  }),
}))

jest.mock('@qovery/shared/ui', () => ({
  ...jest.requireActual('@qovery/shared/ui'),
  useModal: () => ({
    enableAlertClickOutside: mockEnableAlertClickOutside,
  }),
}))

describe('ApplicationContainerStorageModal', () => {
  let props: ApplicationContainerStorageModalProps

  beforeEach(() => {
    jest.clearAllMocks()
    props = {
      organizationId: 'org-1',
      projectId: 'project-1',
      onClose,
      service: buildApplication(),
    }
  })

  it('renders create mode', () => {
    renderWithProviders(<ApplicationContainerStorageModal {...props} />)

    expect(screen.getByText('Create storage')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create' })).toBeInTheDocument()
  })

  it('renders edit mode', async () => {
    renderWithProviders(<ApplicationContainerStorageModal {...props} storage={props.service.storage?.[0]} />)

    expect(screen.getByText('Edit storage')).toBeInTheDocument()
    // Edit mode validates the existing values on mount
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled())
  })

  it('submits a new storage', async () => {
    const { userEvent } = renderWithProviders(<ApplicationContainerStorageModal {...props} />)

    await userEvent.type(screen.getByLabelText('Mounting Path'), '/test')
    await userEvent.click(screen.getByRole('button', { name: 'Create' }))

    expect(mockEditService).toHaveBeenCalledWith({
      serviceId: props.service.id,
      payload: expect.objectContaining({
        storage: [
          ...(props.service.storage ?? []),
          {
            mount_point: '/test',
            size: 4,
            type: StorageTypeEnum.FAST_SSD,
          },
        ],
      }),
    })
    expect(onClose).toHaveBeenCalled()
  })

  it('submits an edited storage', async () => {
    const storage = props.service.storage?.[0]
    const { userEvent } = renderWithProviders(<ApplicationContainerStorageModal {...props} storage={storage} />)

    await userEvent.clear(screen.getByLabelText('Mounting Path'))
    await userEvent.type(screen.getByLabelText('Mounting Path'), '/updated')
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    expect(mockEditService).toHaveBeenCalledWith({
      serviceId: props.service.id,
      payload: expect.objectContaining({
        storage: [
          {
            ...storage,
            mount_point: '/updated',
            size: storage?.size,
            type: storage?.type,
          },
        ],
      }),
    })
    expect(onClose).toHaveBeenCalled()
  })

  it('updates alert click outside when the form becomes dirty', async () => {
    const { userEvent } = renderWithProviders(<ApplicationContainerStorageModal {...props} />)

    expect(mockEnableAlertClickOutside).toHaveBeenCalledWith(false)

    await userEvent.type(screen.getByLabelText('Mounting Path'), '/test')

    expect(mockEnableAlertClickOutside).toHaveBeenLastCalledWith(true)
  })

  it('keeps the modal open when the API refuses the change', async () => {
    const refusal = new Error('refused')
    mockEditService.mockRejectedValueOnce(refusal)
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const storage = props.service.storage?.[0]

    try {
      const { userEvent } = renderWithProviders(
        <ApplicationContainerStorageModal {...props} storage={storage} isServiceDeployed />
      )

      const sizeInput = screen.getByLabelText('Size in GiB')
      await userEvent.clear(sizeInput)
      await userEvent.type(sizeInput, '30')
      await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

      await waitFor(() => expect(consoleError).toHaveBeenCalledWith(refusal))
      expect(mockEditService).toHaveBeenCalledWith({
        serviceId: props.service.id,
        payload: expect.objectContaining({
          storage: [{ ...storage, size: 30 }],
        }),
      })
      expect(onClose).not.toHaveBeenCalled()
    } finally {
      consoleError.mockRestore()
    }
  })

  describe('on a deployed service', () => {
    const currentSizeHint = 'Minimum 20 GiB, the current size. A new size is used from the next deployment.'
    const increaseWarning = /Increasing the size can't be undone, even before you redeploy/

    it('names the current size as the minimum', async () => {
      renderWithProviders(
        <ApplicationContainerStorageModal {...props} storage={props.service.storage?.[0]} isServiceDeployed />
      )

      expect(screen.getByText(currentSizeHint)).toBeInTheDocument()
      expect(screen.queryByText(increaseWarning)).not.toBeInTheDocument()
      await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled())
    })

    it('refuses a size below the current one', async () => {
      const { userEvent } = renderWithProviders(
        <ApplicationContainerStorageModal {...props} storage={props.service.storage?.[0]} isServiceDeployed />
      )

      const sizeInput = screen.getByLabelText('Size in GiB')
      await userEvent.clear(sizeInput)
      await userEvent.type(sizeInput, '10')

      expect(
        await screen.findByText("Storage can't be reduced on a deployed service. Enter 20 GiB or more.")
      ).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
      expect(screen.queryByText(increaseWarning)).not.toBeInTheDocument()
    })

    it('warns about an increase and saves it on the same storage', async () => {
      const storage = props.service.storage?.[0]
      const { userEvent } = renderWithProviders(
        <ApplicationContainerStorageModal {...props} storage={storage} isServiceDeployed />
      )

      const sizeInput = screen.getByLabelText('Size in GiB')
      await userEvent.clear(sizeInput)
      await userEvent.type(sizeInput, '30')

      expect(screen.getByText(increaseWarning)).toBeInTheDocument()
      expect(screen.getByText(/AWS allows one resize per disk every 6 hours/)).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

      expect(mockEditService).toHaveBeenCalledWith({
        serviceId: props.service.id,
        payload: expect.objectContaining({
          storage: [{ ...storage, size: 30 }],
        }),
      })
      expect(onClose).toHaveBeenCalled()
    })

    it('keeps a current size above 512 GiB valid', async () => {
      props.service = buildApplication(600)
      const { userEvent } = renderWithProviders(
        <ApplicationContainerStorageModal {...props} storage={props.service.storage?.[0]} isServiceDeployed />
      )

      expect(screen.getByText('600 GiB is the maximum size.')).toBeInTheDocument()
      await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled())

      const sizeInput = screen.getByLabelText('Size in GiB')
      await userEvent.clear(sizeInput)
      await userEvent.type(sizeInput, '700')

      await waitFor(() => expect(sizeInput).toBeInvalid())
      expect(screen.getByText('600 GiB is the maximum size.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
      expect(screen.queryByText(increaseWarning)).not.toBeInTheDocument()
    })

    it('refuses a size above 512 GiB without the increase warning', async () => {
      const { userEvent } = renderWithProviders(
        <ApplicationContainerStorageModal {...props} storage={props.service.storage?.[0]} isServiceDeployed />
      )

      const sizeInput = screen.getByLabelText('Size in GiB')
      await userEvent.clear(sizeInput)
      await userEvent.type(sizeInput, '600')

      expect(await screen.findByText('The size must be between 20 and 512 GiB.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
      expect(screen.queryByText(increaseWarning)).not.toBeInTheDocument()
    })
  })

  describe('on a never deployed service', () => {
    it('allows a size below the current one, down to 4 GiB', async () => {
      const storage = props.service.storage?.[0]
      const { userEvent } = renderWithProviders(<ApplicationContainerStorageModal {...props} storage={storage} />)

      expect(screen.queryByText(/the current size/)).not.toBeInTheDocument()

      const sizeInput = screen.getByLabelText('Size in GiB')
      await userEvent.clear(sizeInput)
      await userEvent.type(sizeInput, '3')

      expect(await screen.findByText('The size must be between 4 and 512 GiB.')).toBeInTheDocument()

      await userEvent.clear(sizeInput)
      await userEvent.type(sizeInput, '10')
      await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

      expect(mockEditService).toHaveBeenCalledWith({
        serviceId: props.service.id,
        payload: expect.objectContaining({
          storage: [{ ...storage, size: 10 }],
        }),
      })
      expect(screen.queryByText(/Increasing the size can't be undone/)).not.toBeInTheDocument()
    })
  })

  it('keeps the 4 to 512 GiB range when creating a storage', async () => {
    const { userEvent } = renderWithProviders(<ApplicationContainerStorageModal {...props} isServiceDeployed />)

    const sizeInput = screen.getByLabelText('Size in GiB')
    await userEvent.clear(sizeInput)
    await userEvent.type(sizeInput, '600')

    expect(await screen.findByText('The size must be between 4 and 512 GiB.')).toBeInTheDocument()
    expect(screen.queryByText(/the current size/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Increasing the size can't be undone/)).not.toBeInTheDocument()
  })
})
