import { wrapWithReactHookForm } from '__tests__/utils/wrap-with-react-hook-form'
import { type ClusterGeneralData } from '@qovery/shared/interfaces'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import ClusterGeneralSettings, { type ClusterGeneralSettingsProps } from './cluster-general-settings'

const mockUserRole = { isQoveryAdminUser: false }
jest.mock('@qovery/shared/iam/feature', () => ({
  ...jest.requireActual('@qovery/shared/iam/feature'),
  useUserRole: () => ({
    isQoveryAdminUser: mockUserRole.isQoveryAdminUser,
    isQoveryUser: false,
    loading: false,
    roles: [],
  }),
}))

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-1' }),
}))

jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useSupportChat: () => ({ showChat: jest.fn() }),
}))

const mockOpen = jest.fn()
const mockProceed = jest.fn()
const mockUseBillingPaywall = jest.fn()
const paywallState = { locked: false, pending: false }
jest.mock('@qovery/shared/billing/feature', () => ({
  useBillingPaywall: (...args: unknown[]) => mockUseBillingPaywall(...args),
}))

beforeEach(() => {
  jest.clearAllMocks()
  mockUserRole.isQoveryAdminUser = false
  paywallState.locked = false
  paywallState.pending = false
  mockProceed.mockImplementation((action: string, run: () => void) => (paywallState.locked ? mockOpen(action) : run()))
  mockUseBillingPaywall.mockImplementation(() => ({
    locked: () => paywallState.locked,
    open: mockOpen,
    proceed: mockProceed,
    pending: paywallState.pending,
    element: <div data-testid="paywall-element" />,
  }))
})

describe('ClusterGeneralSettings', () => {
  const props: ClusterGeneralSettingsProps = {
    fromDetail: false,
  }
  it('should render successfully', () => {
    const { baseElement } = renderWithProviders(wrapWithReactHookForm(<ClusterGeneralSettings {...props} />))
    expect(baseElement).toBeTruthy()
  })

  it('should init well the inputs with the form default values', async () => {
    renderWithProviders(
      wrapWithReactHookForm<ClusterGeneralData>(<ClusterGeneralSettings {...props} />, {
        defaultValues: {
          name: 'test',
          description: 'test',
          production: false,
        },
      })
    )

    const name = screen.getByTestId('input-name')
    const description = screen.getByTestId('input-description')
    const toggle = screen.getByTestId('input-production-toggle')

    expect((name as HTMLInputElement).value).toBe('test')
    expect((description.querySelector('textarea') as HTMLTextAreaElement).value).toBe('test')
    expect(toggle).not.toBeChecked()
  })

  describe('GKE KMS key component', () => {
    it('should display for GCP clusters', () => {
      renderWithProviders(
        wrapWithReactHookForm<ClusterGeneralData>(<ClusterGeneralSettings {...props} />, {
          defaultValues: { cloud_provider: 'GCP' },
        })
      )
      expect(screen.getByText('GKE KMS key')).toBeInTheDocument()
    })

    it('should not display for non-GCP clusters', () => {
      renderWithProviders(
        wrapWithReactHookForm<ClusterGeneralData>(<ClusterGeneralSettings {...props} />, {
          defaultValues: { cloud_provider: 'AWS' },
        })
      )
      expect(screen.queryByText('GKE KMS key')).not.toBeInTheDocument()
    })
  })

  it.each(['AWS', 'AZURE', 'SCW'] as const)(
    'should say production clusters need at least 2 zones on %s',
    (cloudProvider) => {
      renderWithProviders(
        wrapWithReactHookForm<ClusterGeneralData>(<ClusterGeneralSettings {...props} />, {
          defaultValues: {
            name: 'test',
            production: false,
            cloud_provider: cloudProvider,
            installation_type: 'MANAGED',
          } as ClusterGeneralData,
        })
      )
      expect(screen.getByText(/Production clusters run in at least 2 availability zones/)).toBeInTheDocument()
    }
  )

  it('should keep the original production description on GCP', () => {
    renderWithProviders(
      wrapWithReactHookForm<ClusterGeneralData>(<ClusterGeneralSettings {...props} />, {
        defaultValues: {
          name: 'test',
          production: false,
          cloud_provider: 'GCP',
          installation_type: 'MANAGED',
        } as ClusterGeneralData,
      })
    )
    expect(screen.getByText('Actions on productions clusters will be more restricted')).toBeInTheDocument()
    expect(screen.queryByText(/availability zones/)).not.toBeInTheDocument()
  })

  describe('Metrics enabled (cluster settings)', () => {
    const detailProps: ClusterGeneralSettingsProps = { fromDetail: true }
    const renderDetail = (metricsEnabled: boolean) =>
      renderWithProviders(
        wrapWithReactHookForm<ClusterGeneralData>(<ClusterGeneralSettings {...detailProps} />, {
          defaultValues: {
            name: 'test',
            production: false,
            cloud_provider: 'AWS',
            metrics_parameters: { enabled: metricsEnabled },
          } as ClusterGeneralData,
        })
      )

    it('should show Metrics enabled to customers, without the alerting and CloudWatch toggles', () => {
      renderDetail(false)

      expect(screen.getByText('Metrics enabled')).toBeInTheDocument()
      expect(screen.queryByText('Alert enabled')).not.toBeInTheDocument()
      expect(screen.queryByText('CloudWatch exporter enabled')).not.toBeInTheDocument()
    })

    it('should keep the alerting and CloudWatch toggles for staff', () => {
      mockUserRole.isQoveryAdminUser = true
      renderDetail(false)

      expect(screen.getByText('Metrics enabled')).toBeInTheDocument()
      expect(screen.getByText('Alert enabled')).toBeInTheDocument()
      expect(screen.getByText('CloudWatch exporter enabled')).toBeInTheDocument()
    })

    it('should open the paywall and leave it off when turned on with a locked gate', async () => {
      paywallState.locked = true
      const { userEvent } = renderDetail(false)

      await userEvent.click(screen.getAllByRole('switch')[1])

      expect(mockProceed).toHaveBeenCalledWith('observe.enable', expect.any(Function))
      expect(mockOpen).toHaveBeenCalledWith('observe.enable')
      expect(screen.getAllByRole('switch')[1]).not.toBeChecked()
      expect(mockUseBillingPaywall).toHaveBeenCalledWith(
        'org-1',
        { actions: ['observe.enable'] },
        expect.objectContaining({ variant: 'page' })
      )
      expect(screen.getByTestId('paywall-element')).toBeInTheDocument()
    })

    it('should turn on when the gate is open', async () => {
      const { userEvent } = renderDetail(false)

      await userEvent.click(screen.getAllByRole('switch')[1])

      expect(mockOpen).not.toHaveBeenCalled()
      expect(screen.getAllByRole('switch')[1]).toBeChecked()
    })

    it('should ignore the click while the gate is being read', async () => {
      paywallState.pending = true
      const { userEvent } = renderDetail(false)

      await userEvent.click(screen.getAllByRole('switch')[1])

      expect(mockProceed).not.toHaveBeenCalled()
      expect(mockOpen).not.toHaveBeenCalled()
      expect(screen.getAllByRole('switch')[1]).not.toBeChecked()
    })

    it('should turn off without reading the gate', async () => {
      paywallState.locked = true
      const { userEvent } = renderDetail(true)

      await userEvent.click(screen.getAllByRole('switch')[1])

      expect(mockProceed).not.toHaveBeenCalled()
      expect(mockOpen).not.toHaveBeenCalled()
      expect(screen.getAllByRole('switch')[1]).not.toBeChecked()
    })
  })

  it.each(['PARTIALLY_MANAGED', 'SELF_MANAGED'] as const)(
    'should keep the original production description on an AWS %s cluster',
    (installationType) => {
      renderWithProviders(
        wrapWithReactHookForm<ClusterGeneralData>(<ClusterGeneralSettings {...props} />, {
          defaultValues: {
            name: 'test',
            production: false,
            cloud_provider: 'AWS',
            installation_type: installationType,
          } as ClusterGeneralData,
        })
      )
      expect(screen.getByText('Actions on productions clusters will be more restricted')).toBeInTheDocument()
      expect(screen.queryByText(/availability zones/)).not.toBeInTheDocument()
    }
  )
})
