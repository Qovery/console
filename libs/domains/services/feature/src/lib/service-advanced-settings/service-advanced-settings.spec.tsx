import { type Application, type Container } from '@qovery/domains/services/data-access'
import { applicationFactoryMock, containerFactoryMock } from '@qovery/shared/factories'
import { renderWithProviders, screen, waitForElementToBeRemoved } from '@qovery/shared/util-tests'
import { AdvancedSettings } from './service-advanced-settings'

const mockMutateEdit = jest.fn()

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: '', projectId: '' }),
}))

jest.mock('../hooks/use-advanced-settings/use-advanced-settings', () => ({
  useAdvancedSettings: () => ({ data: undefined }),
}))

jest.mock('../hooks/use-default-advanced-settings/use-default-advanced-settings', () => ({
  useDefaultAdvancedSettings: () => ({ data: undefined }),
}))

jest.mock('../hooks/use-edit-advanced-settings/use-edit-advanced-settings', () => ({
  useEditAdvancedSettings: () => ({ mutate: mockMutateEdit, isLoading: false }),
}))

const mockApplication: Application = applicationFactoryMock(1)[0]
const mockContainer: Container = containerFactoryMock(1)[0]

type AdvancedSettingsType = string | number | object | boolean | null

const advancedSettings: Record<string, AdvancedSettingsType> = {
  'deployment.affinity.node.required': {},
  'cronjob.success_jobs_history_limit': 3,
  'deployment.custom_domain_check_enabled': true,
  test_empty: '',
  'job.delete_ttl_seconds_after_finished': 3,
}

const defaultAdvancedSettings: Record<string, AdvancedSettingsType> = {
  'deployment.affinity.node.required': { key: 'value' },
  'cronjob.success_jobs_history_limit': 1,
  'deployment.custom_domain_check_enabled': true,
  test_empty: '',
  'job.delete_ttl_seconds_after_finished': 3,
}

describe('AdvancedSettings', () => {
  beforeEach(() => {
    mockMutateEdit.mockClear()
  })

  it('should render successfully', async () => {
    const { baseElement } = renderWithProviders(
      <AdvancedSettings
        service={mockApplication}
        advancedSettings={advancedSettings}
        defaultAdvancedSettings={defaultAdvancedSettings}
      />
    )
    expect(baseElement).toBeTruthy()
    expect(await screen.findByText('deployment.custom_domain_check_enabled')).toBeInTheDocument()
  })

  it('should have five textbox inputs', async () => {
    renderWithProviders(
      <AdvancedSettings
        service={mockApplication}
        advancedSettings={advancedSettings}
        defaultAdvancedSettings={defaultAdvancedSettings}
      />
    )
    expect(await screen.findAllByRole('textbox')).toHaveLength(5)
  })

  it('should disable the form submit when required field is cleared', async () => {
    const { userEvent, container } = renderWithProviders(
      <AdvancedSettings
        service={mockApplication}
        advancedSettings={advancedSettings}
        defaultAdvancedSettings={defaultAdvancedSettings}
      />
    )
    const input = container.querySelector('textarea[name="deployment.affinity.node.required"]')
    if (input) {
      await userEvent.type(input, '79')
      await userEvent.clear(input)
    }
    expect(screen.getByTestId('submit-button')).toBeDisabled()
  })

  it('field with empty defaultValue should not be required', async () => {
    const { userEvent, container } = renderWithProviders(
      <AdvancedSettings
        service={mockApplication}
        advancedSettings={advancedSettings}
        defaultAdvancedSettings={defaultAdvancedSettings}
      />
    )
    const input = container.querySelector('textarea[name="test_empty"]')
    if (input) {
      await userEvent.type(input, '79')
      await userEvent.clear(input)
    }
    const changedInput = container.querySelector('textarea[name="cronjob.success_jobs_history_limit"]')
    if (changedInput) {
      await userEvent.clear(changedInput)
      await userEvent.type(changedInput, '4')
    }
    expect(screen.getByTestId('submit-button')).toBeEnabled()
  })

  it('should display only overridden settings when toggle is on', async () => {
    const advancedSettingsOverride = {
      'cronjob.success_jobs_history_limit': 3,
      'deployment.custom_domain_check_enabled': true,
      'deployment.affinity.node.required': { key: 'value' },
    }
    const { userEvent } = renderWithProviders(
      <AdvancedSettings
        service={mockApplication}
        advancedSettings={advancedSettingsOverride}
        defaultAdvancedSettings={defaultAdvancedSettings}
      />
    )
    await userEvent.click(screen.getByRole('switch', { name: 'Show only overridden settings' }))
    const hiddenRows = screen.getAllByRole('row').filter((row) => row.classList.contains('hidden'))
    expect(hiddenRows).toHaveLength(2)
  })

  it('should call edit endpoint on submit', async () => {
    const { userEvent, container } = renderWithProviders(
      <AdvancedSettings
        service={mockApplication}
        advancedSettings={advancedSettings}
        defaultAdvancedSettings={defaultAdvancedSettings}
      />
    )
    const input = container.querySelector('textarea[name="test_empty"]')
    if (input) await userEvent.type(input, '79')
    await userEvent.click(screen.getByTestId('submit-button'))

    expect(mockMutateEdit).toHaveBeenCalledWith(
      {
        payload: {
          'cronjob.success_jobs_history_limit': 3,
          'deployment.affinity.node.required': {},
          'deployment.custom_domain_check_enabled': true,
          'job.delete_ttl_seconds_after_finished': 3,
          serviceType: 'APPLICATION',
          test_empty: '79',
        },
        serviceId: '0',
      },
      expect.objectContaining({
        onSuccess: expect.any(Function),
      })
    )
  })

  describe('settings without a default value', () => {
    const name = 'network.gateway_api.retry.http_status_codes'

    function renderNullableSetting() {
      return renderWithProviders(
        <AdvancedSettings
          service={mockApplication}
          advancedSettings={{ [name]: '503' }}
          defaultAdvancedSettings={{ [name]: null }}
        />
      )
    }

    it('should unset the setting when the field is cleared', async () => {
      const { userEvent, container } = renderNullableSetting()

      await userEvent.clear(container.querySelector(`textarea[name="${name}"]`) as HTMLTextAreaElement)
      expect(screen.getByTestId('submit-button')).toBeEnabled()
      await userEvent.click(screen.getByTestId('submit-button'))

      expect(mockMutateEdit.mock.calls[0][0].payload[name]).toBeNull()
    })

    it('should unset the setting when null is typed', async () => {
      const { userEvent, container } = renderNullableSetting()
      const input = container.querySelector(`textarea[name="${name}"]`) as HTMLTextAreaElement

      await userEvent.clear(input)
      await userEvent.type(input, 'null')
      await userEvent.click(screen.getByTestId('submit-button'))

      expect(mockMutateEdit.mock.calls[0][0].payload[name]).toBeNull()
    })
  })

  describe('value types on submit', () => {
    const typedSettings = {
      'some.text': 'a',
      'some.flag': false,
      'some.other_flag': true,
      'some.count': 30,
      'network.ingress.add_headers': {},
    }

    async function typeAndSubmit(name: string, text: string) {
      const { userEvent, container } = renderWithProviders(
        <AdvancedSettings
          service={mockApplication}
          advancedSettings={typedSettings}
          defaultAdvancedSettings={typedSettings}
        />
      )
      const input = container.querySelector(`textarea[name="${name}"]`) as HTMLTextAreaElement
      await userEvent.clear(input)
      await userEvent.type(input, text)
      await userEvent.click(screen.getByTestId('submit-button'))
      return mockMutateEdit.mock.calls[0][0].payload
    }

    it.each(['true', 'false', '1.0', 'null'])('should send %s as a string for a string setting', async (text) => {
      const payload = await typeAndSubmit('some.text', text)
      expect(payload['some.text']).toBe(text)
    })

    it.each([
      ['some.flag', 'true', true],
      ['some.other_flag', 'false', false],
    ])('should send %s typed %s as a boolean', async (name, text, expected) => {
      const payload = await typeAndSubmit(name, text)
      expect(payload[name]).toBe(expected)
    })

    it('should send a number for a number setting', async () => {
      const payload = await typeAndSubmit('some.count', '45')
      expect(payload['some.count']).toBe(45)
    })

    it('should send an object for a map setting typed as JSON text', async () => {
      const payload = await typeAndSubmit('network.ingress.add_headers', '{{"X-Foo":"bar"}')
      expect(payload['network.ingress.add_headers']).toEqual({ 'X-Foo': 'bar' })
    })

    it('should keep an untouched empty map setting as an object', async () => {
      const payload = await typeAndSubmit('some.count', '31')
      expect(payload['network.ingress.add_headers']).toEqual({})
    })
  })

  it('should not display build.* keys in the table', async () => {
    const advancedSettingsWithBuild = {
      ...advancedSettings,
      'build.timeout_max_sec': 1800,
      'build.cpu_max_in_milli': 4000,
      'build.ram_max_in_gib': 8,
    }
    const defaultAdvancedSettingsWithBuild = {
      ...defaultAdvancedSettings,
      'build.timeout_max_sec': 1800,
      'build.cpu_max_in_milli': 4000,
      'build.ram_max_in_gib': 8,
    }
    renderWithProviders(
      <AdvancedSettings
        service={mockApplication}
        advancedSettings={advancedSettingsWithBuild}
        defaultAdvancedSettings={defaultAdvancedSettingsWithBuild}
      />
    )
    expect(screen.queryByText('build.timeout_max_sec')).not.toBeInTheDocument()
    expect(screen.queryByText('build.cpu_max_in_milli')).not.toBeInTheDocument()
    expect(screen.queryByText('build.ram_max_in_gib')).not.toBeInTheDocument()
    expect(await screen.findByText('deployment.custom_domain_check_enabled')).toBeInTheDocument()
  })

  it('should still display build.* keys for Container services', async () => {
    const advancedSettingsWithBuild = {
      ...advancedSettings,
      'build.timeout_max_sec': 1800,
    }
    const defaultAdvancedSettingsWithBuild = {
      ...defaultAdvancedSettings,
      'build.timeout_max_sec': 1800,
    }
    renderWithProviders(
      <AdvancedSettings
        service={mockContainer}
        advancedSettings={advancedSettingsWithBuild}
        defaultAdvancedSettings={defaultAdvancedSettingsWithBuild}
      />
    )
    expect(await screen.findByText('build.timeout_max_sec')).toBeInTheDocument()
  })

  it('should hide the sticky toaster after a successful submit', async () => {
    mockMutateEdit.mockImplementation((_variables, options) => {
      options?.onSuccess?.()
    })

    const { userEvent, container } = renderWithProviders(
      <AdvancedSettings
        service={mockApplication}
        advancedSettings={advancedSettings}
        defaultAdvancedSettings={defaultAdvancedSettings}
      />
    )
    const input = container.querySelector('textarea[name="test_empty"]')
    if (input) await userEvent.type(input, '79')

    expect(screen.getByTestId('sticky-action-form-toaster')).toBeVisible()

    await userEvent.click(screen.getByTestId('submit-button'))

    await waitForElementToBeRemoved(() => screen.queryByTestId('sticky-action-form-toaster'))
  })
})
