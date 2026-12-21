import { wrapWithReactHookForm } from '__tests__/utils/wrap-with-react-hook-form'
import { type ClusterAdvancedSettings } from 'qovery-typescript-axios'
import { renderWithProviders, screen, waitFor, waitForElementToBeRemoved } from '@qovery/shared/util-tests'
import { buildClusterAdvancedSettingsPayload } from './build-cluster-advanced-settings-payload'
import { ClusterAdvancedSettings as ClusterAdvancedSettingsComponent } from './cluster-advanced-settings'

jest.mock('./build-cluster-advanced-settings-payload', () => {
  const actualModule = jest.requireActual('./build-cluster-advanced-settings-payload')

  return {
    ...actualModule,
    buildClusterAdvancedSettingsPayload: jest.fn(actualModule.buildClusterAdvancedSettingsPayload),
  }
})

const mockedBuildClusterAdvancedSettingsPayload = jest.mocked(buildClusterAdvancedSettingsPayload)
const actualBuildClusterAdvancedSettingsPayload = jest.requireActual(
  './build-cluster-advanced-settings-payload'
).buildClusterAdvancedSettingsPayload

const mockClusterAdvancedSettings = {
  key1: 'value1',
  key2: 'value2',
} as ClusterAdvancedSettings

const mockDefaultAdvancedSettings = {
  key1: 'default1',
  key2: 'default2',
} as ClusterAdvancedSettings

describe('ClusterAdvancedSettings', () => {
  const mockOnSubmit = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    mockedBuildClusterAdvancedSettingsPayload.mockImplementation(actualBuildClusterAdvancedSettingsPayload)
  })

  it('should render correctly', async () => {
    const { container } = renderWithProviders(
      wrapWithReactHookForm(
        <ClusterAdvancedSettingsComponent
          onSubmit={mockOnSubmit}
          loading={false}
          clusterAdvancedSettings={mockClusterAdvancedSettings}
          defaultAdvancedSettings={mockDefaultAdvancedSettings}
          formBaseline={mockClusterAdvancedSettings}
        />,
        {
          defaultValues: {
            key1: 'value1',
            key2: 'value2',
          },
        }
      )
    )
    expect(container).toBeInTheDocument()
    // The form validity is computed asynchronously on mount
    await waitFor(() => expect(screen.getByRole('columnheader', { name: 'Settings' })).toBeInTheDocument())
  })

  it('should display loader when loading and settings are empty', async () => {
    renderWithProviders(
      wrapWithReactHookForm(<ClusterAdvancedSettingsComponent onSubmit={mockOnSubmit} loading={true} />, {
        defaultValues: {},
      })
    )

    // The form validity is computed asynchronously on mount
    await waitFor(() => expect(screen.getAllByTestId('spinner')[0]).toBeInTheDocument())
    const spinners = screen.getAllByTestId('spinner')
    expect(spinners.length).toBeGreaterThan(0)
  })

  it('should display table even when loading if settings are provided', async () => {
    renderWithProviders(
      wrapWithReactHookForm(
        <ClusterAdvancedSettingsComponent
          onSubmit={mockOnSubmit}
          loading={true}
          clusterAdvancedSettings={mockClusterAdvancedSettings}
          defaultAdvancedSettings={mockDefaultAdvancedSettings}
        />,
        {
          defaultValues: {
            key1: 'value1',
            key2: 'value2',
          },
        }
      )
    )

    // The form validity is computed asynchronously on mount
    await waitFor(() => expect(screen.getByRole('columnheader', { name: 'Settings' })).toBeInTheDocument())
    expect(screen.getByRole('columnheader', { name: 'Default Value' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Value' })).toBeInTheDocument()
    const spinners = screen.queryAllByTestId('spinner')
    expect(spinners.length).toBeLessThanOrEqual(1)
  })

  it('should show StickyActionFormToaster when the form payload changes quickly', async () => {
    const { userEvent, container } = renderWithProviders(
      wrapWithReactHookForm(
        <ClusterAdvancedSettingsComponent
          onSubmit={mockOnSubmit}
          loading={false}
          clusterAdvancedSettings={mockClusterAdvancedSettings}
          defaultAdvancedSettings={mockDefaultAdvancedSettings}
          formBaseline={mockClusterAdvancedSettings}
        />,
        {
          defaultValues: {
            key1: 'value1',
            key2: 'value2',
          },
        }
      )
    )

    const textarea = container.querySelector('textarea[name="key1"]') as HTMLTextAreaElement
    await userEvent.clear(textarea)
    await userEvent.type(textarea, 'modified quickly')

    await waitFor(() => expect(screen.getByTestId('sticky-action-form-toaster')).toBeVisible())
  })

  it('should not show StickyActionFormToaster when the form payload is unchanged', async () => {
    renderWithProviders(
      wrapWithReactHookForm(
        <ClusterAdvancedSettingsComponent
          onSubmit={mockOnSubmit}
          loading={false}
          clusterAdvancedSettings={mockClusterAdvancedSettings}
          defaultAdvancedSettings={mockDefaultAdvancedSettings}
          formBaseline={mockClusterAdvancedSettings}
        />,
        {
          defaultValues: {
            key1: 'value1',
            key2: 'value2',
          },
        }
      )
    )

    // The form validity is computed asynchronously on mount
    await waitFor(() => expect(screen.queryByTestId('sticky-action-form-toaster')).not.toBeInTheDocument())
  })

  it('should not show StickyActionFormToaster when dirty form values produce the current payload', async () => {
    const clusterAdvancedSettings = {
      'cluster.setting': 1,
      key2: 'value2',
    } as ClusterAdvancedSettings

    const { userEvent, container } = renderWithProviders(
      wrapWithReactHookForm(
        <ClusterAdvancedSettingsComponent
          onSubmit={mockOnSubmit}
          loading={false}
          clusterAdvancedSettings={clusterAdvancedSettings}
          defaultAdvancedSettings={clusterAdvancedSettings}
          formBaseline={clusterAdvancedSettings}
        />,
        {
          defaultValues: {
            'cluster.setting': '1',
            key2: 'value2',
          },
        }
      )
    )

    const textarea = container.querySelector('textarea[name="cluster.setting"]') as HTMLTextAreaElement
    await userEvent.clear(textarea)
    await userEvent.type(textarea, '1.0')

    await waitFor(() => expect(screen.queryByTestId('sticky-action-form-toaster')).not.toBeInTheDocument())
  })

  it('should hide StickyActionFormToaster when all values are reverted', async () => {
    const { userEvent, container } = renderWithProviders(
      wrapWithReactHookForm(
        <ClusterAdvancedSettingsComponent
          onSubmit={mockOnSubmit}
          loading={false}
          clusterAdvancedSettings={mockClusterAdvancedSettings}
          defaultAdvancedSettings={mockDefaultAdvancedSettings}
          formBaseline={mockClusterAdvancedSettings}
        />,
        {
          defaultValues: {
            key1: 'value1',
            key2: 'value2',
          },
        }
      )
    )

    const textarea = container.querySelector('textarea[name="key1"]') as HTMLTextAreaElement
    await userEvent.clear(textarea)
    await userEvent.type(textarea, 'modified')
    expect(await screen.findByTestId('sticky-action-form-toaster')).toBeVisible()

    await userEvent.clear(textarea)
    await userEvent.type(textarea, 'value1')

    await waitForElementToBeRemoved(() => screen.queryByTestId('sticky-action-form-toaster'))
  })

  it('should compare current and saved values using the same normalization', async () => {
    const clusterAdvancedSettings = {
      'cluster.setting': 1,
      'empty.setting': '',
    } as ClusterAdvancedSettings
    const defaultAdvancedSettings = {
      'cluster.setting': 1,
      'empty.setting': 'default',
    } as ClusterAdvancedSettings

    const { userEvent, container } = renderWithProviders(
      wrapWithReactHookForm(
        <ClusterAdvancedSettingsComponent
          onSubmit={mockOnSubmit}
          loading={false}
          clusterAdvancedSettings={clusterAdvancedSettings}
          defaultAdvancedSettings={defaultAdvancedSettings}
          formBaseline={clusterAdvancedSettings}
        />,
        {
          defaultValues: {
            'cluster.setting': '1',
            'empty.setting': '',
          },
        }
      )
    )

    const textarea = container.querySelector('textarea[name="cluster.setting"]') as HTMLTextAreaElement
    await userEvent.clear(textarea)
    await userEvent.type(textarea, '1.0')

    await waitFor(() => expect(screen.queryByTestId('sticky-action-form-toaster')).not.toBeInTheDocument())
  })

  it('should call onSubmit when form is submitted', async () => {
    const { container } = renderWithProviders(
      wrapWithReactHookForm(
        <ClusterAdvancedSettingsComponent
          onSubmit={mockOnSubmit}
          loading={false}
          clusterAdvancedSettings={mockClusterAdvancedSettings}
          defaultAdvancedSettings={mockDefaultAdvancedSettings}
        />,
        {
          defaultValues: {
            key1: 'value1',
            key2: 'value2',
          },
        }
      )
    )

    const form = container.querySelector('form')
    if (form) {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    }

    await waitFor(() => expect(mockOnSubmit).toHaveBeenCalled())
  })

  it('should display toggle for show overridden only', async () => {
    renderWithProviders(
      wrapWithReactHookForm(
        <ClusterAdvancedSettingsComponent
          onSubmit={mockOnSubmit}
          loading={false}
          clusterAdvancedSettings={mockClusterAdvancedSettings}
          defaultAdvancedSettings={mockDefaultAdvancedSettings}
        />,
        {
          defaultValues: {
            key1: 'value1',
            key2: 'value2',
          },
        }
      )
    )

    // The form validity is computed asynchronously on mount
    expect(await screen.findByText('Show only overridden settings')).toBeInTheDocument()
  })

  it('should not rebuild the form payload when filtering overridden settings', async () => {
    const { userEvent } = renderWithProviders(
      wrapWithReactHookForm(
        <ClusterAdvancedSettingsComponent
          onSubmit={mockOnSubmit}
          loading={false}
          clusterAdvancedSettings={mockClusterAdvancedSettings}
          defaultAdvancedSettings={mockDefaultAdvancedSettings}
          formBaseline={mockClusterAdvancedSettings}
        />,
        {
          defaultValues: {
            key1: 'value1',
            key2: 'value2',
          },
        }
      )
    )

    await waitFor(() => expect(mockedBuildClusterAdvancedSettingsPayload).toHaveBeenCalled())
    const callCount = mockedBuildClusterAdvancedSettingsPayload.mock.calls.length

    await userEvent.click(screen.getByTestId('show-overriden-only-toggle'))

    expect(mockedBuildClusterAdvancedSettingsPayload).toHaveBeenCalledTimes(callCount)
  })

  describe('network isolation settings', () => {
    const isolationSettings = {
      'cluster.setting': 1,
      'network.isolation.allowed_cidrs': ['10.0.0.0/8'],
      'network.isolation.allowed_namespaces': ['monitoring'],
      'network.isolation.disable_all_policies': false,
      'network.isolation.new_environments_isolated': true,
    } as ClusterAdvancedSettings
    const isolationKeys = Object.keys(isolationSettings).filter((key) => key.startsWith('network.isolation.'))

    const renderIsolationSettings = (showNetworkIsolationSettings?: boolean) =>
      renderWithProviders(
        wrapWithReactHookForm(
          <ClusterAdvancedSettingsComponent
            onSubmit={mockOnSubmit}
            loading={false}
            clusterAdvancedSettings={isolationSettings}
            defaultAdvancedSettings={isolationSettings}
            formBaseline={isolationSettings}
            showNetworkIsolationSettings={showNetworkIsolationSettings}
          />,
          {
            defaultValues: {
              'cluster.setting': '1',
              'network.isolation.allowed_cidrs': '["10.0.0.0/8"]',
              'network.isolation.allowed_namespaces': '["monitoring"]',
              'network.isolation.disable_all_policies': 'false',
              'network.isolation.new_environments_isolated': 'true',
            },
          }
        )
      )

    it('should hide the isolation rows when the cluster kind does not support them', async () => {
      renderIsolationSettings(false)

      const rows = await screen.findAllByRole('row')
      for (const key of isolationKeys) {
        expect(screen.getByRole('link', { name: key }).closest('tr')).toHaveClass('hidden')
      }
      expect(screen.getByRole('link', { name: 'cluster.setting' }).closest('tr')).not.toHaveClass('hidden')
      expect(rows).toHaveLength(isolationKeys.length + 2)
    })

    it('should hide the isolation rows by default', async () => {
      renderIsolationSettings()

      await screen.findAllByRole('row')
      for (const key of isolationKeys) {
        expect(screen.getByRole('link', { name: key }).closest('tr')).toHaveClass('hidden')
      }
    })

    it('should show the isolation rows when the cluster kind supports them', async () => {
      renderIsolationSettings(true)

      await screen.findAllByRole('row')
      for (const key of isolationKeys) {
        expect(screen.getByRole('link', { name: key }).closest('tr')).not.toHaveClass('hidden')
      }
    })
  })

  describe('list settings', () => {
    const listSettings = {
      'database.postgresql.allowed_cidrs': [],
      'network.isolation.allowed_namespaces': [],
      'text.setting': 'value',
    } as unknown as ClusterAdvancedSettings

    const renderListSettings = () =>
      renderWithProviders(
        wrapWithReactHookForm(
          <ClusterAdvancedSettingsComponent
            onSubmit={mockOnSubmit}
            loading={false}
            clusterAdvancedSettings={listSettings}
            defaultAdvancedSettings={listSettings}
            formBaseline={listSettings}
            showNetworkIsolationSettings
          />,
          {
            defaultValues: {
              'database.postgresql.allowed_cidrs': '[]',
              'network.isolation.allowed_namespaces': '[]',
              'text.setting': 'value',
            },
          }
        )
      )

    const setValue = async (
      userEvent: ReturnType<typeof renderWithProviders>['userEvent'],
      textarea: HTMLTextAreaElement,
      value: string
    ) => {
      await userEvent.clear(textarea)
      if (value) {
        await userEvent.click(textarea)
        await userEvent.paste(value)
      }
    }

    it.each(['[]', '["a"]', ''])('should accept %p in a list setting', async (value) => {
      const { userEvent, container } = renderListSettings()

      const textarea = container.querySelector(
        'textarea[name="database.postgresql.allowed_cidrs"]'
      ) as HTMLTextAreaElement
      await setValue(userEvent, textarea, value)

      await waitFor(() => expect(textarea).toHaveValue(value))
      expect(screen.queryByTestId('warning-icon-left')).not.toBeInTheDocument()
      expect(textarea).toHaveAttribute('aria-invalid', 'false')
      expect(textarea).not.toHaveAccessibleDescription()
    })

    it('should refuse a list setting value that is not a JSON list', async () => {
      const { userEvent, container } = renderListSettings()

      const textarea = container.querySelector(
        'textarea[name="database.postgresql.allowed_cidrs"]'
      ) as HTMLTextAreaElement
      await setValue(userEvent, textarea, '10.0.0.0/8')

      const warningIcon = await screen.findByTestId('warning-icon-left')
      await userEvent.hover(warningIcon)
      expect(await screen.findAllByText('Enter a JSON list, for example ["192.0.2.0/24"].')).not.toHaveLength(0)
      expect(screen.getByTestId('submit-button')).toBeDisabled()
    })

    it.each([
      ['database.postgresql.allowed_cidrs', '["192.0.2.0/24"]'],
      ['network.isolation.allowed_namespaces', '["monitoring"]'],
    ])('should give %s its own example', async (key, example) => {
      const { userEvent, container } = renderListSettings()

      const textarea = container.querySelector(`textarea[name="${key}"]`) as HTMLTextAreaElement
      await setValue(userEvent, textarea, 'not-a-list')

      expect(await screen.findByRole('textbox', { description: `Enter a JSON list, for example ${example}.` })).toBe(
        textarea
      )
    })

    it('should tie the list format error to the list setting for assistive technologies', async () => {
      const { userEvent, container } = renderListSettings()

      const textarea = container.querySelector(
        'textarea[name="database.postgresql.allowed_cidrs"]'
      ) as HTMLTextAreaElement
      await setValue(userEvent, textarea, '10.0.0.0/8')

      const invalidTextbox = await screen.findByRole('textbox', {
        description: 'Enter a JSON list, for example ["192.0.2.0/24"].',
      })
      expect(invalidTextbox).toBe(textarea)
      expect(invalidTextbox).toHaveAttribute('aria-invalid', 'true')
    })

    it('should not apply the list check to a setting whose default is not a list', async () => {
      const { userEvent, container } = renderListSettings()

      const textarea = container.querySelector('textarea[name="text.setting"]') as HTMLTextAreaElement
      await setValue(userEvent, textarea, '10.0.0.0/8')

      await waitFor(() => expect(screen.getByTestId('sticky-action-form-toaster')).toBeVisible())
      expect(screen.queryByTestId('warning-icon-left')).not.toBeInTheDocument()
    })
  })
})
