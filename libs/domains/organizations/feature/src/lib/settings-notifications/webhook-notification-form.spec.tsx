import { OrganizationWebhookEventEnum, OrganizationWebhookKindEnum } from 'qovery-typescript-axios'
import { createRef } from 'react'
import { webhookFactoryMock } from '@qovery/shared/factories'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import * as useCreateWebhookHook from '../hooks/use-create-webhook/use-create-webhook'
import * as useEditWebhookHook from '../hooks/use-edit-webhook/use-edit-webhook'
import { WEBHOOK_SECRET_UNCHANGED } from './notification-utils'
import { type WebhookFormHandle, type WebhookFormState, WebhookNotificationForm } from './webhook-notification-form'

const mockWebhook = webhookFactoryMock(1)[0]
const mockWebhookWithSecret = { ...mockWebhook, target_secret_set: true }

const useEditWebhookSpy = jest.spyOn(useEditWebhookHook, 'useEditWebhook') as jest.Mock
const useCreateWebhookSpy = jest.spyOn(useCreateWebhookHook, 'useCreateWebhook') as jest.Mock

function renderForm({
  editWebhook,
  onClose = jest.fn(),
  onStateChange = jest.fn(),
}: {
  editWebhook?: typeof mockWebhook
  onClose?: () => void
  onStateChange?: (state: WebhookFormState) => void
}) {
  const ref = createRef<WebhookFormHandle>()
  const result = renderWithProviders(
    <WebhookNotificationForm
      ref={ref}
      organizationId="org-123"
      editWebhook={editWebhook}
      onClose={onClose}
      onStateChange={onStateChange}
    />
  )
  return { ...result, ref }
}

describe('WebhookNotificationForm', () => {
  let createWebhookMock: jest.Mock
  let editWebhookMock: jest.Mock

  beforeEach(() => {
    createWebhookMock = jest.fn().mockResolvedValue(undefined)
    editWebhookMock = jest.fn().mockResolvedValue(undefined)
    useEditWebhookSpy.mockReturnValue({
      mutateAsync: editWebhookMock,
      isLoading: false,
    })
    useCreateWebhookSpy.mockReturnValue({
      mutateAsync: createWebhookMock,
      isLoading: false,
    })
  })

  it('should render URL, Kind, and Secret fields when creating', () => {
    renderForm({})

    expect(screen.getByLabelText('URL')).toBeInTheDocument()
    expect(screen.getByLabelText('Kind')).toBeInTheDocument()
    expect(screen.getByLabelText('Secret')).toBeInTheDocument()
  })

  it('should show password-type input for secret field', () => {
    renderForm({})

    expect(screen.getByLabelText('Secret')).toHaveAttribute('type', 'password')
  })

  describe('secret handling on create', () => {
    it('should send secret when provided on create', async () => {
      const onClose = jest.fn()
      const { ref, userEvent } = renderForm({ onClose })

      await userEvent.type(screen.getByLabelText('URL'), 'https://example.com')

      await userEvent.type(screen.getByLabelText('Secret'), 'my-secret')

      await ref.current!.submit('Test webhook')

      expect(createWebhookMock).toHaveBeenCalledWith({
        organizationId: 'org-123',
        webhookRequest: expect.objectContaining({
          target_secret: 'my-secret',
        }),
      })
    })

    it('should send undefined secret when not provided on create', async () => {
      const onClose = jest.fn()
      const { ref, userEvent } = renderForm({ onClose })

      await userEvent.type(screen.getByLabelText('URL'), 'https://example.com')

      await ref.current!.submit('Test webhook')

      expect(createWebhookMock).toHaveBeenCalledWith({
        organizationId: 'org-123',
        webhookRequest: expect.objectContaining({
          target_secret: undefined,
        }),
      })
    })

    it('should trim URL on submit', async () => {
      const { ref, userEvent } = renderForm({})

      await userEvent.type(screen.getByLabelText('URL'), '  https://example.com  ')

      await ref.current!.submit('Test')

      expect(createWebhookMock).toHaveBeenCalledWith({
        organizationId: 'org-123',
        webhookRequest: expect.objectContaining({
          target_url: 'https://example.com',
        }),
      })
    })
  })

  describe('secret handling on edit', () => {
    it('should show hint about keeping existing secret when editing webhook with secret', () => {
      renderForm({ editWebhook: mockWebhookWithSecret })

      expect(screen.getByText('Leave empty to keep the existing secret. Fill to replace it.')).toBeInTheDocument()
    })

    it('should send UNCHANGED sentinel when editing webhook with secret and secret left empty', async () => {
      const { ref } = renderForm({ editWebhook: mockWebhookWithSecret })

      await ref.current!.submit('Updated webhook')

      expect(editWebhookMock).toHaveBeenCalledWith({
        organizationId: 'org-123',
        webhookId: mockWebhookWithSecret.id,
        webhookRequest: expect.objectContaining({
          target_secret: WEBHOOK_SECRET_UNCHANGED,
        }),
      })
    })

    it('should send new secret when user provides one while editing', async () => {
      const { ref, userEvent } = renderForm({ editWebhook: mockWebhookWithSecret })

      await userEvent.type(screen.getByLabelText('Secret'), 'new-secret')

      await ref.current!.submit('Updated webhook')

      expect(editWebhookMock).toHaveBeenCalledWith({
        organizationId: 'org-123',
        webhookId: mockWebhookWithSecret.id,
        webhookRequest: expect.objectContaining({
          target_secret: 'new-secret',
        }),
      })
    })

    it('should send undefined secret when editing webhook without existing secret', async () => {
      const { ref } = renderForm({ editWebhook: mockWebhook })

      await ref.current!.submit('Updated webhook')

      expect(editWebhookMock).toHaveBeenCalledWith({
        organizationId: 'org-123',
        webhookId: mockWebhook.id,
        webhookRequest: expect.objectContaining({
          target_secret: undefined,
        }),
      })
    })

    it('should prompt secret re-entry when URL changes on webhook with existing secret', async () => {
      const { userEvent } = renderForm({ editWebhook: mockWebhookWithSecret })

      const urlInput = screen.getByLabelText('URL')
      await userEvent.clear(urlInput)
      await userEvent.type(urlInput, 'https://new-url.com')

      expect(screen.getByText('URL or kind changed — please re-enter the secret.')).toBeInTheDocument()
    })

    it('should block submission when URL changed and secret not re-entered', async () => {
      const { ref, userEvent } = renderForm({ editWebhook: mockWebhookWithSecret })

      const urlInput = screen.getByLabelText('URL')
      await userEvent.clear(urlInput)
      await userEvent.type(urlInput, 'https://new-url.com')

      await ref.current!.submit('Updated webhook')

      expect(editWebhookMock).not.toHaveBeenCalled()
    })

    it('should allow submission when URL changed and secret is re-entered', async () => {
      const { ref, userEvent } = renderForm({ editWebhook: mockWebhookWithSecret })

      const urlInput = screen.getByLabelText('URL')
      await userEvent.clear(urlInput)
      await userEvent.type(urlInput, 'https://new-url.com')

      const secretInput = screen.getByLabelText('Secret')
      await userEvent.type(secretInput, 'new-secret')

      await ref.current!.submit('Updated webhook')

      expect(editWebhookMock).toHaveBeenCalledWith({
        organizationId: 'org-123',
        webhookId: mockWebhookWithSecret.id,
        webhookRequest: expect.objectContaining({
          target_secret: 'new-secret',
        }),
      })
    })
  })

  describe('events', () => {
    it('should default to failure event checked when creating', () => {
      renderForm({})

      const failureCheckbox = screen.getByRole('checkbox', { name: /on failure/i })
      expect(failureCheckbox).toBeChecked()
    })

    it('should populate events from existing webhook when editing', () => {
      const webhook = {
        ...mockWebhook,
        events: [OrganizationWebhookEventEnum.STARTED, OrganizationWebhookEventEnum.FAILURE],
      }
      renderForm({ editWebhook: webhook })

      expect(screen.getByRole('checkbox', { name: /on start/i })).toBeChecked()
      expect(screen.getByRole('checkbox', { name: /on failure/i })).toBeChecked()
      expect(screen.getByRole('checkbox', { name: /on cancelled/i })).not.toBeChecked()
      expect(screen.getByRole('checkbox', { name: /on success/i })).not.toBeChecked()
    })
  })
})
