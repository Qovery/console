import { act } from '@testing-library/react'
import { type AlertReceiverResponse, type EmailAlertReceiverResponse } from 'qovery-typescript-axios'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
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

  it('should not expose webhook as a channel type option label', async () => {
    await renderNotificationChannelModal(<NotificationChannelModal onClose={mockOnClose} organizationId="org-123" />)

    expect(await screen.findByText('Slack')).toBeInTheDocument()
    expect(screen.queryByText(/^Webhook$/)).not.toBeInTheDocument()
  })

  it('should refuse to edit a webhook receiver', async () => {
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const webhookReceiver = { ...defaultAlertReceiver, type: 'WEBHOOK' } as AlertReceiverResponse

    try {
      await expect(
        renderNotificationChannelModal(
          <NotificationChannelModal onClose={mockOnClose} organizationId="org-123" alertReceiver={webhookReceiver} />
        )
      ).rejects.toThrow('Webhook channels cannot be edited here')
    } finally {
      consoleErrorSpy.mockRestore()
    }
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

})
