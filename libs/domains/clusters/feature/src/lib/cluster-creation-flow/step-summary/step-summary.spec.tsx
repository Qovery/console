import posthog from 'posthog-js'
import { useFeatureFlagEnabled } from 'posthog-js/react'
import { CloudProviderEnum } from 'qovery-typescript-axios'
import { type PropsWithChildren } from 'react'
import * as cloudProvidersDomain from '@qovery/domains/cloud-providers/feature'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import {
  ClusterContainerCreateContext,
  type ClusterContainerCreateContextInterface,
  defaultResourcesData,
} from '../cluster-creation-flow'
import StepSummary, { type StepSummaryProps } from './step-summary'

const mockSetCurrentStep = jest.fn()
const mockNavigate = jest.fn()
const mockCreateCluster = jest.fn()
const mockEditCloudProviderInfo = jest.fn()
const mockEditClusterKubeconfig = jest.fn()
const mockDeployCluster = jest.fn()
const mockSetClusterZonesCount = jest.fn()

jest.mock('posthog-js/react', () => ({
  useFeatureFlagEnabled: jest.fn(() => true),
}))

const mockContextValue: ClusterContainerCreateContextInterface = {
  currentStep: 4,
  setCurrentStep: mockSetCurrentStep,
  generalData: {
    name: 'test-cluster',
    cloud_provider: CloudProviderEnum.AWS,
    region: 'us-east-1',
    installation_type: 'MANAGED',
    production: false,
  },
  setGeneralData: jest.fn(),
  resourcesData: defaultResourcesData,
  setResourcesData: jest.fn(),
  featuresData: { vpc_mode: undefined, features: {} },
  setFeaturesData: jest.fn(),
  kubeconfigData: undefined,
  setKubeconfigData: jest.fn(),
  addonsData: { kedaActivated: false, secretManagers: [] },
  setAddonsData: jest.fn(),
  creationFlowUrl: '/organization/org-123/cluster/create/aws',
}

function Wrapper({ children }: PropsWithChildren) {
  return (
    <ClusterContainerCreateContext.Provider value={mockContextValue}>{children}</ClusterContainerCreateContext.Provider>
  )
}

jest.mock('../../hooks/use-create-cluster/use-create-cluster', () => ({
  useCreateCluster: () => ({
    mutateAsync: mockCreateCluster,
    isLoading: false,
  }),
}))

jest.mock('../../hooks/use-edit-cloud-provider-info/use-edit-cloud-provider-info', () => ({
  useEditCloudProviderInfo: () => ({
    mutateAsync: mockEditCloudProviderInfo,
  }),
}))

jest.mock('../../hooks/use-edit-cluster-kubeconfig/use-edit-cluster-kubeconfig', () => ({
  useEditClusterKubeconfig: () => ({
    mutateAsync: mockEditClusterKubeconfig,
  }),
}))

jest.mock('../../hooks/use-deploy-cluster/use-deploy-cluster', () => ({
  useDeployCluster: () => ({
    mutateAsync: mockDeployCluster,
    isLoading: false,
  }),
}))

jest.mock('../../hooks/use-set-cluster-zones-count/use-set-cluster-zones-count', () => ({
  useSetClusterZonesCount: () => ({
    mutateAsync: mockSetClusterZonesCount,
  }),
}))

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useNavigate: () => mockNavigate,
}))

const useCloudProviderInstanceTypesMockSpy = jest.spyOn(
  cloudProvidersDomain,
  'useCloudProviderInstanceTypes'
) as jest.Mock

const defaultProps: StepSummaryProps = {
  organizationId: 'org-123',
}

describe('StepSummary', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ;(useFeatureFlagEnabled as jest.Mock).mockReturnValue(true)
    mockContextValue.generalData = {
      name: 'test-cluster',
      cloud_provider: CloudProviderEnum.AWS,
      region: 'us-east-1',
      installation_type: 'MANAGED',
      production: false,
    }
    mockContextValue.kubeconfigData = undefined
    mockContextValue.resourcesData = defaultResourcesData
    useCloudProviderInstanceTypesMockSpy.mockReturnValue({
      data: [],
    })
  })

  it('should render summary content', async () => {
    renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })

    await waitFor(() => {
      expect(screen.getByText('Ready to install your cluster')).toBeInTheDocument()
      expect(screen.getByTestId('button-create')).toBeInTheDocument()
      expect(screen.getByTestId('button-create-deploy')).toBeInTheDocument()
    })
  })

  it.each(['button-create', 'button-create-deploy'])(
    'should send the extended credentials ID with wide permissions using %s',
    async (buttonTestId) => {
      mockContextValue.generalData = {
        name: 'test-cluster',
        cloud_provider: CloudProviderEnum.AWS,
        region: 'us-east-1',
        installation_type: 'MANAGED',
        production: false,
        credentials: 'extended-role-id',
        credentials_name: 'extended-role',
        restricted_credentials: 'restricted-credential-id',
        restricted_credentials_name: 'restricted-credential',
        using_restrictive_permissions: true,
        slack_webhook_url: ' https://hooks.slack.com/services/test ',
      }
      mockCreateCluster.mockResolvedValue({ id: 'cluster-123' })
      mockEditCloudProviderInfo.mockResolvedValue({})

      const { userEvent } = renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })
      await userEvent.click(screen.getByTestId(buttonTestId))

      await waitFor(() => expect(mockCreateCluster).toHaveBeenCalled())

      const clusterRequest = mockCreateCluster.mock.calls[0][0].clusterRequest
      expect(clusterRequest.wide_permissions).toEqual({
        using_restrictive_permissions: true,
        wide_scope_cloud_account_id: 'extended-role-id',
        slack_webhook_url: 'https://hooks.slack.com/services/test',
      })
      expect(clusterRequest.cloud_provider_credentials).toEqual(
        expect.objectContaining({
          credentials: { id: 'restricted-credential-id', name: 'restricted-credential' },
          wide_permission_credentials: { id: 'extended-role-id', name: 'extended-role' },
        })
      )
    }
  )

  it('should set the zones count after creating a non-production Azure cluster', async () => {
    mockContextValue.generalData = {
      name: 'test-cluster',
      cloud_provider: CloudProviderEnum.AZURE,
      region: 'westeurope',
      installation_type: 'MANAGED',
      production: false,
    }
    mockContextValue.resourcesData = { ...defaultResourcesData, zones_count: '1' }
    mockCreateCluster.mockResolvedValue({ id: 'cluster-123' })
    mockEditCloudProviderInfo.mockResolvedValue({})

    const { userEvent } = renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })
    await userEvent.click(screen.getByTestId('button-create-deploy'))

    await waitFor(() => expect(mockDeployCluster).toHaveBeenCalled())
    expect(mockSetClusterZonesCount).toHaveBeenCalledWith({
      organizationId: 'org-123',
      clusterId: 'cluster-123',
      zonesCount: 1,
    })
    expect(mockSetClusterZonesCount.mock.invocationCallOrder[0]).toBeLessThan(
      mockDeployCluster.mock.invocationCallOrder[0]
    )
  })

  it('should not set the zones count on a production cluster', async () => {
    mockContextValue.generalData = {
      name: 'test-cluster',
      cloud_provider: CloudProviderEnum.AZURE,
      region: 'westeurope',
      installation_type: 'MANAGED',
      production: true,
    }
    mockContextValue.resourcesData = { ...defaultResourcesData, zones_count: '1' }
    mockCreateCluster.mockResolvedValue({ id: 'cluster-123' })
    mockEditCloudProviderInfo.mockResolvedValue({})

    const { userEvent } = renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })
    await userEvent.click(screen.getByTestId('button-create-deploy'))

    await waitFor(() => expect(mockDeployCluster).toHaveBeenCalled())
    expect(mockSetClusterZonesCount).not.toHaveBeenCalled()
  })

  it('should not set the zones count once the feature flag is off', async () => {
    ;(useFeatureFlagEnabled as jest.Mock).mockReturnValue(false)
    mockContextValue.generalData = {
      name: 'test-cluster',
      cloud_provider: CloudProviderEnum.AZURE,
      region: 'westeurope',
      installation_type: 'MANAGED',
      production: false,
    }
    mockContextValue.resourcesData = { ...defaultResourcesData, zones_count: '1' }
    mockCreateCluster.mockResolvedValue({ id: 'cluster-123' })
    mockEditCloudProviderInfo.mockResolvedValue({})

    const { userEvent } = renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })
    await userEvent.click(screen.getByTestId('button-create-deploy'))

    await waitFor(() => expect(mockDeployCluster).toHaveBeenCalled())
    expect(mockSetClusterZonesCount).not.toHaveBeenCalled()
  })

  it('should keep the API default when the flag is off and no zones count was picked', async () => {
    ;(useFeatureFlagEnabled as jest.Mock).mockReturnValue(false)
    mockContextValue.generalData = {
      name: 'test-cluster',
      cloud_provider: CloudProviderEnum.AZURE,
      region: 'westeurope',
      installation_type: 'MANAGED',
      production: false,
    }
    mockContextValue.resourcesData = { ...defaultResourcesData, zones_count: undefined }
    mockCreateCluster.mockResolvedValue({ id: 'cluster-123' })
    mockEditCloudProviderInfo.mockResolvedValue({})

    const { userEvent } = renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })
    await userEvent.click(screen.getByTestId('button-create-deploy'))

    await waitFor(() => expect(mockDeployCluster).toHaveBeenCalled())
    expect(mockSetClusterZonesCount).not.toHaveBeenCalled()
  })

  it('should send the 2 zones default when nothing was picked on a non-production cluster', async () => {
    mockContextValue.generalData = {
      name: 'test-cluster',
      cloud_provider: CloudProviderEnum.AZURE,
      region: 'westeurope',
      installation_type: 'MANAGED',
      production: false,
    }
    mockContextValue.resourcesData = { ...defaultResourcesData, zones_count: undefined }
    mockCreateCluster.mockResolvedValue({ id: 'cluster-123' })
    mockEditCloudProviderInfo.mockResolvedValue({})
    mockSetClusterZonesCount.mockResolvedValue({})

    const { userEvent } = renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })
    await userEvent.click(screen.getByTestId('button-create-deploy'))

    await waitFor(() => expect(mockDeployCluster).toHaveBeenCalled())
    expect(mockSetClusterZonesCount).toHaveBeenCalledWith(expect.objectContaining({ zonesCount: 2 }))
  })

  it('should record the zones count the cluster was created with', async () => {
    const captureSpy = jest.spyOn(posthog, 'capture').mockImplementation(() => undefined)
    mockContextValue.generalData = {
      name: 'test-cluster',
      cloud_provider: CloudProviderEnum.AZURE,
      region: 'westeurope',
      installation_type: 'MANAGED',
      production: false,
    }
    mockContextValue.resourcesData = { ...defaultResourcesData, zones_count: '2' }
    mockCreateCluster.mockResolvedValue({ id: 'cluster-123' })
    mockEditCloudProviderInfo.mockResolvedValue({})

    const { userEvent } = renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })
    await userEvent.click(screen.getByTestId('button-create-deploy'))

    await waitFor(() => expect(mockDeployCluster).toHaveBeenCalled())
    expect(captureSpy).toHaveBeenCalledWith('cluster-zones-count', {
      cloud_provider: 'AZURE',
      production: false,
      zones_count: 2,
    })
  })

  it('should not record the zones count when the flag is off or saving it fails', async () => {
    const captureSpy = jest.spyOn(posthog, 'capture').mockImplementation(() => undefined)
    ;(useFeatureFlagEnabled as jest.Mock).mockReturnValue(false)
    mockContextValue.generalData = {
      name: 'test-cluster',
      cloud_provider: CloudProviderEnum.AZURE,
      region: 'westeurope',
      installation_type: 'MANAGED',
      production: false,
    }
    mockContextValue.resourcesData = { ...defaultResourcesData, zones_count: '1' }
    mockCreateCluster.mockResolvedValue({ id: 'cluster-123' })
    mockEditCloudProviderInfo.mockResolvedValue({})

    const { userEvent, unmount } = renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })
    await userEvent.click(screen.getByTestId('button-create-deploy'))
    await waitFor(() => expect(mockDeployCluster).toHaveBeenCalled())
    expect(captureSpy).not.toHaveBeenCalledWith('cluster-zones-count', expect.anything())
    unmount()
    ;(useFeatureFlagEnabled as jest.Mock).mockReturnValue(true)
    mockSetClusterZonesCount.mockRejectedValueOnce(new Error('boom'))
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const second = renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })
    await second.userEvent.click(screen.getByTestId('button-create-deploy'))
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith({ to: '/organization/org-123/clusters' }))
    expect(captureSpy).not.toHaveBeenCalledWith('cluster-zones-count', expect.anything())
  })

  it('should leave the flow without deploying when saving the zones count fails', async () => {
    mockContextValue.generalData = {
      name: 'test-cluster',
      cloud_provider: CloudProviderEnum.AZURE,
      region: 'westeurope',
      installation_type: 'MANAGED',
      production: false,
    }
    mockContextValue.resourcesData = { ...defaultResourcesData, zones_count: '1' }
    mockCreateCluster.mockResolvedValue({ id: 'cluster-123' })
    mockEditCloudProviderInfo.mockResolvedValue({})
    mockSetClusterZonesCount.mockRejectedValueOnce(new Error('boom'))
    jest.spyOn(console, 'error').mockImplementation(() => undefined)

    const { userEvent } = renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })
    await userEvent.click(screen.getByTestId('button-create-deploy'))

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith({ to: '/organization/org-123/clusters' }))
    expect(mockDeployCluster).not.toHaveBeenCalled()
  })

  it('should set current step on mount', async () => {
    renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })

    await waitFor(() => {
      expect(mockSetCurrentStep).toHaveBeenCalled()
    })
  })

  it('should navigate to clusters when kubeconfig upload fails after partially managed cluster creation', async () => {
    mockContextValue.generalData = {
      name: 'test-cluster',
      description: 'description',
      cloud_provider: CloudProviderEnum.AWS,
      region: 'us-east-1',
      installation_type: 'PARTIALLY_MANAGED',
      production: false,
      credentials: 'cred-id',
      credentials_name: 'cred-name',
      using_restrictive_permissions: true,
      restricted_credentials: 'restricted-cred-id',
      restricted_credentials_name: 'restricted-cred-name',
      slack_webhook_url: 'https://hooks.slack.com/services/test',
    }
    mockContextValue.kubeconfigData = {
      file_name: 'cluster.yml',
      file_content: 'apiVersion: v1',
      file_size: 123,
    }
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const kubeconfigError = new Error('kubeconfig upload failed')
    mockCreateCluster.mockResolvedValue({ id: 'cluster-123' })
    mockEditClusterKubeconfig.mockRejectedValue(kubeconfigError)

    try {
      const { userEvent } = renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })

      await userEvent.click(screen.getByTestId('button-create'))

      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith({ to: '/organization/org-123/clusters' })
      })
      const clusterRequest = mockCreateCluster.mock.calls[0][0].clusterRequest
      expect(clusterRequest).not.toHaveProperty('wide_permissions')
      expect(clusterRequest.cloud_provider_credentials).not.toHaveProperty('wide_permission_credentials')
      expect(consoleErrorSpy).toHaveBeenCalledWith(kubeconfigError)
    } finally {
      // Restore even when an assertion fails, so later tests can still log
      consoleErrorSpy.mockRestore()
    }
  })

  it('should send GCP NAT_GATEWAY using nat_gateway_type format on create', async () => {
    mockContextValue.generalData = {
      name: 'test-gcp-cluster',
      description: 'description',
      cloud_provider: CloudProviderEnum.GCP,
      region: 'europe-west1',
      installation_type: 'MANAGED',
      production: false,
      credentials: 'cred-id',
      credentials_name: 'cred-name',
    }
    mockContextValue.featuresData = {
      vpc_mode: 'DEFAULT',
      features: {
        STATIC_IP: {
          id: 'STATIC_IP',
          title: 'Static IP / Nat Gateways',
          value: true,
        },
        NAT_GATEWAY: {
          id: 'NAT_GATEWAY',
          title: 'NAT Gateway',
          value: true,
          extendedValue: {
            static_ips_enabled: false,
            static_ips_count: 2,
          },
        },
      },
    }

    mockCreateCluster.mockResolvedValue({ id: 'cluster-123' })
    mockEditCloudProviderInfo.mockResolvedValue({})

    const { userEvent } = renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })

    await userEvent.click(screen.getByTestId('button-create'))

    await waitFor(() => {
      expect(mockCreateCluster).toHaveBeenCalledWith(
        expect.objectContaining({
          organizationId: 'org-123',
          clusterRequest: expect.objectContaining({
            cloud_provider: 'GCP',
            features: expect.arrayContaining([
              expect.objectContaining({
                id: 'STATIC_IP',
                value: true,
              }),
              expect.objectContaining({
                id: 'NAT_GATEWAY',
                value: {
                  nat_gateway_type: {
                    provider: 'gcp',
                    static_ips_enabled: false,
                    static_ips_count: 2,
                  },
                },
              }),
            ]),
          }),
        })
      )
    })

    const createdClusterRequest = mockCreateCluster.mock.calls[0][0].clusterRequest
    expect(createdClusterRequest.features).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'STATIC_IP', value: true })])
    )
  })

  it('should not derive GCP STATIC_IP from NAT_GATEWAY', async () => {
    mockContextValue.generalData = {
      name: 'test-gcp-cluster',
      description: 'description',
      cloud_provider: CloudProviderEnum.GCP,
      region: 'europe-west1',
      installation_type: 'MANAGED',
      production: false,
      credentials: 'cred-id',
      credentials_name: 'cred-name',
    }
    mockContextValue.featuresData = {
      vpc_mode: 'DEFAULT',
      features: {
        STATIC_IP: {
          id: 'STATIC_IP',
          title: 'Static IP / Nat Gateways',
          value: false,
        },
        NAT_GATEWAY: {
          id: 'NAT_GATEWAY',
          title: 'NAT Gateway',
          value: true,
          extendedValue: {
            static_ips_enabled: false,
            static_ips_count: 2,
          },
        },
      },
    }

    mockCreateCluster.mockResolvedValue({ id: 'cluster-123' })
    mockEditCloudProviderInfo.mockResolvedValue({})

    const { userEvent } = renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })

    await userEvent.click(screen.getByTestId('button-create'))

    await waitFor(() => expect(mockCreateCluster).toHaveBeenCalled())

    const createdClusterRequest = mockCreateCluster.mock.calls[0][0].clusterRequest
    expect(createdClusterRequest.features).toEqual([
      {
        id: 'NAT_GATEWAY',
        value: {
          nat_gateway_type: {
            provider: 'gcp',
            static_ips_enabled: false,
            static_ips_count: 2,
          },
        },
      },
    ])
  })

  it('should send GCP private nodes in existing VPC payload on create', async () => {
    mockContextValue.generalData = {
      name: 'test-gcp-cluster',
      description: 'description',
      cloud_provider: CloudProviderEnum.GCP,
      region: 'europe-west1',
      installation_type: 'MANAGED',
      production: false,
      credentials: 'cred-id',
      credentials_name: 'cred-name',
    }
    mockContextValue.featuresData = {
      vpc_mode: 'EXISTING_VPC',
      gcp_existing_vpc: {
        vpc_name: 'test-vpc',
        private_nodes: true,
        vpc_project_id: 'test-project',
        ip_range_services_name: 'services-range',
        ip_range_pods_name: 'pods-range',
        additional_ip_range_pods_names: 'pods-range-2,pods-range-3',
        subnetwork_name: 'subnet-a',
      },
      features: {},
    }

    mockCreateCluster.mockResolvedValue({ id: 'cluster-123' })
    mockEditCloudProviderInfo.mockResolvedValue({})

    const { userEvent } = renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })

    await userEvent.click(screen.getByTestId('button-create'))

    await waitFor(() => {
      expect(mockCreateCluster).toHaveBeenCalledWith(
        expect.objectContaining({
          organizationId: 'org-123',
          clusterRequest: expect.objectContaining({
            cloud_provider: 'GCP',
            features: expect.arrayContaining([
              expect.objectContaining({
                id: 'EXISTING_VPC',
                value: expect.objectContaining({
                  vpc_name: 'test-vpc',
                  private_nodes: true,
                }),
              }),
            ]),
          }),
        })
      )
    })
  })

  it('should emit default NAT_GATEWAY for GCP when only STATIC_IP is in form data', async () => {
    mockContextValue.generalData = {
      name: 'test-gcp-cluster',
      description: '',
      cloud_provider: CloudProviderEnum.GCP,
      region: 'europe-west1',
      installation_type: 'MANAGED',
      production: false,
      credentials: 'cred-id',
      credentials_name: 'cred-name',
    }
    mockContextValue.featuresData = {
      vpc_mode: 'DEFAULT',
      features: {
        STATIC_IP: { id: 'STATIC_IP', title: 'Static IP / Nat Gateways', value: true },
        // NAT_GATEWAY intentionally absent (race / quick navigation scenario)
      },
    }

    mockCreateCluster.mockResolvedValue({ id: 'cluster-123' })
    mockEditCloudProviderInfo.mockResolvedValue({})

    const { userEvent } = renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })

    await userEvent.click(screen.getByTestId('button-create'))

    await waitFor(() => {
      expect(mockCreateCluster).toHaveBeenCalledWith(
        expect.objectContaining({
          clusterRequest: expect.objectContaining({
            features: expect.arrayContaining([
              expect.objectContaining({
                id: 'NAT_GATEWAY',
                value: expect.objectContaining({
                  nat_gateway_type: expect.objectContaining({ provider: 'gcp', static_ips_enabled: false }),
                }),
              }),
            ]),
          }),
        })
      )
    })
  })

  it('should send SCW NAT_GATEWAY using nat_gateway_type format when extendedValue is string', async () => {
    mockContextValue.generalData = {
      name: 'test-scw-cluster',
      description: '',
      cloud_provider: CloudProviderEnum.SCW,
      region: 'fr-par',
      installation_type: 'MANAGED',
      production: false,
      credentials: 'cred-id',
      credentials_name: 'cred-name',
    }
    mockContextValue.featuresData = {
      vpc_mode: 'DEFAULT',
      features: {
        NAT_GATEWAY: {
          id: 'NAT_GATEWAY',
          title: 'NAT Gateway',
          value: true,
          extendedValue: 'VPC-GW-S',
        },
        STATIC_IP: {
          id: 'STATIC_IP',
          title: 'Static IP',
          value: true,
        },
      },
    }

    mockCreateCluster.mockResolvedValue({ id: 'cluster-123' })
    mockEditCloudProviderInfo.mockResolvedValue({})

    const { userEvent } = renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })

    await userEvent.click(screen.getByTestId('button-create'))

    await waitFor(() => {
      expect(mockCreateCluster).toHaveBeenCalledWith(
        expect.objectContaining({
          clusterRequest: expect.objectContaining({
            features: expect.arrayContaining([
              expect.objectContaining({
                id: 'NAT_GATEWAY',
                value: expect.objectContaining({
                  nat_gateway_type: expect.objectContaining({ provider: 'scaleway', type: 'VPC-GW-S' }),
                }),
              }),
            ]),
          }),
        })
      )
    })
  })

  it('should map the spot button to explicit per-nodepool values when enabled on create', async () => {
    mockContextValue.generalData = {
      name: 'test-cluster',
      description: '',
      cloud_provider: CloudProviderEnum.AWS,
      region: 'us-east-1',
      installation_type: 'MANAGED',
      production: false,
      credentials: 'cred-id',
      credentials_name: 'cred-name',
    }
    mockContextValue.resourcesData = {
      ...defaultResourcesData,
      karpenter: {
        enabled: true,
        spot_enabled: true,
        disk_size_in_gib: 50,
        default_service_architecture: 'AMD64',
        qovery_node_pools: {
          requirements: [{ key: 'Arch', operator: 'In', values: ['AMD64'] }],
          cronjob_override: { consolidate_after: '1m' },
        },
      },
    }

    mockCreateCluster.mockResolvedValue({ id: 'cluster-123' })
    mockEditCloudProviderInfo.mockResolvedValue({})

    const { userEvent } = renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })

    await userEvent.click(screen.getByTestId('button-create'))

    await waitFor(() => {
      expect(mockCreateCluster).toHaveBeenCalled()
    })

    const karpenterFeature = mockCreateCluster.mock.calls[0][0].clusterRequest.features.find(
      (feature: { id: string }) => feature.id === 'KARPENTER'
    )
    expect(karpenterFeature.value.spot_enabled).toBe(true)
    expect(karpenterFeature.value.qovery_node_pools).toEqual({
      requirements: [{ key: 'Arch', operator: 'In', values: ['AMD64'] }],
      default_override: { spot_enabled: true },
      stable_override: { spot_enabled: false },
      cronjob_override: { consolidate_after: '1m', spot_enabled: true },
    })
  })

  it('should send spot disabled on every nodepool when the spot button is off on create', async () => {
    mockContextValue.generalData = {
      name: 'test-cluster',
      description: '',
      cloud_provider: CloudProviderEnum.AWS,
      region: 'us-east-1',
      installation_type: 'MANAGED',
      production: false,
      credentials: 'cred-id',
      credentials_name: 'cred-name',
    }
    mockContextValue.resourcesData = {
      ...defaultResourcesData,
      karpenter: {
        enabled: true,
        spot_enabled: false,
        disk_size_in_gib: 50,
        default_service_architecture: 'AMD64',
        qovery_node_pools: {
          requirements: [{ key: 'Arch', operator: 'In', values: ['AMD64'] }],
        },
      },
    }

    mockCreateCluster.mockResolvedValue({ id: 'cluster-123' })
    mockEditCloudProviderInfo.mockResolvedValue({})

    const { userEvent } = renderWithProviders(<StepSummary {...defaultProps} />, { wrapper: Wrapper })

    await userEvent.click(screen.getByTestId('button-create'))

    await waitFor(() => {
      expect(mockCreateCluster).toHaveBeenCalled()
    })

    const karpenterFeature = mockCreateCluster.mock.calls[0][0].clusterRequest.features.find(
      (feature: { id: string }) => feature.id === 'KARPENTER'
    )
    expect(karpenterFeature.value.spot_enabled).toBe(false)
    expect(karpenterFeature.value.qovery_node_pools).toEqual({
      requirements: [{ key: 'Arch', operator: 'In', values: ['AMD64'] }],
      default_override: { spot_enabled: false },
      stable_override: { spot_enabled: false },
    })
    expect(karpenterFeature.value.qovery_node_pools).not.toHaveProperty('cronjob_override')
  })
})
