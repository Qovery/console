import { CloudProviderEnum } from 'qovery-typescript-axios'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { defaultResourcesData } from '../cluster-creation-flow'
import { StepSummaryPresentation, type StepSummaryPresentationProps } from './step-summary-presentation'

const mockOnSubmit = jest.fn()
const mockOnPrevious = jest.fn()
const mockGoToFeatures = jest.fn()
const mockGoToResources = jest.fn()
const mockGoToKubeconfig = jest.fn()
const mockGoToEksConfig = jest.fn()
const mockGoToGeneral = jest.fn()
const mockGoToAddons = jest.fn()

const defaultProps: StepSummaryPresentationProps = {
  onSubmit: mockOnSubmit,
  onPrevious: mockOnPrevious,
  goToFeatures: mockGoToFeatures,
  goToResources: mockGoToResources,
  goToKubeconfig: mockGoToKubeconfig,
  goToEksConfig: mockGoToEksConfig,
  goToGeneral: mockGoToGeneral,
  goToAddons: mockGoToAddons,
  isLoadingCreate: false,
  isLoadingCreateAndDeploy: false,
  generalData: {
    name: 'test-cluster',
    cloud_provider: CloudProviderEnum.AWS,
    region: 'us-east-1',
    installation_type: 'MANAGED',
    production: false,
    credentials: '',
    credentials_name: '',
  },
  resourcesData: {
    ...defaultResourcesData,
    instance_type: 't3.medium',
  },
  featuresData: { vpc_mode: 'DEFAULT', features: {} },
  addonsData: { kedaActivated: false, secretManagers: [] },
  kubeconfigData: undefined,
  detailInstanceType: {
    type: 't3.medium',
    name: 't3.medium',
    cpu: 2,
    ram_in_gb: 4,
    architecture: 'x86_64',
    bandwidth_in_gbps: '',
    bandwidth_guarantee: '',
  },
}

describe('StepSummaryPresentation', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('should render summary blocks and action buttons', () => {
    renderWithProviders(<StepSummaryPresentation {...defaultProps} />)

    expect(screen.getByText('Ready to install your cluster')).toBeInTheDocument()
    expect(screen.getByTestId('summary-general')).toBeInTheDocument()
    expect(screen.getByTestId('summary-resources')).toBeInTheDocument()
    expect(screen.getByTestId('button-create')).toBeInTheDocument()
    expect(screen.getByTestId('button-create-deploy')).toBeInTheDocument()
  })

  it('should trigger callbacks for Back/Create/Create and install', async () => {
    const { userEvent } = renderWithProviders(<StepSummaryPresentation {...defaultProps} />)

    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    await userEvent.click(screen.getByTestId('button-create'))
    await userEvent.click(screen.getByTestId('button-create-deploy'))

    expect(mockOnPrevious).toHaveBeenCalledTimes(1)
    expect(mockOnSubmit).toHaveBeenNthCalledWith(1, false)
    expect(mockOnSubmit).toHaveBeenNthCalledWith(2, true)
  })

  it('should render infrastructure charts source for EKS Anywhere summary', () => {
    renderWithProviders(
      <StepSummaryPresentation
        {...defaultProps}
        generalData={{
          ...defaultProps.generalData,
          installation_type: 'PARTIALLY_MANAGED',
          production: true,
        }}
        resourcesData={{
          ...defaultResourcesData,
          infrastructure_charts_parameters: {
            cert_manager_parameters: {
              kubernetes_namespace: 'cert-manager',
            },
            metal_lb_parameters: {
              ip_address_pools: ['172.19.12.201-172.19.12.250'],
            },
            nginx_parameters: {
              replica_count: 2,
              default_ssl_certificate: 'cert-manager/default',
              publish_status_address: '164.132.182.187',
              annotation_metal_lb_load_balancer_ips: '172.19.12.250',
              annotation_external_dns_kubernetes_target: '164.132.182.187',
            },
            eks_anywhere_parameters: {
              git_repository: {
                url: 'https://github.com/qovery/eks-anywhere.git',
                branch: 'main',
                git_token_id: 'token-id',
                provider: 'GITHUB',
              },
              yaml_file_path: 'clusters/prod/cluster.yaml',
            },
          },
        }}
        kubeconfigData={{
          file_name: 'cluster.yaml',
          file_content: 'apiVersion: v1',
          file_size: 1,
        }}
      />
    )

    const eksAnywhereSection = screen.getByTestId('summary-eks-anywhere')

    expect(eksAnywhereSection).toHaveTextContent('Infrastructure charts source')
    expect(eksAnywhereSection).toHaveTextContent('Repository URL: https://github.com/qovery/eks-anywhere.git')
    expect(eksAnywhereSection).toHaveTextContent('Branch: main')
    expect(eksAnywhereSection).toHaveTextContent('YAML file path: clusters/prod/cluster.yaml')
  })

  it('should hide static IP count when GCP static egress IPs are disabled', () => {
    renderWithProviders(
      <StepSummaryPresentation
        {...defaultProps}
        featuresData={{
          vpc_mode: 'DEFAULT',
          features: {
            NAT_GATEWAY: {
              id: 'NAT_GATEWAY',
              title: 'Nat Gateways',
              value: true,
              extendedValue: {
                static_ips_enabled: false,
                static_ips_count: 2,
              },
            },
          },
        }}
      />
    )

    expect(screen.getByText('Nat Gateways:')).toBeInTheDocument()
    expect(screen.getByText('static_ips_enabled=false')).toBeInTheDocument()
    expect(screen.queryByText(/static_ips_count/)).not.toBeInTheDocument()
  })

  it('should show static IP count when GCP static egress IPs are enabled', () => {
    renderWithProviders(
      <StepSummaryPresentation
        {...defaultProps}
        featuresData={{
          vpc_mode: 'DEFAULT',
          features: {
            NAT_GATEWAY: {
              id: 'NAT_GATEWAY',
              title: 'Nat Gateways',
              value: true,
              extendedValue: {
                static_ips_enabled: true,
                static_ips_count: 2,
              },
            },
          },
        }}
      />
    )

    expect(screen.getByText('static_ips_enabled=true, static_ips_count=2')).toBeInTheDocument()
  })

  it('should display GKE KMS Key when cloud provider is GCP and a key is provided', () => {
    renderWithProviders(
      <StepSummaryPresentation
        {...defaultProps}
        generalData={{
          ...defaultProps.generalData,
          cloud_provider: CloudProviderEnum.GCP,
          gke_kms_key: {
            value: 'projects/my-project/locations/us-east1/keyRings/my-ring/cryptoKeys/my-key',
            enabled: false,
          },
        }}
      />
    )

    expect(screen.getByText('GKE KMS Key:')).toBeInTheDocument()
    expect(
      screen.getByText('projects/my-project/locations/us-east1/keyRings/my-ring/cryptoKeys/my-key')
    ).toBeInTheDocument()
  })

  it('should not display GKE KMS Key when cloud provider is GCP but no key is provided', () => {
    renderWithProviders(
      <StepSummaryPresentation
        {...defaultProps}
        generalData={{
          ...defaultProps.generalData,
          cloud_provider: CloudProviderEnum.GCP,
        }}
      />
    )

    expect(screen.queryByText('GKE KMS Key:')).not.toBeInTheDocument()
  })

  it('should render GCP existing VPC private nodes in summary', () => {
    renderWithProviders(
      <StepSummaryPresentation
        {...defaultProps}
        generalData={{
          ...defaultProps.generalData,
          cloud_provider: CloudProviderEnum.GCP,
        }}
        featuresData={{
          vpc_mode: 'EXISTING_VPC',
          gcp_existing_vpc: {
            vpc_name: 'test-vpc',
            private_nodes: true,
          },
          features: {},
        }}
      />
    )

    expect(screen.getByText('Private nodes:')).toBeInTheDocument()
    expect(screen.getByText('true')).toBeInTheDocument()
  })

  it('should show the availability zones, NAT gateways and egress IPs on AWS with static IPs', () => {
    renderWithProviders(
      <StepSummaryPresentation
        {...defaultProps}
        showZonesCount
        resourcesData={{
          ...defaultProps.resourcesData,
          zones_count: '2',
          karpenter: {
            ...(defaultResourcesData.karpenter as NonNullable<typeof defaultResourcesData.karpenter>),
            enabled: true,
          },
        }}
        featuresData={{
          vpc_mode: 'DEFAULT',
          features: { STATIC_IP: { id: 'STATIC_IP', title: 'Static IP', value: true } },
        }}
      />
    )

    const row = screen.getByTestId('summary-zones-count')
    expect(row).toHaveTextContent('Availability zones: 2 (2 NAT gateways, 2 egress IPs)')
    expect(row).not.toHaveTextContent('production cluster')
  })

  it('should say a single zone cluster can not become a production cluster', () => {
    renderWithProviders(
      <StepSummaryPresentation
        {...defaultProps}
        showZonesCount
        resourcesData={{ ...defaultProps.resourcesData, zones_count: '1' }}
        generalData={{ ...defaultProps.generalData, cloud_provider: CloudProviderEnum.SCW }}
      />
    )

    const row = screen.getByTestId('summary-zones-count')
    expect(row).toHaveTextContent('Availability zones: 1')
    expect(row).toHaveTextContent("the cluster can't become a production cluster")
  })

  it('should keep 2 availability zones on a production cluster', () => {
    renderWithProviders(
      <StepSummaryPresentation
        {...defaultProps}
        showZonesCount
        generalData={{ ...defaultProps.generalData, production: true }}
        resourcesData={{
          ...defaultProps.resourcesData,
          zones_count: '2',
          karpenter: {
            ...(defaultResourcesData.karpenter as NonNullable<typeof defaultResourcesData.karpenter>),
            enabled: true,
          },
        }}
      />
    )

    const row = screen.getByTestId('summary-zones-count')
    expect(row).toHaveTextContent('Availability zones: 2')
    expect(row).not.toHaveTextContent('NAT gateway')
    expect(row).not.toHaveTextContent('production cluster')
  })

  it('should hide the availability zones without the zones count setting', () => {
    renderWithProviders(<StepSummaryPresentation {...defaultProps} />)
    expect(screen.queryByTestId('summary-zones-count')).not.toBeInTheDocument()
  })
})
