import { renderWithProviders, screen, waitFor, waitForElementToBeRemoved } from '@qovery/shared/util-tests'
import { ClusterAdvancedSettingsFeature } from './cluster-advanced-settings-feature'

const mockUseClusterAdvancedSettings = jest.fn()
const mockUseDefaultAdvancedSettings = jest.fn()
const mockUseEditClusterAdvancedSettings = jest.fn()
const mockEditClusterAdvancedSettings = jest.fn()
const mockUseCluster = jest.fn()

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'organization-id', clusterId: 'cluster-id' }),
}))

jest.mock('../hooks/use-cluster-advanced-settings/use-cluster-advanced-settings', () => ({
  useClusterAdvancedSettings: () => mockUseClusterAdvancedSettings(),
}))

jest.mock('../hooks/use-cluster/use-cluster', () => ({
  useCluster: () => mockUseCluster(),
}))

jest.mock('../hooks/use-default-advanced-settings/use-default-advanced-settings', () => ({
  useDefaultAdvancedSettings: () => mockUseDefaultAdvancedSettings(),
}))

jest.mock('../hooks/use-edit-cluster-advanced-settings/use-edit-cluster-advanced-settings', () => ({
  useEditClusterAdvancedSettings: () => mockUseEditClusterAdvancedSettings(),
}))

describe('ClusterAdvancedSettingsFeature', () => {
  beforeEach(() => {
    mockEditClusterAdvancedSettings.mockReset()
    mockUseClusterAdvancedSettings.mockReturnValue({
      data: { 'cluster.setting': 1 },
      isLoading: false,
    })
    mockUseDefaultAdvancedSettings.mockReturnValue({
      data: { 'cluster.setting': 1 },
    })
    mockUseEditClusterAdvancedSettings.mockReturnValue({ mutateAsync: mockEditClusterAdvancedSettings })
    mockUseCluster.mockReturnValue({ data: undefined })
  })

  it('should keep the save banner hidden until the payload changes after the form reset', async () => {
    const { userEvent } = renderWithProviders(<ClusterAdvancedSettingsFeature />)

    const textarea = await screen.findByRole('textbox')
    await waitFor(() => expect(textarea).toHaveValue('1'))
    expect(screen.queryByTestId('sticky-action-form-toaster')).not.toBeInTheDocument()

    await userEvent.clear(textarea)
    await userEvent.type(textarea, '2')

    await waitFor(() => expect(screen.getByTestId('sticky-action-form-toaster')).toBeVisible())
  })

  it('should keep the save banner hidden for a payload-equivalent edit', async () => {
    const { userEvent } = renderWithProviders(<ClusterAdvancedSettingsFeature />)

    const textarea = await screen.findByRole('textbox')
    await waitFor(() => expect(textarea).toHaveValue('1'))

    await userEvent.clear(textarea)
    await userEvent.type(textarea, '1.')

    await waitFor(() => {
      expect(textarea).toHaveValue('1.')
      expect(screen.queryByTestId('sticky-action-form-toaster')).not.toBeInTheDocument()
    })

    await userEvent.type(textarea, '0')

    await waitFor(() => {
      expect(textarea).toHaveValue('1.0')
      expect(screen.queryByTestId('sticky-action-form-toaster')).not.toBeInTheDocument()
    })
  })

  it('should hide the save banner after the settings are saved', async () => {
    mockEditClusterAdvancedSettings.mockImplementation((_variables: unknown, options?: { onSuccess?: () => void }) =>
      options?.onSuccess?.()
    )
    const { userEvent } = renderWithProviders(<ClusterAdvancedSettingsFeature />)

    const textarea = await screen.findByRole('textbox')
    await waitFor(() => expect(textarea).toHaveValue('1'))
    await userEvent.clear(textarea)
    await userEvent.type(textarea, '2')
    await userEvent.click(await screen.findByTestId('submit-button'))

    await waitForElementToBeRemoved(() => screen.queryByTestId('sticky-action-form-toaster'))
  })

  describe('network isolation settings', () => {
    const isolationSettings = {
      'network.isolation.allowed_cidrs': ['10.0.0.0/8'],
      'network.isolation.allowed_namespaces': ['monitoring'],
      'network.isolation.disable_all_policies': false,
      'network.isolation.new_environments_isolated': true,
    }
    const isolationKeys = Object.keys(isolationSettings)

    beforeEach(() => {
      mockUseClusterAdvancedSettings.mockReturnValue({
        data: { 'cluster.setting': 1, ...isolationSettings },
        isLoading: false,
      })
      mockUseDefaultAdvancedSettings.mockReturnValue({
        data: {
          'cluster.setting': 1,
          'network.isolation.allowed_cidrs': [],
          'network.isolation.allowed_namespaces': [],
          'network.isolation.disable_all_policies': false,
          'network.isolation.new_environments_isolated': false,
        },
      })
    })

    const isolationRows = () => isolationKeys.map((key) => screen.getByRole('link', { name: key }).closest('tr'))

    it('should keep the hidden isolation values in the body when saving another setting', async () => {
      mockUseCluster.mockReturnValue({
        data: { id: 'cluster-id', cloud_provider: 'AWS', kubernetes: 'SELF_MANAGED', is_catalog_managed: false },
      })
      const { userEvent, container } = renderWithProviders(<ClusterAdvancedSettingsFeature />)

      const textarea = container.querySelector('textarea[name="cluster.setting"]') as HTMLTextAreaElement
      await waitFor(() => expect(textarea).toHaveValue('1'))
      for (const row of isolationRows()) {
        expect(row).toHaveClass('hidden')
      }

      await userEvent.clear(textarea)
      await userEvent.type(textarea, '2')
      await userEvent.click(await screen.findByTestId('submit-button'))

      await waitFor(() =>
        expect(mockEditClusterAdvancedSettings).toHaveBeenCalledWith(
          {
            organizationId: 'organization-id',
            clusterId: 'cluster-id',
            clusterAdvancedSettings: { 'cluster.setting': 2, ...isolationSettings },
          },
          expect.anything()
        )
      )
    })

    it.each([
      ['AWS', 'MANAGED'],
      ['AZURE', 'MANAGED'],
      ['GCP', 'MANAGED'],
      ['SCW', 'MANAGED'],
    ])('should show the isolation rows on a %s %s cluster', async (cloud_provider, kubernetes) => {
      mockUseCluster.mockReturnValue({ data: { id: 'cluster-id', cloud_provider, kubernetes } })
      renderWithProviders(<ClusterAdvancedSettingsFeature />)

      await screen.findByRole('link', { name: 'cluster.setting' })
      for (const row of isolationRows()) {
        expect(row).not.toHaveClass('hidden')
      }
    })

    it.each([
      ['AWS', 'SELF_MANAGED'],
      ['AWS', 'PARTIALLY_MANAGED'],
      ['ON_PREMISE', 'MANAGED'],
      ['AWS', undefined],
    ])('should hide the isolation rows on a %s %s cluster', async (cloud_provider, kubernetes) => {
      mockUseCluster.mockReturnValue({ data: { id: 'cluster-id', cloud_provider, kubernetes } })
      renderWithProviders(<ClusterAdvancedSettingsFeature />)

      await screen.findByRole('link', { name: 'cluster.setting' })
      for (const row of isolationRows()) {
        expect(row).toHaveClass('hidden')
      }
    })

    it('should hide the isolation rows while the cluster is not loaded', async () => {
      renderWithProviders(<ClusterAdvancedSettingsFeature />)

      await screen.findByRole('link', { name: 'cluster.setting' })
      for (const row of isolationRows()) {
        expect(row).toHaveClass('hidden')
      }
    })

    it('should hide the kill switch on a catalog-managed cluster and keep its value when saving', async () => {
      mockUseClusterAdvancedSettings.mockReturnValue({
        data: { 'cluster.setting': 1, 'network.isolation.disable_all_policies': false },
        isLoading: false,
      })
      mockUseCluster.mockReturnValue({
        data: { id: 'cluster-id', cloud_provider: 'AWS', kubernetes: 'SELF_MANAGED', is_catalog_managed: true },
      })
      const { userEvent, container } = renderWithProviders(<ClusterAdvancedSettingsFeature />)

      const textarea = container.querySelector('textarea[name="cluster.setting"]') as HTMLTextAreaElement
      await waitFor(() => expect(textarea).toHaveValue('1'))
      expect(screen.getByRole('link', { name: 'network.isolation.disable_all_policies' }).closest('tr')).toHaveClass(
        'hidden'
      )

      await userEvent.clear(textarea)
      await userEvent.type(textarea, '2')
      await userEvent.click(await screen.findByTestId('submit-button'))

      await waitFor(() =>
        expect(mockEditClusterAdvancedSettings).toHaveBeenCalledWith(
          {
            organizationId: 'organization-id',
            clusterId: 'cluster-id',
            clusterAdvancedSettings: { 'cluster.setting': 2, 'network.isolation.disable_all_policies': false },
          },
          expect.anything()
        )
      )
    })
  })
})
