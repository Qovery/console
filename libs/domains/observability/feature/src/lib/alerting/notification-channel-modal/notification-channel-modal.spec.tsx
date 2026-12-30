import { act } from '@testing-library/react'
import {
  type AlertReceiverResponse,
  type EmailAlertReceiverResponse,
  type WebhookAlertReceiverResponse,
} from 'qovery-typescript-axios'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import * as useCreateAlertReceiver from '../../hooks/use-create-alert-receiver/use-create-alert-receiver'
import * as useEditAlertReceiver from '../../hooks/use-edit-alert-receiver/use-edit-alert-receiver'
import * as useValidateAlertReceiver from '../../hooks/use-validate-alert-receiver/use-validate-alert-receiver'
import { NotificationChannelModal } from './notification-channel-modal'

const mockUseCreateAlertReceiver = jest.spyOn(useCreateAlertReceiver, 'useCreateAlertReceiver') as jest.Mock
const mockUseEditAlertReceiver = jest.spyOn(useEditAlertReceiver, 'useEditAlertReceiver') as jest.Mock
const mockUseValidateAlertReceiver = jest.spyOn(useValidateAlertReceiver, 'useValidateAlertReceiver') as jest.Mock

const mockOnClose = jest.fn()
const renderNotificationChannelModal = async (ui: Parameters<typeof renderWithProviders>[0]) => {
  let renderResult: ReturnType<typeof renderWithProviders> | undefined

  await act(async () => {
    renderResult = renderWithProviders(ui)
  })

  if (!renderResult) {
    throw new Error('Failed to render notification channel modal in tests.')
  }

  return renderResult
}

describe('NotificationChannelModal', () => {
  const defaultAlertReceiver: AlertReceiverResponse = {
    id: 'receiver-123',
    name: 'My Channel',
    type: 'SLACK',
    send_resolved: true,
  } as AlertReceiverResponse

  beforeEach(() => {
    jest.clearAllMocks()
    mockUseCreateAlertReceiver.mockReturnValue({
      mutateAsync: jest.fn(),
      isLoading: false,
    })
    mockUseEditAlertReceiver.mockReturnValue({
      mutateAsync: jest.fn(),
      isLoading: false,
    })
    mockUseValidateAlertReceiver.mockReturnValue({
      mutate: jest.fn(),
      isLoading: false,
    })
  })

  it('should render create mode with correct title and submit label', async () => {
    await renderNotificationChannelModal(
      <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" type="SLACK" />
    )

    expect(await screen.findByText('New channel')).toBeInTheDocument()
    expect(await screen.findByText('Confirm creation')).toBeInTheDocument()
  })

  it('should render edit mode with correct title and submit label', async () => {
    await renderNotificationChannelModal(
      <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" alertReceiver={defaultAlertReceiver} />
    )

    expect(await screen.findByText('Edit channel')).toBeInTheDocument()
    expect(await screen.findByText('Save')).toBeInTheDocument()
  })

  it('should render form fields', async () => {
    await renderNotificationChannelModal(
      <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" type="SLACK" />
    )

    expect(await screen.findByLabelText('Display name')).toBeInTheDocument()
    expect(await screen.findByLabelText('Webhook URL')).toBeInTheDocument()
  })

  it('should pre-fill values when editing', async () => {
    await renderNotificationChannelModal(
      <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" alertReceiver={defaultAlertReceiver} />
    )

    expect(await screen.findByDisplayValue('My Channel')).toBeInTheDocument()
  })

  it('should render channel type selector in create mode when type is not provided', async () => {
    await renderNotificationChannelModal(<NotificationChannelModal onClose={mockOnClose} organizationId="org-123" />)

    expect(await screen.findByText('Channel type')).toBeInTheDocument()
  })

  it('should not render channel type selector in edit mode', async () => {
    await renderNotificationChannelModal(
      <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" alertReceiver={defaultAlertReceiver} />
    )

    expect(screen.queryByText('Channel type')).not.toBeInTheDocument()
  })

  it('should update display name default when switching from Slack to Email', async () => {
    const { userEvent } = await renderNotificationChannelModal(
      <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" />
    )

    const channelTypeSelect = screen.getByLabelText('Channel type')
    await userEvent.click(channelTypeSelect)
    await userEvent.click(await screen.findByText('Email'))

    expect(screen.getByLabelText('Display name')).toHaveValue('Email notifications')
  })

  it('should keep custom display name when switching from Slack to Email', async () => {
    const { userEvent } = await renderNotificationChannelModal(
      <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" />
    )

    const displayNameInput = screen.getByLabelText('Display name')
    await userEvent.clear(displayNameInput)
    await userEvent.type(displayNameInput, 'My custom channel')

    const channelTypeSelect = screen.getByLabelText('Channel type')
    await userEvent.click(channelTypeSelect)
    await userEvent.click(await screen.findByText('Email'))

    expect(screen.getByLabelText('Display name')).toHaveValue('My custom channel')
  })

  it('should send test notification request when button is clicked in create mode', async () => {
    const mockValidateAlertReceiver = jest.fn()
    mockUseValidateAlertReceiver.mockReturnValue({
      mutate: mockValidateAlertReceiver,
      isLoading: false,
    })

    const { userEvent } = await renderNotificationChannelModal(
      <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" type="SLACK" />
    )

    const testButton = await screen.findByText('Send test notification')
    expect(testButton).toBeInTheDocument()

    await userEvent.click(testButton)

    expect(mockValidateAlertReceiver).toHaveBeenCalledWith({
      payload: {
        alert_receiver: {
          name: 'Input slack channel',
          type: 'SLACK',
          send_resolved: true,
          organization_id: 'org-123',
          description: 'Webhook for Qovery alerts',
          webhook_url: '',
        },
      },
    })
  })

  it('should send test notification request when button is clicked in edit mode', async () => {
    const mockValidateAlertReceiver = jest.fn()
    mockUseValidateAlertReceiver.mockReturnValue({
      mutate: mockValidateAlertReceiver,
      isLoading: false,
    })

    const { userEvent } = await renderNotificationChannelModal(
      <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" alertReceiver={defaultAlertReceiver} />
    )

    const testButton = await screen.findByText('Send test notification')
    expect(testButton).toBeInTheDocument()

    await userEvent.click(testButton)

    expect(mockValidateAlertReceiver).toHaveBeenCalledWith({
      alertReceiverId: 'receiver-123',
      payload: {},
    })
  })

  describe('EMAIL receiver type', () => {
    const emailAlertReceiver: EmailAlertReceiverResponse = {
      id: 'email-receiver-123',
      name: 'Email Notifications',
      type: 'EMAIL',
      send_resolved: true,
      to: 'ops@example.com',
      from: 'alerts@example.com',
      smarthost: 'smtp.gmail.com:587',
      auth_username: 'alerts@example.com',
      require_tls: true,
    } as EmailAlertReceiverResponse

    it('should render create mode with email fields', async () => {
      await renderNotificationChannelModal(
        <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" type="EMAIL" />
      )

      expect(await screen.findByText('New email')).toBeInTheDocument()
      expect(await screen.findByLabelText('Display name')).toBeInTheDocument()
      expect(await screen.findByLabelText('To email')).toBeInTheDocument()
      expect(await screen.findByLabelText('From email')).toBeInTheDocument()
      expect(await screen.findByLabelText('SMTP Server')).toBeInTheDocument()
      expect(await screen.findByLabelText('SMTP Username')).toBeInTheDocument()
      expect(await screen.findByLabelText('SMTP Password')).toBeInTheDocument()
      expect(await screen.findByText('Require TLS')).toBeInTheDocument()
    })

    it('should render edit mode with email fields pre-filled', async () => {
      await renderNotificationChannelModal(
        <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" alertReceiver={emailAlertReceiver} />
      )

      expect(await screen.findByText('Edit email')).toBeInTheDocument()
      expect(await screen.findByDisplayValue('Email Notifications')).toBeInTheDocument()
      expect(await screen.findByDisplayValue('ops@example.com')).toBeInTheDocument()
      // Both "From email" and "SMTP Username" have the same value, so we check both exist
      const alertsEmails = await screen.findAllByDisplayValue('alerts@example.com')
      expect(alertsEmails).toHaveLength(2) // From email + SMTP Username
      expect(await screen.findByDisplayValue('smtp.gmail.com:587')).toBeInTheDocument()
    })

    it('should send test notification with email payload in create mode', async () => {
      const mockValidateAlertReceiver = jest.fn()
      mockUseValidateAlertReceiver.mockReturnValue({
        mutate: mockValidateAlertReceiver,
        isLoading: false,
      })

      const { userEvent } = await renderNotificationChannelModal(
        <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" type="EMAIL" />
      )

      const testButton = await screen.findByText('Send test notification')
      await userEvent.click(testButton)

      expect(mockValidateAlertReceiver).toHaveBeenCalledWith({
        payload: {
          alert_receiver: expect.objectContaining({
            type: 'EMAIL',
            name: 'Email notifications',
            send_resolved: true,
            organization_id: 'org-123',
            description: 'Email notifications for Qovery alerts',
          }),
        },
      })
    })

    it('should keep owner and severity on edit', async () => {
      const mockEditAlertReceiver = jest.fn().mockResolvedValue(undefined)
      mockUseEditAlertReceiver.mockReturnValue({ mutateAsync: mockEditAlertReceiver, isLoading: false })

      const { userEvent } = await renderNotificationChannelModal(
        <NotificationChannelModal
          onClose={mockOnClose}
          organizationId="org-123"
          alertReceiver={{ ...emailAlertReceiver, type: 'EMAIL', owner: 'platform', severity: 'critical' }}
        />
      )
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(mockEditAlertReceiver).toHaveBeenCalledWith({
        alertReceiverId: 'email-receiver-123',
        payload: expect.objectContaining({ type: 'EMAIL', owner: 'platform', severity: 'critical' }),
      })
    })

    it('should not send owner and severity when they are null', async () => {
      const mockEditAlertReceiver = jest.fn().mockResolvedValue(undefined)
      mockUseEditAlertReceiver.mockReturnValue({ mutateAsync: mockEditAlertReceiver, isLoading: false })

      const { userEvent } = await renderNotificationChannelModal(
        <NotificationChannelModal
          onClose={mockOnClose}
          organizationId="org-123"
          alertReceiver={{ ...emailAlertReceiver, type: 'EMAIL', owner: null, severity: null }}
        />
      )
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      const { payload } = mockEditAlertReceiver.mock.calls[0][0]
      expect(payload.type).toBe('EMAIL')
      expect(payload).not.toHaveProperty('owner')
      expect(payload).not.toHaveProperty('severity')
    })
  })

  describe('SLACK edit', () => {
    it('should keep owner and severity', async () => {
      const mockEditAlertReceiver = jest.fn().mockResolvedValue(undefined)
      mockUseEditAlertReceiver.mockReturnValue({ mutateAsync: mockEditAlertReceiver, isLoading: false })

      const { userEvent } = await renderNotificationChannelModal(
        <NotificationChannelModal
          onClose={mockOnClose}
          organizationId="org-123"
          alertReceiver={{ ...defaultAlertReceiver, owner: 'platform', severity: 'critical' }}
        />
      )
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(mockEditAlertReceiver).toHaveBeenCalledWith({
        alertReceiverId: 'receiver-123',
        payload: expect.objectContaining({ type: 'SLACK', owner: 'platform', severity: 'critical' }),
      })
    })

    it.each([
      ['absent', {}],
      ['null', { owner: null, severity: null }],
    ])('should not send owner and severity when they are %s', async (_, labels) => {
      const mockEditAlertReceiver = jest.fn().mockResolvedValue(undefined)
      mockUseEditAlertReceiver.mockReturnValue({ mutateAsync: mockEditAlertReceiver, isLoading: false })

      const { userEvent } = await renderNotificationChannelModal(
        <NotificationChannelModal
          onClose={mockOnClose}
          organizationId="org-123"
          alertReceiver={{ ...defaultAlertReceiver, ...labels }}
        />
      )
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      const { payload } = mockEditAlertReceiver.mock.calls[0][0]
      expect(payload).not.toHaveProperty('owner')
      expect(payload).not.toHaveProperty('severity')
    })
  })

  describe('failed save', () => {
    const consoleMethods = ['log', 'info', 'warn', 'error', 'debug', 'trace'] as const
    const secretUrl = 'https://hooks.example.com/secret-path'
    const requestError = {
      message: 'Request failed with status code 400',
      response: { config: { data: JSON.stringify({ webhook_url: secretUrl, auth_password: 'smtp-secret' }) } },
    }
    const channels = [
      {
        type: 'SLACK' as const,
        fields: { 'Webhook URL': secretUrl },
        receiver: defaultAlertReceiver,
      },
      {
        type: 'EMAIL' as const,
        fields: {
          'To email': 'ops@example.com',
          'From email': 'alerts@example.com',
          'SMTP Server': 'smtp.example.com:587',
          'SMTP Password': 'smtp-secret',
        },
        receiver: {
          ...defaultAlertReceiver,
          type: 'EMAIL',
          to: 'ops@example.com',
          from: 'alerts@example.com',
          smarthost: 'smtp.example.com:587',
          require_tls: true,
        } as AlertReceiverResponse,
      },
      {
        type: 'WEBHOOK' as const,
        fields: { 'Webhook URL': secretUrl },
        receiver: { ...defaultAlertReceiver, type: 'WEBHOOK' } as AlertReceiverResponse,
      },
    ]
    let consoleSpies: jest.SpyInstance[]

    beforeEach(() => {
      consoleSpies = consoleMethods.map((method) => jest.spyOn(console, method).mockImplementation(() => undefined))
    })

    afterEach(() => {
      consoleSpies.forEach((spy) => spy.mockRestore())
    })

    const expectNoSecretInConsole = () => {
      const output = consoleSpies.flatMap((spy) => spy.mock.calls.map((args) => JSON.stringify(args)))
      expect(output.filter((line) => /hooks\.example\.com\/secret-path|smtp-secret/.test(line))).toEqual([])
    }

    it.each(channels)('should keep the modal open and log nothing on $type create', async ({ type, fields }) => {
      const mockCreateAlertReceiver = jest.fn().mockRejectedValue(requestError)
      mockUseCreateAlertReceiver.mockReturnValue({ mutateAsync: mockCreateAlertReceiver, isLoading: false })

      const { userEvent } = await renderNotificationChannelModal(
        <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" type={type} />
      )
      for (const [label, value] of Object.entries(fields)) {
        await userEvent.click(screen.getByLabelText(label))
        await userEvent.paste(value)
      }
      await userEvent.click(screen.getByRole('button', { name: 'Confirm creation' }))

      expect(mockCreateAlertReceiver).toHaveBeenCalledTimes(1)
      expect(mockCreateAlertReceiver).toHaveBeenCalledWith({ payload: expect.objectContaining({ type }) })
      expect(mockOnClose).not.toHaveBeenCalled()
      expectNoSecretInConsole()
    })

    it.each(channels)('should keep the modal open and log nothing on $type edit', async ({ type, receiver }) => {
      const mockEditAlertReceiver = jest.fn().mockRejectedValue(requestError)
      mockUseEditAlertReceiver.mockReturnValue({ mutateAsync: mockEditAlertReceiver, isLoading: false })

      const { userEvent } = await renderNotificationChannelModal(
        <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" alertReceiver={receiver} />
      )
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(mockEditAlertReceiver).toHaveBeenCalledTimes(1)
      expect(mockEditAlertReceiver).toHaveBeenCalledWith({
        alertReceiverId: 'receiver-123',
        payload: expect.objectContaining({ type }),
      })
      expect(mockOnClose).not.toHaveBeenCalled()
      expectNoSecretInConsole()
    })
  })

  describe('WEBHOOK receiver type', () => {
    const webhookAlertReceiver: WebhookAlertReceiverResponse = {
      id: 'webhook-receiver-123',
      created_at: '2026-01-01T00:00:00Z',
      name: 'Incident webhook',
      description: 'Existing description',
      type: 'WEBHOOK',
      send_resolved: false,
    }

    const renderCreate = async () => {
      const mockCreateAlertReceiver = jest.fn().mockResolvedValue(undefined)
      mockUseCreateAlertReceiver.mockReturnValue({ mutateAsync: mockCreateAlertReceiver, isLoading: false })
      const result = await renderNotificationChannelModal(
        <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" type="WEBHOOK" />
      )
      return { ...result, mockCreateAlertReceiver }
    }

    const renderEdit = async (overrides: Partial<WebhookAlertReceiverResponse> = {}) => {
      const mockEditAlertReceiver = jest.fn().mockResolvedValue(undefined)
      mockUseEditAlertReceiver.mockReturnValue({ mutateAsync: mockEditAlertReceiver, isLoading: false })
      const result = await renderNotificationChannelModal(
        <NotificationChannelModal
          onClose={mockOnClose}
          organizationId="org-123"
          alertReceiver={{ ...webhookAlertReceiver, ...overrides, type: 'WEBHOOK' }}
        />
      )
      return { ...result, mockEditAlertReceiver }
    }

    it('should create a webhook channel with a trimmed URL', async () => {
      const { userEvent, mockCreateAlertReceiver } = await renderCreate()

      expect(screen.getByText('New webhook')).toBeInTheDocument()
      expect(screen.getByText('HTTPS only. Qovery never shows it again.')).toBeInTheDocument()
      expect(screen.getByRole('switch', { name: 'Notify when resolved' })).toBeChecked()

      await userEvent.type(screen.getByLabelText('Webhook URL'), '  https://hooks.example.com/alerts ')
      await userEvent.click(screen.getByRole('button', { name: 'Confirm creation' }))

      expect(mockCreateAlertReceiver).toHaveBeenCalledWith({
        payload: {
          type: 'WEBHOOK',
          name: 'Webhook notifications',
          description: 'Webhook notifications for Qovery alerts',
          organization_id: 'org-123',
          send_resolved: true,
          webhook_url: 'https://hooks.example.com/alerts',
        },
      })
      expect(mockOnClose).toHaveBeenCalledTimes(1)
    })

    it('should create a webhook channel that does not notify when resolved', async () => {
      const { userEvent, mockCreateAlertReceiver } = await renderCreate()

      await userEvent.type(screen.getByLabelText('Webhook URL'), 'https://hooks.example.com/alerts')
      await userEvent.click(screen.getByRole('switch', { name: 'Notify when resolved' }))
      await userEvent.click(screen.getByRole('button', { name: 'Confirm creation' }))

      expect(mockCreateAlertReceiver).toHaveBeenCalledWith({
        payload: expect.objectContaining({ send_resolved: false }),
      })
    })

    it('should require a URL on create', async () => {
      const { userEvent } = await renderCreate()
      const urlInput = screen.getByLabelText('Webhook URL')

      await userEvent.type(urlInput, 'h')
      await userEvent.clear(urlInput)

      expect(await screen.findByText('Please enter a webhook URL.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Confirm creation' })).toBeDisabled()
    })

    it.each([
      ['create', renderCreate, 'Confirm creation'],
      ['edit', renderEdit, 'Save'],
    ])('should refuse a URL that is not https on %s', async (_, renderModal, submitLabel) => {
      const { userEvent } = await renderModal()

      await userEvent.type(screen.getByLabelText('Webhook URL'), 'http://hooks.example.com/alerts')

      expect(await screen.findByText('Please enter an https:// URL.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: submitLabel })).toBeDisabled()
    })

    it.each([
      ['create', renderCreate, 'Confirm creation'],
      ['edit', renderEdit, 'Save'],
    ])('should refuse a URL over 2048 characters on %s', async (_, renderModal, submitLabel) => {
      const { userEvent } = await renderModal()

      await userEvent.click(screen.getByLabelText('Webhook URL'))
      await userEvent.paste('HTTPS://hooks.example.com/'.padEnd(2048, 'a'))
      await waitFor(() => expect(screen.getByRole('button', { name: submitLabel })).toBeEnabled())

      await userEvent.paste('a')
      expect(await screen.findByText('The URL must be 2048 characters or fewer.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: submitLabel })).toBeDisabled()
    })

    it('should start the edit form with an empty URL and the saved settings', async () => {
      await renderEdit()

      expect(screen.getByText('Edit webhook')).toBeInTheDocument()
      expect(screen.getByLabelText('Display name')).toHaveValue('Incident webhook')
      expect(screen.getByLabelText('Webhook URL')).toHaveValue('')
      expect(screen.getByLabelText('Webhook URL')).not.toHaveAttribute('placeholder')
      expect(screen.getByRole('switch', { name: 'Notify when resolved' })).not.toBeChecked()
      expect(
        screen.getByText("Leave empty to keep the saved URL. A new URL applies from each cluster's next deployment.")
      ).toBeInTheDocument()
    })

    it.each([
      ['empty', undefined],
      ['blank', '   '],
    ])('should keep the saved URL when the field is %s', async (_, url) => {
      const { userEvent, mockEditAlertReceiver } = await renderEdit()

      await userEvent.type(screen.getByLabelText('Display name'), ' 2')
      await userEvent.click(screen.getByRole('switch', { name: 'Notify when resolved' }))
      if (url) {
        await userEvent.type(screen.getByLabelText('Webhook URL'), url)
      }
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      const { alertReceiverId, payload } = mockEditAlertReceiver.mock.calls[0][0]
      expect(alertReceiverId).toBe('webhook-receiver-123')
      expect(payload).not.toHaveProperty('webhook_url')
      expect(payload).toStrictEqual({
        type: 'WEBHOOK',
        name: 'Incident webhook 2',
        description: 'Existing description',
        send_resolved: true,
      })
    })

    it('should send a new URL and keep owner and severity on edit', async () => {
      const { userEvent, mockEditAlertReceiver } = await renderEdit({ owner: 'platform', severity: 'critical' })

      await userEvent.type(screen.getByLabelText('Webhook URL'), ' https://hooks.example.com/new ')
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(mockEditAlertReceiver).toHaveBeenCalledWith({
        alertReceiverId: 'webhook-receiver-123',
        payload: {
          type: 'WEBHOOK',
          name: 'Incident webhook',
          description: 'Existing description',
          send_resolved: false,
          owner: 'platform',
          severity: 'critical',
          webhook_url: 'https://hooks.example.com/new',
        },
      })
    })

    it.each([
      ['create', renderCreate],
      ['edit', renderEdit],
    ])('should link the docs and offer no test notification on %s', async (_, renderModal) => {
      await renderModal()

      expect(screen.getByText(/the first alert after that deployment shows it works/)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: /How to configure it/ })).toHaveAttribute(
        'href',
        'https://www.qovery.com/docs/configuration/integrations/webhook'
      )
      expect(screen.queryByText('Send test notification')).not.toBeInTheDocument()
    })

    it('should keep the URL field out of session replay and autocomplete', async () => {
      await renderCreate()

      const urlInput = screen.getByLabelText('Webhook URL')
      expect(urlInput.closest('.ph-no-capture')).toBeInTheDocument()
      expect(urlInput).toHaveAttribute('autocomplete', 'off')
    })

    it('should empty the URL when switching from Slack to Webhook', async () => {
      const mockCreateAlertReceiver = jest.fn()
      mockUseCreateAlertReceiver.mockReturnValue({ mutateAsync: mockCreateAlertReceiver, isLoading: false })
      const { userEvent } = await renderNotificationChannelModal(
        <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" />
      )

      await userEvent.type(screen.getByLabelText('Webhook URL'), 'https://hooks.example.com/slack')
      await userEvent.click(screen.getByLabelText('Channel type'))
      await userEvent.click(await screen.findByText('Webhook'))

      expect(screen.getByLabelText('Display name')).toHaveValue('Webhook notifications')
      expect(screen.getByLabelText('Webhook URL')).toHaveValue('')
      await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm creation' })).toBeDisabled())

      await userEvent.type(screen.getByLabelText('Webhook URL'), 'h{Backspace}')
      expect(await screen.findByText('Please enter a webhook URL.')).toBeInTheDocument()
      expect(mockCreateAlertReceiver).not.toHaveBeenCalled()
    })

    it.each([
      ['an http URL', 'http://hooks.example.com/slack-path'],
      ['a URL over 2048 characters', 'https://hooks.example.com/'.padEnd(2049, 'a')],
    ])('should still accept %s for Slack after switching back from Webhook', async (_, url) => {
      const mockCreateAlertReceiver = jest.fn().mockResolvedValue(undefined)
      mockUseCreateAlertReceiver.mockReturnValue({ mutateAsync: mockCreateAlertReceiver, isLoading: false })
      const { userEvent } = await renderNotificationChannelModal(
        <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" />
      )

      await userEvent.click(screen.getByLabelText('Channel type'))
      await userEvent.click(await screen.findByText('Webhook'))
      await userEvent.click(screen.getByLabelText('Channel type'))
      await userEvent.click(await screen.findByText('Slack'))
      await userEvent.click(screen.getByLabelText('Webhook URL'))
      await userEvent.paste(url)
      await userEvent.click(screen.getByRole('button', { name: 'Confirm creation' }))

      expect(mockCreateAlertReceiver).toHaveBeenCalledWith({
        payload: expect.objectContaining({ type: 'SLACK', webhook_url: url }),
      })
    })

    it('should not carry the webhook URL, its error or the toggle over to Slack', async () => {
      const mockCreateAlertReceiver = jest.fn().mockResolvedValue(undefined)
      mockUseCreateAlertReceiver.mockReturnValue({ mutateAsync: mockCreateAlertReceiver, isLoading: false })
      const { userEvent } = await renderNotificationChannelModal(
        <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" />
      )

      await userEvent.click(screen.getByLabelText('Channel type'))
      await userEvent.click(await screen.findByText('Webhook'))
      await userEvent.type(screen.getByLabelText('Webhook URL'), 'http://hooks.example.com/alerts')
      await userEvent.click(screen.getByRole('switch', { name: 'Notify when resolved' }))
      await userEvent.click(screen.getByLabelText('Channel type'))
      await userEvent.click(await screen.findByText('Slack'))

      expect(screen.getByLabelText('Webhook URL')).toHaveValue('')
      expect(screen.queryByText('Please enter an https:// URL.')).not.toBeInTheDocument()

      await userEvent.type(screen.getByLabelText('Webhook URL'), 'https://hooks.example.com/slack')
      await userEvent.click(screen.getByRole('button', { name: 'Confirm creation' }))

      expect(mockCreateAlertReceiver).toHaveBeenCalledWith({
        payload: expect.objectContaining({
          type: 'SLACK',
          send_resolved: true,
          webhook_url: 'https://hooks.example.com/slack',
        }),
      })
    })
  })
})
