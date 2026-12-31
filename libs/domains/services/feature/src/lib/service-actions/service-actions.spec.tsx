import type { ReactNode } from 'react'
import { isContainerGitSource } from '@qovery/shared/enums'
import {
  applicationFactoryMock,
  containerFactoryMock,
  databaseFactoryMock,
  environmentFactoryMock,
  gitContainerFactoryMock,
  helmFactoryMock,
  imageApplicationFactoryMock,
} from '@qovery/shared/factories'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { ServiceActions } from './service-actions'

let mockService = helmFactoryMock(1)[0]
const mockEnvironment = environmentFactoryMock(1)[0]
const mockNavigate = jest.fn()
const mockDeployService = jest.fn()
const mockDeleteService = jest.fn()
const mockOpenModal = jest.fn()
const mockOpenModalConfirmation = jest.fn()
const mockOpenServiceRemoveModal = jest.fn()
const mockCopyToClipboard = jest.fn()
const mockLink = jest.fn()

let mockDeploymentStatus = {
  state: 'READY',
  service_deployment_status: 'OUT_OF_DATE',
}

let mockRunningState = {
  state: 'RUNNING',
}

let mockServiceStack = { mayBeStackPart: false, isLoading: false }

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: '123', projectId: '456', environmentId: '789' }),
  useNavigate: () => mockNavigate,
  useLocation: () => ({ pathname: '/', search: '' }),
  useRouter: () => ({ buildLocation: () => ({ href: '/' }) }),
  Link: ({ children, params, ...props }: { children?: ReactNode; [key: string]: unknown }) => {
    mockLink({ to: props['to'], params, search: props['search'] })
    return <a {...props}>{children}</a>
  },
}))

jest.mock('@qovery/shared/ui', () => ({
  ...jest.requireActual('@qovery/shared/ui'),
  useModal: () => ({
    openModal: mockOpenModal,
    closeModal: jest.fn(),
  }),
  useModalConfirmation: () => ({
    openModalConfirmation: mockOpenModalConfirmation,
  }),
}))

jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useCopyToClipboard: () => [undefined, mockCopyToClipboard],
}))

jest.mock('../hooks/use-service/use-service', () => ({
  useService: () => ({
    data: mockService,
  }),
}))

jest.mock('../hooks/use-deployment-status/use-deployment-status', () => {
  return {
    ...jest.requireActual('../hooks/use-deployment-status/use-deployment-status'),
    useDeploymentStatus: () => ({
      data: mockDeploymentStatus,
    }),
  }
})

jest.mock('../hooks/use-running-status/use-running-status', () => ({
  useRunningStatus: () => ({
    data: mockRunningState,
  }),
}))

jest.mock('../hooks/use-service-stack/use-service-stack', () => ({
  useServiceStack: () => mockServiceStack,
}))

jest.mock('../hooks/use-deploy-service/use-deploy-service', () => ({
  useDeployService: () => ({
    mutate: mockDeployService,
  }),
}))

jest.mock('../hooks/use-delete-service/use-delete-service', () => ({
  useDeleteService: () => ({
    mutateAsync: mockDeleteService,
  }),
}))

jest.mock('../service-remove-modal/use-service-remove-modal/use-service-remove-modal', () => ({
  __esModule: true,
  default: () => ({
    openServiceRemoveModal: mockOpenServiceRemoveModal,
  }),
}))

describe('ServiceActions', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockNavigate.mockReset()
    mockService = helmFactoryMock(1)[0]
    mockDeploymentStatus = {
      state: 'READY',
      service_deployment_status: 'OUT_OF_DATE',
    }
    mockRunningState = {
      state: 'RUNNING',
    }
    mockServiceStack = { mayBeStackPart: false, isLoading: false }
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('should match manage deployment snapshot', async () => {
    const { userEvent, baseElement } = renderWithProviders(
      <ServiceActions serviceId={mockService.id} environment={mockEnvironment} />,
      {
        container: document.body,
      }
    )
    const buttonManageDeployment = screen.getByLabelText(/manage deployment/i)
    await userEvent.click(buttonManageDeployment)

    expect(baseElement).toMatchSnapshot()
  })

  it('should match other actions snapshot', async () => {
    const { userEvent, baseElement } = renderWithProviders(
      <ServiceActions serviceId={mockService.id} environment={mockEnvironment} />,
      {
        container: document.body,
      }
    )
    const buttonOtherActions = screen.getByLabelText(/other actions/i)
    await userEvent.click(buttonOtherActions)

    expect(baseElement).toMatchSnapshot()
  })

  it('should display access infos in other actions for supported services', async () => {
    mockService = databaseFactoryMock(1)[0]
    const { userEvent } = renderWithProviders(
      <ServiceActions serviceId={mockService.id} environment={mockEnvironment} variant="header" />,
      {
        container: document.body,
      }
    )

    const buttonOtherActions = screen.getByLabelText(/other actions/i)
    await userEvent.click(buttonOtherActions)

    expect(screen.getByRole('menuitem', { name: /access infos/i })).toBeInTheDocument()
  })

  it('should open service metadata without copying immediately and copy identifiers independently', async () => {
    const { userEvent } = renderWithProviders(
      <ServiceActions serviceId={mockService.id} environment={mockEnvironment} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/other actions/i))
    expect(screen.queryByRole('menuitem', { name: /copy identifier/i })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('menuitem', { name: /service metadata/i }))

    expect(mockCopyToClipboard).not.toHaveBeenCalled()
    expect(screen.getByText('Cluster ID')).toBeInTheDocument()
    expect(screen.getByText('Organization ID')).toBeInTheDocument()
    expect(screen.getByText('Project ID')).toBeInTheDocument()
    expect(screen.getByText('Environment ID')).toBeInTheDocument()
    expect(screen.getByText('Service ID')).toBeInTheDocument()

    await userEvent.keyboard('{ArrowRight}{End}')
    expect(screen.getByRole('menuitem', { name: /service id/i })).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    expect(mockCopyToClipboard).toHaveBeenCalledWith(mockService.id)
  })

  it('should offer to deploy another image version for an image container', async () => {
    mockService = containerFactoryMock(1)[0]
    const { userEvent } = renderWithProviders(
      <ServiceActions serviceId={mockService.id} environment={mockEnvironment} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/manage deployment/i))

    expect(screen.getByRole('menuitem', { name: /deploy another version/i })).toBeInTheDocument()
  })

  it('should deploy another commit for a Git container, not an image tag', async () => {
    const container = gitContainerFactoryMock(1)[0]
    mockService = container
    const { userEvent } = renderWithProviders(
      <ServiceActions serviceId={mockService.id} environment={mockEnvironment} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/manage deployment/i))
    await userEvent.click(screen.getByRole('menuitem', { name: /deploy another version/i }))

    const { content } = mockOpenModal.mock.calls[0][0]
    expect(content.props.serviceType).toBe('CONTAINER')
    expect(content.props.gitRepository).toEqual(
      isContainerGitSource(container.source) && container.source.git_repository
    )
    expect(content.props).not.toHaveProperty('containerSource')

    content.props.onSubmit('commit-id')

    expect(mockDeployService).toHaveBeenCalledWith({
      serviceId: container.id,
      serviceType: 'CONTAINER',
      request: { git_commit_id: 'commit-id' },
    })
  })

  it('should deploy a Git container at its stored commit without a request body', async () => {
    mockService = gitContainerFactoryMock(1)[0]
    const { userEvent } = renderWithProviders(
      <ServiceActions serviceId={mockService.id} environment={mockEnvironment} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/manage deployment/i))
    await userEvent.click(screen.getByRole('menuitem', { name: /^deploy$/i }))

    expect(mockDeployService).toHaveBeenCalledWith({
      serviceId: mockService.id,
      serviceType: 'CONTAINER',
    })
  })

  it('should deploy another image tag for an image application', async () => {
    const application = imageApplicationFactoryMock(1)[0]
    mockService = application
    const { userEvent } = renderWithProviders(
      <ServiceActions serviceId={mockService.id} environment={mockEnvironment} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/manage deployment/i))
    await userEvent.click(screen.getByRole('menuitem', { name: /deploy another version/i }))

    const { content } = mockOpenModal.mock.calls[0][0]
    expect(content.props.containerSource).toEqual(application.source.image)
    expect(content.props.currentVersion).toBe('1.4.2')
    expect(content.props).not.toHaveProperty('gitRepository')

    content.props.onSubmit('1.5.0')

    expect(mockDeployService).toHaveBeenCalledWith({
      serviceId: application.id,
      serviceType: 'APPLICATION',
      request: { image_tag: '1.5.0' },
    })
  })

  it('should deploy another commit for a Git application', async () => {
    const application = applicationFactoryMock(1)[0]
    mockService = application
    const { userEvent } = renderWithProviders(
      <ServiceActions serviceId={mockService.id} environment={mockEnvironment} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/manage deployment/i))
    await userEvent.click(screen.getByRole('menuitem', { name: /deploy another version/i }))

    const { content } = mockOpenModal.mock.calls[0][0]
    expect(content.props.gitRepository).toEqual(application.git_repository)
    expect(content.props).not.toHaveProperty('containerSource')

    content.props.onSubmit('commit-id')

    expect(mockDeployService).toHaveBeenCalledWith({
      serviceId: application.id,
      serviceType: 'APPLICATION',
      request: { git_commit_id: 'commit-id' },
    })
  })

  it('should redeploy directly without opening a modal when no changes are pending', async () => {
    mockDeploymentStatus = {
      state: 'DEPLOYED',
      service_deployment_status: 'UP_TO_DATE',
    }

    const { userEvent } = renderWithProviders(
      <ServiceActions serviceId={mockService.id} environment={mockEnvironment} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/manage deployment/i))
    await userEvent.click(screen.getByRole('menuitem', { name: /redeploy/i }))

    expect(mockDeployService).toHaveBeenCalledWith({
      serviceId: mockService.id,
      serviceType: mockService.serviceType,
    })
    expect(mockOpenModal).not.toHaveBeenCalled()
    expect(mockOpenModalConfirmation).not.toHaveBeenCalled()
  })

  it('should keep a confirmation modal for stop', async () => {
    mockDeploymentStatus = {
      state: 'DEPLOYED',
      service_deployment_status: 'UP_TO_DATE',
    }

    const { userEvent } = renderWithProviders(
      <ServiceActions serviceId={mockService.id} environment={mockEnvironment} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/manage deployment/i))
    await userEvent.click(screen.getByRole('menuitem', { name: /stop/i }))

    expect(mockOpenModalConfirmation).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Confirm stop',
        name: mockService.name,
      })
    )
  })

  it('should keep a confirmation modal for cancel deployment', async () => {
    mockDeploymentStatus = {
      state: 'DEPLOYING',
      service_deployment_status: 'UP_TO_DATE',
    }

    const { userEvent } = renderWithProviders(
      <ServiceActions serviceId={mockService.id} environment={mockEnvironment} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/manage deployment/i))
    await userEvent.click(screen.getByRole('menuitem', { name: /cancel deployment/i }))

    expect(mockOpenModalConfirmation).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Cancel deployment',
        name: mockService.name,
      })
    )
  })

  it('should use a simple delete confirmation when the service has never been deployed', async () => {
    mockDeploymentStatus = {
      state: 'READY',
      service_deployment_status: 'NEVER_DEPLOYED',
    }

    const { userEvent } = renderWithProviders(
      <ServiceActions serviceId={mockService.id} environment={mockEnvironment} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/other actions/i))
    await userEvent.click(screen.getByRole('menuitem', { name: /remove service/i }))

    expect(mockOpenModalConfirmation).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Delete service',
        name: mockService.name,
        confirmationMethod: 'action',
      })
    )
    expect(mockOpenServiceRemoveModal).not.toHaveBeenCalled()

    const { action } = mockOpenModalConfirmation.mock.calls[0][0]
    await action()

    expect(mockDeleteService).toHaveBeenCalledWith({
      serviceId: mockService.id,
      serviceType: mockService.serviceType,
    })
    expect(mockNavigate).toHaveBeenCalledWith({
      to: '/organization/$organizationId/project/$projectId/environment/$environmentId/overview',
      params: {
        organizationId: mockEnvironment.organization.id,
        projectId: mockEnvironment.project.id,
        environmentId: mockEnvironment.id,
      },
    })
  })

  it('should propagate deletion errors from the confirmation modal action', async () => {
    const error = new Error('Deletion failed')
    mockDeleteService.mockRejectedValueOnce(error)
    mockDeploymentStatus = {
      state: 'READY',
      service_deployment_status: 'NEVER_DEPLOYED',
    }

    const { userEvent } = renderWithProviders(
      <ServiceActions serviceId={mockService.id} environment={mockEnvironment} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/other actions/i))
    await userEvent.click(screen.getByRole('menuitem', { name: /remove service/i }))

    const { action } = mockOpenModalConfirmation.mock.calls[0][0]

    await expect(action()).rejects.toBe(error)
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it('should keep the remove modal when the service has already been deployed', async () => {
    const { userEvent } = renderWithProviders(
      <ServiceActions serviceId={mockService.id} environment={mockEnvironment} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/other actions/i))
    await userEvent.click(screen.getByRole('menuitem', { name: /remove service/i }))

    expect(mockOpenServiceRemoveModal).toHaveBeenCalledWith(expect.objectContaining({ title: 'Remove service' }))
    expect(mockOpenModalConfirmation).not.toHaveBeenCalled()
  })

  it('should handle deletion errors after the remove modal has closed', async () => {
    const error = new Error('Deletion failed')
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation()
    mockDeleteService.mockRejectedValueOnce(error)

    const { userEvent } = renderWithProviders(
      <ServiceActions serviceId={mockService.id} environment={mockEnvironment} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/other actions/i))
    await userEvent.click(screen.getByRole('menuitem', { name: /remove service/i }))

    const { actions } = mockOpenServiceRemoveModal.mock.calls[0][0]
    const deleteAction = actions.find(({ id }: { id: string }) => id === 'delete')

    await expect(
      deleteAction.callback({ action: 'delete', name: 'delete', skipDestroy: false })
    ).resolves.toBeUndefined()
    expect(consoleErrorSpy).toHaveBeenCalledWith(error)
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  describe('on a part of a stack', () => {
    beforeEach(() => {
      mockServiceStack = { mayBeStackPart: true, isLoading: false }
    })

    it('keeps only its logs, IDs and settings', async () => {
      const { userEvent } = renderWithProviders(
        <ServiceActions serviceId={mockService.id} environment={mockEnvironment} />
      )

      expect(screen.queryByLabelText(/manage deployment/i)).not.toBeInTheDocument()
      expect(screen.getByLabelText('Logs')).toBeInTheDocument()
      await userEvent.click(screen.getByLabelText(/other actions/i))

      expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Service metadata', 'Settings'])
    })

    it('keeps only the menu in the header of its page', () => {
      renderWithProviders(<ServiceActions serviceId={mockService.id} environment={mockEnvironment} variant="header" />)

      expect(screen.queryByLabelText(/manage deployment/i)).not.toBeInTheDocument()
      expect(screen.queryByLabelText('Logs')).not.toBeInTheDocument()
      expect(screen.getByLabelText(/other actions/i)).toBeInTheDocument()
    })

    it('shows no deploy button on its deployments and logs pages', () => {
      const { container } = renderWithProviders(
        <ServiceActions serviceId={mockService.id} environment={mockEnvironment} variant="deploy-dropdown-only" />
      )

      expect(container).toBeEmptyDOMElement()
    })
  })

  it('waits for the stacks before showing the actions of a service that may be a part', () => {
    mockServiceStack = { mayBeStackPart: false, isLoading: true }
    renderWithProviders(<ServiceActions serviceId={mockService.id} environment={mockEnvironment} />)

    expect(screen.queryByLabelText(/manage deployment/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/other actions/i)).not.toBeInTheDocument()
  })
})

describe('ServiceActions audit logs', () => {
  it.each([
    ['a Helm chart', () => helmFactoryMock(1)[0]],
    ['a database', () => databaseFactoryMock(1)[0]],
  ])('should open the Audit Logs tab of %s', async (_, createService) => {
    mockService = createService() as typeof mockService
    mockServiceStack = { mayBeStackPart: false, isLoading: false }
    mockLink.mockClear()
    const { userEvent } = renderWithProviders(
      <ServiceActions serviceId={mockService.id} environment={mockEnvironment} />,
      { container: document.body }
    )

    await userEvent.click(screen.getByLabelText(/other actions/i))

    expect(screen.getByRole('menuitem', { name: 'Audit logs' })).toHaveAttribute(
      'to',
      '/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/audit-logs'
    )
    expect(mockLink).toHaveBeenCalledWith({
      to: '/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/audit-logs',
      params: {
        organizationId: mockEnvironment.organization.id,
        projectId: mockEnvironment.project.id,
        environmentId: mockEnvironment.id,
        serviceId: mockService.id,
      },
      search: undefined,
    })
  })
})
