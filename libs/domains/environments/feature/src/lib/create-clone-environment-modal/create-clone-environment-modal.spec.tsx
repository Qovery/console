import { type Cluster, EnvironmentModeEnum, KubernetesEnum } from 'qovery-typescript-axios'
import selectEvent from 'react-select-event'
import * as clustersDomain from '@qovery/domains/clusters/feature'
import * as projectsDomain from '@qovery/domains/projects/feature'
import * as servicesDomain from '@qovery/domains/services/feature'
import { clusterFactoryMock, environmentFactoryMock } from '@qovery/shared/factories'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import * as useCloneEnvironment from '../hooks/use-clone-environment/use-clone-environment'
import * as useCreateEnvironment from '../hooks/use-create-environment/use-create-environment'
import CreateCloneEnvironmentModal, { type CreateCloneEnvironmentModalProps } from './create-clone-environment-modal'

let props: CreateCloneEnvironmentModalProps

const useClustersMockSpy = jest.spyOn(clustersDomain, 'useClusters') as jest.Mock
const useProjectsMockSpy = jest.spyOn(projectsDomain, 'useProjects') as jest.Mock
const useServicesMockSpy = jest.spyOn(servicesDomain, 'useServices') as jest.Mock
const useCloneEnvironmentMockSpy = jest.spyOn(useCloneEnvironment, 'useCloneEnvironment') as jest.Mock
const useCreateEnvironmentMockSpy = jest.spyOn(useCreateEnvironment, 'useCreateEnvironment') as jest.Mock

const mockClusters = clusterFactoryMock(3, 'AWS')

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useNavigate: () => jest.fn(),
}))

describe('CreateCloneEnvironmentModal', () => {
  beforeEach(() => {
    props = {
      onClose: jest.fn(),
      environmentToClone: undefined,
      organizationId: '0',
      projectId: '1',
    }

    useClustersMockSpy.mockReturnValue({
      data: mockClusters,
    })
    useProjectsMockSpy.mockReturnValue({
      data: [{ id: '1', name: 'Project 1' }],
    })
    useServicesMockSpy.mockReturnValue({
      data: [],
    })
    useCloneEnvironmentMockSpy.mockReturnValue({
      mutateAsync: jest.fn(() => Promise.resolve({ id: '1' })),
    })
    useCreateEnvironmentMockSpy.mockReturnValue({
      mutateAsync: jest.fn(() => Promise.resolve({ id: '1' })),
    })
  })

  it('should render successfully', () => {
    const { baseElement } = renderWithProviders(<CreateCloneEnvironmentModal {...props} />)
    expect(baseElement).toBeTruthy()
  })

  it('should match snapshots', () => {
    const { baseElement } = renderWithProviders(<CreateCloneEnvironmentModal {...props} />)
    expect(baseElement).toMatchSnapshot()
  })

  describe('creation mode', function () {
    it('should submit form on click on button', async () => {
      const { userEvent } = renderWithProviders(<CreateCloneEnvironmentModal {...props} />)

      const input = screen.getByTestId('input-text')

      await userEvent.type(input, 'test')

      await selectEvent.select(screen.getByLabelText('Cluster'), `${mockClusters[2].name} - Managed (EKS)`, {
        container: document.body,
      })

      await selectEvent.select(screen.getByLabelText('Type'), 'Staging', { container: document.body })

      const submitButton = screen.getByTestId('submit-button')
      await userEvent.click(submitButton)

      expect(useCreateEnvironmentMockSpy().mutateAsync).toHaveBeenCalledWith({
        projectId: '1',
        payload: {
          cluster: mockClusters[2].id,
          mode: EnvironmentModeEnum.STAGING,
          name: 'test',
        },
      })
    })
  })

  describe('cloning mode', function () {
    it('should submit form on click on button', async () => {
      const mockEnv = environmentFactoryMock(1)[0]
      const { userEvent } = renderWithProviders(<CreateCloneEnvironmentModal {...props} environmentToClone={mockEnv} />)

      const inputs = screen.getAllByTestId('input-text')

      await userEvent.clear(inputs[1])
      await userEvent.type(inputs[1], 'test')

      await selectEvent.select(screen.getByLabelText('Cluster'), `${mockClusters[2].name} - Managed (EKS)`, {
        container: document.body,
      })

      await selectEvent.select(screen.getByLabelText('Type'), 'Staging', { container: document.body })

      const submitButton = screen.getByTestId('submit-button')
      await userEvent.click(submitButton)

      expect(useCloneEnvironmentMockSpy().mutateAsync).toHaveBeenCalledWith({
        environmentId: mockEnv.id,
        payload: {
          cluster_id: mockClusters[2].id,
          mode: EnvironmentModeEnum.STAGING,
          name: 'test',
          project_id: '1',
        },
      })
    })

    it('should warn that ArgoCD imported services will not be cloned for mixed environments', () => {
      const mockEnv = environmentFactoryMock(1)[0]
      useServicesMockSpy.mockReturnValue({
        data: [
          {
            id: 'qovery-service-1',
            name: 'Qovery service',
            service_type: 'APPLICATION',
            serviceType: 'APPLICATION',
          },
          {
            id: 'argocd-service-1',
            name: 'ArgoCD service',
            service_type: 'ARGOCD_APP',
            serviceType: 'ARGOCD_APP',
          },
        ],
      })

      renderWithProviders(<CreateCloneEnvironmentModal {...props} environmentToClone={mockEnv} />)

      expect(screen.getByText('ArgoCD imported services will not be cloned.')).toBeInTheDocument()
    })

    it('should not warn for ArgoCD-only environments', () => {
      const mockEnv = environmentFactoryMock(1)[0]
      useServicesMockSpy.mockReturnValue({
        data: [
          {
            id: 'argocd-service-1',
            name: 'ArgoCD service',
            service_type: 'ARGOCD_APP',
            serviceType: 'ARGOCD_APP',
          },
        ],
      })

      renderWithProviders(<CreateCloneEnvironmentModal {...props} environmentToClone={mockEnv} />)

      expect(screen.queryByText('ArgoCD imported services will not be cloned.')).not.toBeInTheDocument()
    })
  })

  describe('network isolation hints', () => {
    const CREATE_HINT =
      "Network isolation starts with this cluster's default. You can change it later in the environment's Network settings."
    const CLONE_HINT =
      'The clone keeps network isolation on and its allowed traffic sources, copied from the source environment.'
    const UNSUPPORTED_WARNING =
      "Network isolation doesn't work on this cluster: the clone keeps the setting, but it won't be isolated."

    const supportedCluster = {
      ...mockClusters[0],
      id: 'supported',
      name: 'supported',
      cloud_provider: 'AWS',
      kubernetes: KubernetesEnum.MANAGED,
    } as Cluster
    const unsupportedCluster = {
      ...mockClusters[1],
      id: 'unsupported',
      name: 'unsupported',
      cloud_provider: 'AWS',
      kubernetes: KubernetesEnum.SELF_MANAGED,
    } as Cluster

    beforeEach(() => {
      useClustersMockSpy.mockReturnValue({ data: [supportedCluster, unsupportedCluster] })
    })

    const selectCluster = (label: string) =>
      selectEvent.select(screen.getByLabelText('Cluster'), label, { container: document.body })

    it('says where isolation comes from on a supported cluster, and sends no isolated', async () => {
      const { userEvent } = renderWithProviders(<CreateCloneEnvironmentModal {...props} />)

      await userEvent.type(screen.getByTestId('input-text'), 'test')
      await selectCluster('supported - Managed (EKS)')
      expect(screen.getByText(CREATE_HINT)).toBeInTheDocument()
      await userEvent.click(screen.getByTestId('submit-button'))

      expect(useCreateEnvironmentMockSpy().mutateAsync).toHaveBeenCalledWith({
        projectId: '1',
        payload: { cluster: 'supported', mode: EnvironmentModeEnum.DEVELOPMENT, name: 'test' },
      })
    })

    it('gives no hint on an unsupported cluster', async () => {
      renderWithProviders(<CreateCloneEnvironmentModal {...props} />)

      await selectCluster('unsupported - Self-managed')

      expect(screen.queryByText(CREATE_HINT)).not.toBeInTheDocument()
    })

    it('says the clone keeps isolation on a supported cluster, and sends no isolated', async () => {
      const source = { ...environmentFactoryMock(1)[0], isolated: true }
      const { userEvent } = renderWithProviders(<CreateCloneEnvironmentModal {...props} environmentToClone={source} />)

      await selectCluster('supported - Managed (EKS)')
      expect(screen.getByText(CLONE_HINT)).toBeInTheDocument()
      expect(screen.queryByText(CREATE_HINT)).not.toBeInTheDocument()
      expect(screen.queryByText(UNSUPPORTED_WARNING)).not.toBeInTheDocument()
      await userEvent.click(screen.getByTestId('submit-button'))

      expect(useCloneEnvironmentMockSpy().mutateAsync).toHaveBeenCalledWith({
        environmentId: source.id,
        payload: {
          cluster_id: 'supported',
          mode: EnvironmentModeEnum.DEVELOPMENT,
          name: `${source.name}-clone`,
          project_id: '1',
        },
      })
    })

    it('warns when an isolated source is cloned onto an unsupported cluster', async () => {
      const source = { ...environmentFactoryMock(1)[0], isolated: true }
      renderWithProviders(<CreateCloneEnvironmentModal {...props} environmentToClone={source} />)

      await selectCluster('unsupported - Self-managed')

      expect(screen.getByText(UNSUPPORTED_WARNING)).toBeInTheDocument()
      expect(screen.queryByText(CLONE_HINT)).not.toBeInTheDocument()
    })

    it.each(['supported - Managed (EKS)', 'unsupported - Self-managed'])(
      'gives no isolation hint when a source without isolation is cloned onto %s',
      async (label) => {
        const source = { ...environmentFactoryMock(1)[0], isolated: false }
        renderWithProviders(<CreateCloneEnvironmentModal {...props} environmentToClone={source} />)

        await selectCluster(label)

        expect(screen.queryByText(CLONE_HINT)).not.toBeInTheDocument()
        expect(screen.queryByText(CREATE_HINT)).not.toBeInTheDocument()
        expect(screen.queryByText(UNSUPPORTED_WARNING)).not.toBeInTheDocument()
      }
    )
  })
})
