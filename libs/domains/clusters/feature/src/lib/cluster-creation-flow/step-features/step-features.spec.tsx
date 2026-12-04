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
import StepFeatures, { type StepFeaturesProps } from './step-features'

const mockOnSubmit = jest.fn()
const mockSetCurrentStep = jest.fn()

const mockContextValue: ClusterContainerCreateContextInterface = {
  currentStep: 3,
  setCurrentStep: mockSetCurrentStep,
  generalData: {
    name: 'test-cluster',
    cloud_provider: CloudProviderEnum.AWS,
    region: 'us-east-1',
    installation_type: 'MANAGED',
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

function getWrapper(contextValue: ClusterContainerCreateContextInterface = mockContextValue) {
  return function Wrapper({ children }: PropsWithChildren) {
    return (
      <ClusterContainerCreateContext.Provider value={contextValue}>{children}</ClusterContainerCreateContext.Provider>
    )
  }
}

jest.mock('./aws-vpc-feature/aws-vpc-feature', () => ({
  AWSVpcFeature: () => <div data-testid="aws-vpc-feature">Mocked AWSVpcFeature</div>,
  __esModule: true,
  default: () => <div data-testid="aws-vpc-feature">Mocked AWSVpcFeature</div>,
}))

jest.mock('./gcp-vpc-feature/gcp-vpc-feature', () => ({
  GCPVpcFeature: () => <div data-testid="gcp-vpc-feature">Mocked GCPVpcFeature</div>,
  __esModule: true,
  default: () => <div data-testid="gcp-vpc-feature">Mocked GCPVpcFeature</div>,
}))

jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useDocumentTitle: jest.fn(),
}))

jest.mock('@tanstack/react-router', () => {
  const React = jest.requireActual('react')
  return {
    ...jest.requireActual('@tanstack/react-router'),
    useParams: () => ({ organizationId: 'org-123', slug: 'aws' }),
    useRouterState: () => ({ location: { pathname: '/' } }),
    useRouter: () => ({ buildLocation: jest.fn(() => ({ href: '/' })) }),
    Link: React.forwardRef(
      ({ children, ...props }: { children?: React.ReactNode }, ref: React.Ref<HTMLAnchorElement>) =>
        React.createElement('a', { ref, ...props }, children)
    ),
  }
})

jest.mock('posthog-js/react', () => ({
  useFeatureFlagEnabled: jest.fn(() => false),
}))

const useCloudProviderFeaturesMockSpy = jest.spyOn(cloudProvidersDomain, 'useCloudProviderFeatures') as jest.Mock

const defaultProps: StepFeaturesProps = {
  organizationId: 'org-123',
  onSubmit: mockOnSubmit,
}

describe('StepFeatures', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    useCloudProviderFeaturesMockSpy.mockReturnValue({
      data: [
        {
          id: 'STATIC_IP',
          title: 'Static IP',
          value_object: { value: false },
        },
      ],
    })
  })

  it('should render features form', async () => {
    renderWithProviders(<StepFeatures {...defaultProps} />, { wrapper: getWrapper() })

    await waitFor(() => {
      expect(screen.getByText('Network configuration')).toBeInTheDocument()
      expect(screen.getByTestId('button-submit')).toBeInTheDocument()
    })
  })

  it('should show how many egress IPs and NAT gateways static IPs give, with the zones count setting', async () => {
    ;(useFeatureFlagEnabled as jest.Mock).mockReturnValue(true)
    renderWithProviders(<StepFeatures {...defaultProps} />, {
      wrapper: getWrapper({
        ...mockContextValue,
        resourcesData: {
          ...defaultResourcesData,
          zones_count: '2',
          karpenter: {
            ...(defaultResourcesData.karpenter as NonNullable<typeof defaultResourcesData.karpenter>),
            enabled: true,
          },
        },
        featuresData: { vpc_mode: 'DEFAULT', features: {} },
      }),
    })

    expect(await screen.findByTestId('static-ip-zones-count')).toHaveTextContent(
      'This cluster will have 2 egress IPs, one per availability zone, through 2 NAT gateways.'
    )
    ;(useFeatureFlagEnabled as jest.Mock).mockReturnValue(false)
  })

  it('should not mention zones without the zones count setting', async () => {
    renderWithProviders(<StepFeatures {...defaultProps} />, {
      wrapper: getWrapper({ ...mockContextValue, featuresData: { vpc_mode: 'DEFAULT', features: {} } }),
    })

    await screen.findByText('Network configuration')
    expect(screen.queryByTestId('static-ip-zones-count')).not.toBeInTheDocument()
  })

  it('should set current step on mount', async () => {
    renderWithProviders(<StepFeatures {...defaultProps} />, { wrapper: getWrapper() })

    await waitFor(() => {
      expect(mockSetCurrentStep).toHaveBeenCalled()
    })
  })

  it('should merge STATIC_IP and NAT_GATEWAY in GCP network configuration', async () => {
    useCloudProviderFeaturesMockSpy.mockReturnValue({
      data: [
        {
          id: 'STATIC_IP',
          title: 'Static IP',
          value_object: { value: false },
        },
        {
          id: 'NAT_GATEWAY',
          title: 'NAT Gateway',
          value_object: {
            value: {
              static_ips_enabled: false,
              static_ips_count: 2,
            },
          },
        },
        {
          id: 'PRIVATE_CLUSTER',
          title: 'Private Cluster',
          value_object: { value: false },
        },
      ],
    })

    const gcpContextValue: ClusterContainerCreateContextInterface = {
      ...mockContextValue,
      generalData: {
        ...mockContextValue.generalData,
        cloud_provider: CloudProviderEnum.GCP,
      },
      featuresData: {
        vpc_mode: 'DEFAULT',
        features: {},
      },
      creationFlowUrl: '/organization/org-123/cluster/create/gcp',
    }

    const { userEvent } = renderWithProviders(<StepFeatures {...defaultProps} />, {
      wrapper: getWrapper(gcpContextValue),
    })

    await waitFor(() => {
      expect(screen.getAllByText('Static IP / Nat Gateways').length).toBeGreaterThan(0)
      expect(screen.getByText('Enable static egress IPs')).toBeInTheDocument()
      expect(screen.queryByText('Static IP count')).not.toBeInTheDocument()
      expect(screen.getByText('Private Cluster')).toBeInTheDocument()
      expect(screen.queryByText(/^NAT Gateway$/)).not.toBeInTheDocument()
    })

    await userEvent.click(screen.getByTestId('button-submit'))

    await waitFor(() => {
      expect(gcpContextValue.setFeaturesData).toHaveBeenCalledWith(
        expect.objectContaining({
          vpc_mode: 'DEFAULT',
          features: expect.objectContaining({
            STATIC_IP: expect.objectContaining({ value: true }),
            NAT_GATEWAY: expect.objectContaining({
              value: true,
              extendedValue: { static_ips_enabled: false, static_ips_count: 2 },
            }),
          }),
        })
      )
    })
  })
})
