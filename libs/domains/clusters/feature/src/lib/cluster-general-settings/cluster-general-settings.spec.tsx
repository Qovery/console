import { wrapWithReactHookForm } from '__tests__/utils/wrap-with-react-hook-form'
import { type ClusterGeneralData } from '@qovery/shared/interfaces'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import ClusterGeneralSettings, { type ClusterGeneralSettingsProps } from './cluster-general-settings'

jest.mock('@qovery/shared/iam/feature', () => ({
  ...jest.requireActual('@qovery/shared/iam/feature'),
  useUserRole: () => ({
    isQoveryAdminUser: false,
    isQoveryUser: false,
    loading: false,
    roles: [],
  }),
}))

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
