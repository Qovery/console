import {
  ClusterDeploymentStatusEnum,
  ClusterStateEnum,
  type ClusterStatus,
  GitProviderEnum,
  KubernetesEnum,
} from 'qovery-typescript-axios'
import type { ReactNode } from 'react'
import { clusterFactoryMock } from '@qovery/shared/factories'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { ClusterActions } from './cluster-actions'

const mockCluster = clusterFactoryMock(1)[0]
const mockOpenModal = jest.fn()
const mockOpenModalConfirmation = jest.fn()
const mockCopyToClipboard = jest.fn()
let mockRunningStatus: string | undefined
let mockClusterStatus: ClusterStatus = {
  cluster_id: mockCluster.id,
  status: ClusterStateEnum.DEPLOYED,
  is_deployed: true,
}

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useNavigate: () => jest.fn(),
  useLocation: () => ({ pathname: '/', search: '' }),
  useRouter: () => ({
    buildLocation: () => ({ href: '/' }),
  }),
  Link: ({ children, ...props }: { children?: ReactNode; [key: string]: unknown }) => <a {...props}>{children}</a>,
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

jest.mock('../hooks/use-cluster-running-status/use-cluster-running-status', () => ({
  ...jest.requireActual('../hooks/use-cluster-running-status/use-cluster-running-status'),
  useClusterRunningStatus: () => ({ data: mockRunningStatus }),
}))

describe('ClusterActions', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockRunningStatus = undefined
    mockCluster.deployment_status = ClusterDeploymentStatusEnum.UP_TO_DATE
    mockClusterStatus = {
      cluster_id: mockCluster.id,
      status: ClusterStateEnum.DEPLOYED,
      is_deployed: true,
    }
  })

  it('should match manage deployment snapshot', async () => {
    const { userEvent, baseElement } = renderWithProviders(
      <ClusterActions cluster={mockCluster} clusterStatus={mockClusterStatus} />,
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
      <ClusterActions cluster={mockCluster} clusterStatus={mockClusterStatus} />,
      {
        container: document.body,
      }
    )
    const buttonOtherActions = screen.getByLabelText(/other actions/i)
    await userEvent.click(buttonOtherActions)

    expect(baseElement).toMatchSnapshot()
  })

  it('should match outdated snapshot', async () => {
    mockCluster.deployment_status = ClusterDeploymentStatusEnum.OUT_OF_DATE
    const { userEvent, baseElement } = renderWithProviders(
      <ClusterActions cluster={mockCluster} clusterStatus={mockClusterStatus} />,
      {
        container: document.body,
      }
    )
    const buttonOtherActions = screen.getByLabelText(/other actions/i)
    await userEvent.click(buttonOtherActions)

    expect(baseElement).toMatchSnapshot()
  })

  it('should show "Update another version" for EKS Anywhere clusters with git source', async () => {
    const eksAnywhereCluster = {
      ...clusterFactoryMock(1)[0],
      deployment_status: ClusterDeploymentStatusEnum.UP_TO_DATE,
      kubernetes: KubernetesEnum.PARTIALLY_MANAGED,
      infrastructure_charts_parameters: {
        eks_anywhere_parameters: {
          git_repository: {
            url: 'https://github.com/Qovery/k8s-event-logger.git',
            branch: 'main',
            commit_id: '1234567',
            git_token_id: 'token-id',
            provider: GitProviderEnum.GITHUB,
          },
          yaml_file_path: '/cluster.yaml',
        },
      },
    }

    const { userEvent } = renderWithProviders(
      <ClusterActions cluster={eksAnywhereCluster} clusterStatus={mockClusterStatus} />,
      {
        container: document.body,
      }
    )

    const buttonManageDeployment = screen.getByLabelText(/manage deployment/i)
    await userEvent.click(buttonManageDeployment)

    expect(screen.getByText('Update another version')).toBeInTheDocument()
  })

  it('should show "Update" instead of "Install" for non-deployed EKS Anywhere clusters', async () => {
    const eksAnywhereCluster = {
      ...clusterFactoryMock(1)[0],
      deployment_status: ClusterDeploymentStatusEnum.UP_TO_DATE,
      kubernetes: KubernetesEnum.PARTIALLY_MANAGED,
    }
    const notDeployedClusterStatus: ClusterStatus = {
      cluster_id: eksAnywhereCluster.id,
      status: ClusterStateEnum.READY,
      is_deployed: false,
    }

    const { userEvent } = renderWithProviders(
      <ClusterActions cluster={eksAnywhereCluster} clusterStatus={notDeployedClusterStatus} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/manage deployment/i))

    expect(screen.getByRole('menuitem', { name: 'Update' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Install' })).not.toBeInTheDocument()
  })

  it('should open update modal when selecting "Update" on non-deployed EKS Anywhere cluster', async () => {
    const eksAnywhereCluster = {
      ...clusterFactoryMock(1)[0],
      deployment_status: ClusterDeploymentStatusEnum.UP_TO_DATE,
      kubernetes: KubernetesEnum.PARTIALLY_MANAGED,
    }
    const notDeployedClusterStatus: ClusterStatus = {
      cluster_id: eksAnywhereCluster.id,
      status: ClusterStateEnum.READY,
      is_deployed: false,
    }

    const { userEvent } = renderWithProviders(
      <ClusterActions cluster={eksAnywhereCluster} clusterStatus={notDeployedClusterStatus} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/manage deployment/i))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Update' }))

    expect(mockOpenModal).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.anything(),
      })
    )
  })

  it('should not show "Update another version" without EKS Anywhere git source', async () => {
    const eksAnywhereCluster = {
      ...clusterFactoryMock(1)[0],
      deployment_status: ClusterDeploymentStatusEnum.UP_TO_DATE,
      kubernetes: KubernetesEnum.PARTIALLY_MANAGED,
    }

    const { userEvent } = renderWithProviders(
      <ClusterActions cluster={eksAnywhereCluster} clusterStatus={mockClusterStatus} />,
      {
        container: document.body,
      }
    )

    const buttonManageDeployment = screen.getByLabelText(/manage deployment/i)
    await userEvent.click(buttonManageDeployment)

    expect(screen.queryByText('Update another version')).not.toBeInTheDocument()
  })

  it('should show "Copy cluster JWT" in other actions for EKS Anywhere clusters', async () => {
    const eksAnywhereCluster = {
      ...clusterFactoryMock(1)[0],
      deployment_status: ClusterDeploymentStatusEnum.UP_TO_DATE,
      kubernetes: KubernetesEnum.PARTIALLY_MANAGED,
    }

    const { userEvent } = renderWithProviders(
      <ClusterActions cluster={eksAnywhereCluster} clusterStatus={mockClusterStatus} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/other actions/i))

    expect(screen.getByText('Copy cluster JWT')).toBeInTheDocument()
  })

  it('should not show "Copy cluster JWT" for non EKS Anywhere clusters', async () => {
    const { userEvent } = renderWithProviders(
      <ClusterActions cluster={mockCluster} clusterStatus={mockClusterStatus} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/other actions/i))

    expect(screen.queryByText('Copy cluster JWT')).not.toBeInTheDocument()
  })

  it('should open cluster metadata without copying immediately', async () => {
    const cluster = {
      ...mockCluster,
      id: '61d95abd-b777-4f53-b832-58c7e7f6f1bf',
    }

    const { userEvent } = renderWithProviders(<ClusterActions cluster={cluster} clusterStatus={mockClusterStatus} />, {
      container: document.body,
    })

    await userEvent.click(screen.getByLabelText(/other actions/i))
    expect(screen.queryByRole('menuitem', { name: /copy identifier/i })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('menuitem', { name: /cluster metadata/i }))

    expect(mockCopyToClipboard).not.toHaveBeenCalled()
    expect(screen.getByText('Cluster ID')).toBeInTheDocument()
    expect(screen.getByText('Short cluster ID')).toBeInTheDocument()
    expect(screen.getByText('61d95abd-b777-4f53-b832-58c7e7f6f1bf')).toBeInTheDocument()
    expect(screen.getByText('z61d95abd')).toBeInTheDocument()
  })

  it('should keep a confirmation modal for stop', async () => {
    const { userEvent } = renderWithProviders(
      <ClusterActions cluster={mockCluster} clusterStatus={mockClusterStatus} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/manage deployment/i))
    await userEvent.click(screen.getByRole('menuitem', { name: /stop/i }))

    expect(mockOpenModalConfirmation).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Confirm stop',
        name: mockCluster.name,
      })
    )
  })

  it('should keep a confirmation modal for kubernetes upgrades', async () => {
    mockClusterStatus = {
      ...mockClusterStatus,
      next_k8s_available_version: '1.29',
    }

    const { userEvent } = renderWithProviders(
      <ClusterActions cluster={mockCluster} clusterStatus={mockClusterStatus} />,
      {
        container: document.body,
      }
    )

    await userEvent.click(screen.getByLabelText(/manage deployment/i))
    await userEvent.click(screen.getByRole('menuitem', { name: /upgrade k8s to 1.29/i }))

    expect(mockOpenModalConfirmation).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Confirm upgrade',
        name: mockCluster.name,
      })
    )
  })

  it('labels the card action as deployments when it opens deployment history', () => {
    renderWithProviders(<ClusterActions cluster={mockCluster} clusterStatus={mockClusterStatus} variant="card" />)

    expect(screen.getByRole('button', { name: 'Deployments' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Logs' })).not.toBeInTheDocument()
  })

  describe.each([
    { cloudProvider: 'AWS' as const, guideType: 'MANAGED' },
    { cloudProvider: 'ON_PREMISE' as const, guideType: 'ON_PREMISE' },
  ])('Installation guide button of a self-managed $cloudProvider cluster', ({ cloudProvider, guideType }) => {
    const renderGuideButton = () => {
      const { container, userEvent } = renderWithProviders(
        <ClusterActions
          cluster={{ ...mockCluster, kubernetes: KubernetesEnum.SELF_MANAGED, cloud_provider: cloudProvider }}
          clusterStatus={mockClusterStatus}
          variant="card"
        />
      )
      // The installation guide button is only named by its tooltip.
      const button = container.querySelector('.fa-circle-info')?.closest('button') as HTMLButtonElement
      return { button, userEvent }
    }

    it('is outlined in yellow until a running status is received', () => {
      const { button } = renderGuideButton()

      expect(button).toHaveClass('border', 'border-warning-subtle')
    })

    it('is outlined in neutral once a running status is received', () => {
      mockRunningStatus = 'NotFound'
      const { button } = renderGuideButton()

      expect(button).toHaveClass('border', 'border-neutral', 'bg-surface-neutral')
    })

    it(`opens the ${guideType} guide`, async () => {
      const { button, userEvent } = renderGuideButton()

      await userEvent.click(button)

      expect(mockOpenModal).toHaveBeenCalledTimes(1)
      expect(mockOpenModal.mock.calls[0][0].content.props).toMatchObject({ mode: 'EDIT', type: guideType })
    })
  })

  describe('Catalog-managed clusters', () => {
    const selfManagedCluster = {
      ...mockCluster,
      kubernetes: KubernetesEnum.SELF_MANAGED,
      cloud_provider: 'AWS' as const,
    }
    const catalogManagedCluster = { ...selfManagedCluster, is_catalog_managed: true }

    it('keeps the installation guide for self-managed clusters not managed by the platform catalog', () => {
      const { container } = renderWithProviders(
        <ClusterActions cluster={selfManagedCluster} clusterStatus={mockClusterStatus} />
      )

      // The installation guide button is only named by its tooltip.
      expect(container.querySelector('.fa-circle-info')).toBeInTheDocument()
      expect(screen.queryByLabelText(/manage deployment/i)).not.toBeInTheDocument()
    })

    it('offers to deploy a catalog-managed cluster, without stopping it', async () => {
      const { userEvent } = renderWithProviders(
        <ClusterActions
          cluster={catalogManagedCluster}
          clusterStatus={{ ...mockClusterStatus, status: ClusterStateEnum.READY }}
        />,
        { container: document.body }
      )

      expect(document.body.querySelector('.fa-circle-info')).not.toBeInTheDocument()
      await userEvent.click(screen.getByLabelText(/manage deployment/i))

      expect(screen.getByRole('menuitem', { name: 'Deploy' })).toBeInTheDocument()
      expect(screen.queryByRole('menuitem', { name: /stop/i })).not.toBeInTheDocument()
    })

    it('offers to redeploy a deployed catalog-managed cluster, without upgrading Kubernetes', async () => {
      const { userEvent } = renderWithProviders(
        <ClusterActions
          cluster={catalogManagedCluster}
          clusterStatus={{ ...mockClusterStatus, next_k8s_available_version: '1.29' }}
        />,
        { container: document.body }
      )

      await userEvent.click(screen.getByLabelText(/manage deployment/i))

      expect(screen.getByRole('menuitem', { name: 'Update' })).toBeInTheDocument()
      expect(screen.queryByRole('menuitem', { name: /upgrade k8s/i })).not.toBeInTheDocument()
      expect(screen.queryByRole('menuitem', { name: /stop/i })).not.toBeInTheDocument()
    })

    it('shows the deployments card action for catalog-managed clusters', () => {
      renderWithProviders(
        <ClusterActions cluster={catalogManagedCluster} clusterStatus={mockClusterStatus} variant="card" />
      )

      expect(screen.getByRole('button', { name: 'Deployments' })).toBeInTheDocument()
    })
  })
})
