import { type ReactElement, type ReactNode, useState } from 'react'
import { type VariableResponse } from '@qovery/domains/variables/data-access'
import { act, renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { type UseCreateVariableProps } from '../hooks/use-create-variable/use-create-variable'
import { CreateUpdateVariableModal, VariableFormModal } from './create-update-variable-modal'

const mockOpenModal = jest.fn()
const mockEnableAlertClickOutside = jest.fn()
const mockUseCreateVariable = jest.fn()

jest.mock('@qovery/shared/ui', () => {
  const actual = jest.requireActual('@qovery/shared/ui')

  return {
    ...actual,
    useModal: () => ({
      enableAlertClickOutside: mockEnableAlertClickOutside,
      openModal: mockOpenModal,
    }),
  }
})

const mockDropdownVariableProps = jest.fn()

jest.mock('../dropdown-variable/dropdown-variable', () => ({
  __esModule: true,
  default: (props: { children: ReactNode }) => {
    mockDropdownVariableProps(props)
    return props.children
  },
}))

jest.mock('./variable-value-editor-modal/variable-value-editor-modal', () => ({
  VariableValueEditorModal: ({ open }: { open: boolean }) =>
    open ? <div data-testid="mock-value-editor-modal" /> : null,
}))

jest.mock('../hooks/use-create-variable/use-create-variable', () => ({
  useCreateVariable: (props: unknown) => {
    mockUseCreateVariable(props)
    return { mutateAsync: jest.fn() }
  },
}))

jest.mock('../hooks/use-create-variable-alias/use-create-variable-alias', () => ({
  useCreateVariableAlias: () => ({
    mutateAsync: jest.fn(),
  }),
}))

jest.mock('../hooks/use-create-variable-override/use-create-variable-override', () => ({
  useCreateVariableOverride: () => ({
    mutateAsync: jest.fn(),
  }),
}))

jest.mock('../hooks/use-edit-variable/use-edit-variable', () => ({
  useEditVariable: () => ({
    mutateAsync: mockEditVariable,
  }),
}))

const closeModal = jest.fn()
const mockEditVariable = jest.fn()

const baseProps = {
  closeModal,
  scope: 'APPLICATION' as const,
  projectId: 'project-id',
  environmentId: 'environment-id',
  serviceId: 'service-id',
}

const baseVariable = {
  id: 'variable-id',
  created_at: '2024-04-10T09:56:19.908145Z',
  updated_at: '2024-04-10T09:56:19.908145Z',
  key: 'MY_VARIABLE',
  value: 'initial value',
  mount_path: null,
  scope: 'APPLICATION',
  overridden_variable: null,
  aliased_variable: null,
  variable_type: 'VALUE',
  variable_kind: 'Public',
  service_id: 'service-id',
  service_name: 'service-name',
  service_type: 'APPLICATION',
  owned_by: 'QOVERY',
  is_secret: false,
} as VariableResponse

describe('CreateUpdateVariableModal', () => {
  beforeEach(() => {
    closeModal.mockReset()
    mockOpenModal.mockReset()
    mockEnableAlertClickOutside.mockReset()
    mockUseCreateVariable.mockReset()
    mockEditVariable.mockReset()
  })

  it('should render the open editor button when the value field is available', () => {
    renderWithProviders(<CreateUpdateVariableModal {...baseProps} mode="CREATE" type="VALUE" />)

    expect(screen.getByRole('button', { name: /open editor/i })).toBeInTheDocument()
  })

  it('should render the description field as a single-line input', () => {
    renderWithProviders(<CreateUpdateVariableModal {...baseProps} mode="CREATE" type="VALUE" />)

    const descriptionField = screen.getByLabelText('Description (optional)')

    expect(descriptionField).toBeInstanceOf(HTMLInputElement)
    expect(descriptionField).not.toBeInstanceOf(HTMLTextAreaElement)
  })

  it('should render secret creation without the secret toggle and with hidden value control', () => {
    renderWithProviders(<CreateUpdateVariableModal {...baseProps} mode="CREATE" type="VALUE" isSecret />)

    expect(screen.getByText('New secret')).toBeInTheDocument()
    expect(screen.queryByText('Secret variable')).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /show value/i })).toBeInTheDocument()
  })

  it('should default to value format and show file inputs when selecting as file', async () => {
    const { userEvent } = renderWithProviders(<CreateUpdateVariableModal {...baseProps} mode="CREATE" type="VALUE" />)

    expect(screen.getByRole('radio', { name: /value/i })).toHaveAttribute('data-state', 'on')
    expect(screen.queryByLabelText('Path')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('radio', { name: /as file/i }))

    const pathField = screen.getByLabelText('Path')

    expect(screen.getByText('New variable file')).toBeInTheDocument()
    expect(pathField).not.toHaveAttribute('placeholder')
    expect(pathField).toHaveValue('')
    expect(screen.getByText('Variable interpolation')).toBeInTheDocument()

    await userEvent.click(pathField)

    expect(pathField).toHaveValue('/')
  })

  it('should render secret file edit with hidden value control', async () => {
    const { userEvent } = renderWithProviders(
      <CreateUpdateVariableModal
        {...baseProps}
        mode="UPDATE"
        type="FILE"
        variable={{
          ...baseVariable,
          value: '',
          mount_path: '/vault/secrets/my-secret',
          variable_type: 'FILE',
          variable_kind: 'Private',
          is_secret: true,
        }}
      />
    )

    const valueField = screen.getByLabelText('Value')

    expect(screen.getByText('Edit secret file')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /show value/i })).toBeInTheDocument()
    expect(valueField).toHaveClass('[-webkit-text-security:disc]')

    await userEvent.click(screen.getByRole('checkbox', { name: /show value/i }))

    expect(valueField).not.toHaveClass('[-webkit-text-security:disc]')
  })

  it('should submit a secret created as a file with the selected format', async () => {
    const onSubmit = jest.fn()
    const { userEvent } = renderWithProviders(
      <VariableFormModal {...baseProps} mode="CREATE" type="VALUE" isSecret onSubmit={onSubmit} />
    )

    await userEvent.click(screen.getByRole('radio', { name: /as file/i }))
    await userEvent.type(screen.getByLabelText('Variable'), 'MY_SECRET')
    await userEvent.click(screen.getByLabelText('Path'))
    await userEvent.type(screen.getByLabelText('Path'), 'vault/secrets/my-secret')
    await userEvent.type(screen.getByLabelText('Value'), 'secret-value')
    await userEvent.click(screen.getByRole('button', { name: /confirm/i }))

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          key: 'MY_SECRET',
          value: 'secret-value',
          scope: 'ENVIRONMENT',
          isSecret: true,
          isFile: true,
          mountPath: '/vault/secrets/my-secret',
        })
      )
    })
  })

  it.each(['TOKEN', 'TOKEN '])('should reject a key that already exists in the list as "%s"', async (existingKey) => {
    const onSubmit = jest.fn()
    const { userEvent } = renderWithProviders(
      <VariableFormModal {...baseProps} mode="CREATE" type="VALUE" existingKeys={[existingKey]} onSubmit={onSubmit} />
    )

    await userEvent.type(screen.getByLabelText('Variable'), 'TOKEN')
    expect(await screen.findByText('This variable already exists.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /confirm/i }))
    expect(onSubmit).not.toHaveBeenCalled()

    await userEvent.type(screen.getByLabelText('Variable'), '_2')
    await waitFor(() => expect(screen.queryByText('This variable already exists.')).not.toBeInTheDocument())
    await userEvent.click(screen.getByRole('button', { name: /confirm/i }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ key: 'TOKEN_2' })))
  })

  it('should not render the open editor button for aliases', async () => {
    renderWithProviders(<CreateUpdateVariableModal {...baseProps} mode="CREATE" type="ALIAS" variable={baseVariable} />)

    expect(screen.queryByRole('button', { name: /open editor/i })).not.toBeInTheDocument()
    // Wait for the initial form validation to settle
    await waitFor(() => expect(screen.getByRole('button', { name: /confirm/i })).toBeEnabled())
  })

  it.each(['accounts.0.password', null, undefined])(
    'preserves the selector %s and manager when the generic editor changes a description',
    async (jsonTargetKey) => {
      const { userEvent } = renderWithProviders(
        <CreateUpdateVariableModal
          {...baseProps}
          mode="UPDATE"
          type="EXTERNAL_SECRET"
          variable={{
            ...baseVariable,
            variable_type: 'EXTERNAL_SECRET',
            value: 'production/config',
            secret_manager_access_id: 'manager-id',
            json_target_key: jsonTargetKey,
          }}
        />
      )
      await userEvent.type(screen.getByLabelText('Description (optional)'), 'Updated description')
      await userEvent.click(screen.getByRole('button', { name: /confirm/i }))
      await waitFor(() =>
        expect(mockEditVariable).toHaveBeenCalledWith({
          variableId: 'variable-id',
          variableEditRequest: expect.objectContaining({
            value: 'production/config',
            description: 'Updated description',
            secret_manager_access_id: 'manager-id',
            json_target_key: jsonTargetKey ?? null,
          }),
        })
      )
    }
  )

  it('should open the fullscreen editor modal when clicking the button', async () => {
    const { userEvent } = renderWithProviders(
      <CreateUpdateVariableModal {...baseProps} mode="UPDATE" type="VALUE" variable={baseVariable} />
    )

    await userEvent.click(screen.getByRole('button', { name: /open editor/i }))

    expect(screen.getByTestId('mock-value-editor-modal')).toBeInTheDocument()
  })
  it('should prefill an override with the given value and scope', async () => {
    const onSubmit = jest.fn()
    const { userEvent } = renderWithProviders(
      <VariableFormModal
        {...baseProps}
        mode="CREATE"
        type="OVERRIDE"
        variable={{ ...baseVariable, scope: 'PROJECT', value: 'parent value' }}
        defaultValue="typed value"
        defaultScope="APPLICATION"
        onSubmit={onSubmit}
      />
    )

    expect(screen.getByText('Create override variable')).toBeInTheDocument()
    expect(screen.getByLabelText('Value')).toHaveValue('typed value')

    await userEvent.click(screen.getByRole('button', { name: /confirm/i }))

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ value: 'typed value', scope: 'APPLICATION' }))
    })
  })

  it('should default an override to the scope right below its parent without a default scope', async () => {
    const onSubmit = jest.fn()
    const { userEvent } = renderWithProviders(
      <VariableFormModal
        {...baseProps}
        mode="CREATE"
        type="OVERRIDE"
        variable={{ ...baseVariable, scope: 'PROJECT', value: 'parent value' }}
        onSubmit={onSubmit}
      />
    )

    expect(screen.getByLabelText('Value')).toHaveValue('parent value')

    await userEvent.click(screen.getByRole('button', { name: /confirm/i }))

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ scope: 'ENVIRONMENT' }))
    })
  })

  it('should open the override modal when a creation conflict offers an override', () => {
    renderWithProviders(<CreateUpdateVariableModal {...baseProps} mode="CREATE" type="VALUE" />)

    const { onCreateOverride } = mockUseCreateVariable.mock.calls[0][0] as UseCreateVariableProps
    const parentVariable = { ...baseVariable, scope: 'ENVIRONMENT' } as VariableResponse
    onCreateOverride?.({
      parentVariable,
      variableRequest: {
        key: 'MY_VARIABLE',
        value: 'typed value',
        is_secret: false,
        variable_scope: 'APPLICATION',
        variable_parent_id: 'service-id',
      },
    })

    expect(mockEnableAlertClickOutside).toHaveBeenLastCalledWith(false)
    expect(mockOpenModal).toHaveBeenCalledTimes(1)
    const { content } = mockOpenModal.mock.calls[0][0] as { content: ReactElement }
    expect(content.props).toMatchObject({
      mode: 'CREATE',
      type: 'OVERRIDE',
      variable: parentVariable,
      defaultValue: 'typed value',
      defaultScope: 'APPLICATION',
      serviceId: 'service-id',
    })
  })

  it('should start the override form from the parent variable, not from the form it replaces', async () => {
    // Holds the modal content in state like ModalProvider does, so the swap happens at the same tree position
    let swapContent: (content: ReactElement) => void = () => undefined
    function ModalHost() {
      const [content, setContent] = useState<ReactElement>(
        <CreateUpdateVariableModal {...baseProps} mode="CREATE" type="VALUE" />
      )
      swapContent = setContent
      return <>{content}</>
    }
    const { userEvent } = renderWithProviders(<ModalHost />)

    // Fill the creation form as a file, so stale state would leak into the override form if it were reused
    await userEvent.click(screen.getByRole('radio', { name: /as file/i }))
    await userEvent.type(screen.getByLabelText('Variable'), 'MY_VARIABLE')
    await userEvent.click(screen.getByLabelText('Path'))
    await userEvent.type(screen.getByLabelText('Path'), 'typed/path')
    await userEvent.click(screen.getByRole('switch'))

    const { onCreateOverride } = mockUseCreateVariable.mock.calls[0][0] as UseCreateVariableProps
    const parentVariable = { ...baseVariable, scope: 'ENVIRONMENT' } as VariableResponse
    onCreateOverride?.({
      parentVariable,
      variableRequest: {
        key: 'MY_VARIABLE',
        value: 'typed value',
        is_secret: false,
        variable_scope: 'APPLICATION',
        variable_parent_id: 'service-id',
      },
    })
    const { content } = mockOpenModal.mock.calls[0][0] as { content: ReactElement }

    expect(content.key).toBe(`override-${parentVariable.id}`)

    act(() => swapContent(content))

    expect(screen.getByText('Create override variable')).toBeInTheDocument()
    expect(screen.queryByLabelText('Path')).not.toBeInTheDocument()
    expect(screen.queryByText('Variable interpolation')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Value')).toHaveValue('typed value')
  })

  it('should list the service variables in the value field wand', () => {
    renderWithProviders(<CreateUpdateVariableModal {...baseProps} mode="CREATE" type="VALUE" />)

    expect(mockDropdownVariableProps).toHaveBeenCalledWith(
      expect.objectContaining({ environmentId: 'environment-id', serviceId: 'service-id', scope: 'APPLICATION' })
    )
  })
})
