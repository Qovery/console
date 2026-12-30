import { type AlertReceiverResponse, type EmailAlertReceiverResponse } from 'qovery-typescript-axios'
import { renderWithProviders, screen, within } from '@qovery/shared/util-tests'
import * as useAlertReceivers from '../../hooks/use-alert-receivers/use-alert-receivers'
import * as useDeleteAlertReceiver from '../../hooks/use-delete-alert-receiver/use-delete-alert-receiver'
import { NotificationChannelOverview } from './notification-channel-overview'

const mockUseAlertReceivers = jest.spyOn(useAlertReceivers, 'useAlertReceivers') as jest.Mock
const mockUseDeleteAlertReceiver = jest.spyOn(useDeleteAlertReceiver, 'useDeleteAlertReceiver') as jest.Mock

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-123' }),
}))

describe('NotificationChannelOverview', () => {
  const mockDeleteAlertReceiver = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    mockUseDeleteAlertReceiver.mockReturnValue({
      mutateAsync: mockDeleteAlertReceiver,
    })
  })

  it('should render loader when loading', () => {
    mockUseAlertReceivers.mockReturnValue({
      data: [],
      isLoading: true,
    })

    const { container } = renderWithProviders(<NotificationChannelOverview />)

    expect(container.querySelector('.animate-spin')).toBeInTheDocument()
  })

  it('should render empty state when no alert receivers exist', () => {
    mockUseAlertReceivers.mockReturnValue({
      data: [],
      isLoading: false,
    })

    renderWithProviders(<NotificationChannelOverview />)

    expect(screen.getByText('Slack channels')).toBeInTheDocument()
    expect(screen.getByText('No slack channel added yet')).toBeInTheDocument()
    expect(screen.getByText('Email')).toBeInTheDocument()
    expect(screen.getByText('No email group added yet')).toBeInTheDocument()
    expect(screen.getAllByText('Add your first channel to start sending notifications')).toHaveLength(1)
    expect(screen.getByText('Add your first email to start sending notifications')).toBeInTheDocument()
  })

  it('should render table with slack receivers when they exist', () => {
    const alertReceivers: AlertReceiverResponse[] = [
      {
        id: 'receiver-1',
        name: 'My Channel',
        type: 'SLACK',
      } as AlertReceiverResponse,
      {
        id: 'receiver-2',
        name: 'Another Channel',
        type: 'SLACK',
      } as AlertReceiverResponse,
    ]

    mockUseAlertReceivers.mockReturnValue({
      data: alertReceivers,
      isLoading: false,
    })

    renderWithProviders(<NotificationChannelOverview />)

    expect(screen.getByText('Slack channels')).toBeInTheDocument()
    expect(screen.getByText('My Channel')).toBeInTheDocument()
    expect(screen.getByText('Another Channel')).toBeInTheDocument()
    expect(screen.getByText('Add channel')).toBeInTheDocument()
    expect(screen.getByText('Email')).toBeInTheDocument()
    expect(screen.getByText('No email group added yet')).toBeInTheDocument()
  })

  it('should render email receivers when they exist', () => {
    const alertReceivers: AlertReceiverResponse[] = [
      {
        id: 'email-1',
        name: 'Ops Team',
        type: 'EMAIL',
        to: 'ops@example.com',
      } as EmailAlertReceiverResponse,
      {
        id: 'email-2',
        name: 'Dev Team',
        type: 'EMAIL',
        to: 'dev@example.com, dev2@example.com',
      } as EmailAlertReceiverResponse,
    ]

    mockUseAlertReceivers.mockReturnValue({
      data: alertReceivers,
      isLoading: false,
    })

    renderWithProviders(<NotificationChannelOverview />)

    expect(screen.getByText('Email')).toBeInTheDocument()
    expect(screen.getByText('Ops Team')).toBeInTheDocument()
    expect(screen.getByText('Dev Team')).toBeInTheDocument()
    expect(screen.getByText('ops@example.com')).toBeInTheDocument()
    expect(screen.getByText('dev@example.com, dev2@example.com')).toBeInTheDocument()
    expect(screen.getByText('Slack channels')).toBeInTheDocument()
    expect(screen.getByText('No slack channel added yet')).toBeInTheDocument()
  })

  it('should render both slack and email receivers when they exist', () => {
    const alertReceivers: AlertReceiverResponse[] = [
      {
        id: 'slack-1',
        name: 'Slack Channel',
        type: 'SLACK',
      } as AlertReceiverResponse,
      {
        id: 'email-1',
        name: 'Ops Team',
        type: 'EMAIL',
        to: 'ops@example.com',
      } as EmailAlertReceiverResponse,
    ]

    mockUseAlertReceivers.mockReturnValue({
      data: alertReceivers,
      isLoading: false,
    })

    renderWithProviders(<NotificationChannelOverview />)

    expect(screen.getByText('Slack channels')).toBeInTheDocument()
    expect(screen.getByText('Slack Channel')).toBeInTheDocument()
    expect(screen.getByText('Email')).toBeInTheDocument()
    expect(screen.getByText('Ops Team')).toBeInTheDocument()
    expect(screen.getByText('ops@example.com')).toBeInTheDocument()
  })

  describe('webhooks', () => {
    const webhookReceiver = {
      id: 'webhook-1',
      name: 'Incident webhook',
      description: 'Webhook notifications for Qovery alerts',
      type: 'WEBHOOK',
      send_resolved: true,
    } as AlertReceiverResponse

    it('should render the empty state', () => {
      mockUseAlertReceivers.mockReturnValue({ data: [], isLoading: false })

      const { container } = renderWithProviders(<NotificationChannelOverview />)

      expect(screen.getByRole('heading', { name: 'Webhooks' })).toBeInTheDocument()
      expect(container.querySelector('.fa-webhook')).toBeInTheDocument()
      expect(screen.getByText('No webhook added yet')).toBeInTheDocument()
      expect(screen.getByText('Add your first webhook to send alerts to any HTTPS endpoint')).toBeInTheDocument()
      expect(screen.getAllByRole('button', { name: 'Add webhook' })).toHaveLength(2)
    })

    it('should list webhooks with their name and actions only', () => {
      mockUseAlertReceivers.mockReturnValue({ data: [webhookReceiver], isLoading: false })

      renderWithProviders(<NotificationChannelOverview />)

      const table = within(screen.getByRole('table'))
      expect(table.getAllByRole('row').map((row) => row.textContent)).toEqual([
        'Display nameActions',
        'Incident webhook',
      ])
      expect(table.getAllByRole('button')).toHaveLength(2)
      expect(screen.queryByText('No webhook added yet')).not.toBeInTheDocument()
    })

    it('should open the webhook form from the add button', async () => {
      mockUseAlertReceivers.mockReturnValue({ data: [webhookReceiver], isLoading: false })

      const { userEvent } = renderWithProviders(<NotificationChannelOverview />)
      await userEvent.click(screen.getByRole('button', { name: 'Add webhook' }))

      expect(await screen.findByText('New webhook')).toBeInTheDocument()
    })

    it('should open the webhook in the edit form', async () => {
      mockUseAlertReceivers.mockReturnValue({ data: [webhookReceiver], isLoading: false })

      const { userEvent } = renderWithProviders(<NotificationChannelOverview />)
      await userEvent.click(screen.getByRole('button', { name: 'Edit Incident webhook' }))

      expect(await screen.findByText('Edit webhook')).toBeInTheDocument()
      expect(screen.getByLabelText('Display name')).toHaveValue('Incident webhook')
    })

    it('should delete a webhook after confirmation', async () => {
      mockUseAlertReceivers.mockReturnValue({ data: [webhookReceiver], isLoading: false })

      const { userEvent } = renderWithProviders(<NotificationChannelOverview />)
      await userEvent.click(screen.getByRole('button', { name: 'Delete Incident webhook' }))

      expect(await screen.findByText('Confirm delete alert receiver')).toBeInTheDocument()
      expect(mockDeleteAlertReceiver).not.toHaveBeenCalled()

      await userEvent.type(screen.getByRole('textbox'), 'delete')
      await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

      expect(mockDeleteAlertReceiver).toHaveBeenCalledWith({ alertReceiverId: 'webhook-1' })
    })
  })
})
