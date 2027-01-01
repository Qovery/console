import { useState } from 'react'
import { renderWithProviders, screen, within } from '@qovery/shared/util-tests'
import { VariableValueEditorModal, type VariableValueEditorModalProps } from './variable-value-editor-modal'

jest.mock('@qovery/shared/ui', () => {
  const actual = jest.requireActual('@qovery/shared/ui')

  return {
    ...actual,
    CodeEditor: ({
      value,
      onChange,
      height,
      language,
    }: {
      value?: string | null
      onChange?: (value: string) => void
      height?: string
      language?: string
    }) => (
      <textarea
        data-testid="mock-code-editor"
        data-height={height}
        data-language={language}
        value={value ?? ''}
        onChange={(event) => onChange?.(event.target.value)}
      />
    ),
  }
})

jest.mock('../../code-editor-variable/code-editor-variable', () => ({
  CodeEditorVariable: ({
    value,
    onChange,
    height,
    language,
    environmentId,
    serviceId,
    scope,
  }: {
    value?: string | null
    onChange: (value: string) => void
    height?: string
    language?: string
    environmentId?: string
    serviceId?: string
    scope?: string
  }) => (
    <textarea
      data-testid="mock-code-editor-variable"
      data-height={height}
      data-language={language}
      data-environment-id={environmentId}
      data-service-id={serviceId}
      data-scope={scope}
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}))

const baseProps: Omit<VariableValueEditorModalProps, 'open' | 'onOpenChange' | 'onSave'> = {
  value: 'first line\nsecond line',
  title: 'Value editor',
  description: 'Edit the value in a larger editor.',
  language: 'plaintext',
}

const variableContextProps = {
  language: 'yaml',
  environmentId: 'environment-id',
  serviceId: 'service-id',
  scope: 'APPLICATION' as const,
}

function ModalWithTrigger({ onSave }: { onSave: (value: string) => void }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open value editor
      </button>
      <VariableValueEditorModal {...baseProps} open={open} onOpenChange={setOpen} onSave={onSave} />
    </>
  )
}

describe('VariableValueEditorModal DOM and behaviour', () => {
  it('should render the open modal with the variable code editor', async () => {
    const { baseElement } = renderWithProviders(
      <VariableValueEditorModal
        {...baseProps}
        {...variableContextProps}
        open={true}
        onOpenChange={jest.fn()}
        onSave={jest.fn()}
      />
    )

    await screen.findByTestId('submit-button')

    expect(screen.getByTestId('mock-code-editor-variable')).toBeInTheDocument()
    expect(baseElement).toMatchSnapshot()
  })

  it('should render the open modal with the plain code editor', async () => {
    const { baseElement } = renderWithProviders(
      <VariableValueEditorModal {...baseProps} open={true} onOpenChange={jest.fn()} onSave={jest.fn()} />
    )

    await screen.findByTestId('submit-button')

    expect(screen.getByTestId('mock-code-editor')).toBeInTheDocument()
    expect(baseElement).toMatchSnapshot()
  })

  it.each([
    ['variable code editor', variableContextProps, 'mock-code-editor-variable'],
    ['plain code editor', {}, 'mock-code-editor'],
  ])('should save the edited value on Confirm with the %s', async (_, extraProps, editorTestId) => {
    const onSave = jest.fn()
    const onOpenChange = jest.fn()
    const { userEvent } = renderWithProviders(
      <VariableValueEditorModal
        {...baseProps}
        {...extraProps}
        open={true}
        onOpenChange={onOpenChange}
        onSave={onSave}
      />
    )

    await screen.findByTestId('submit-button')
    await userEvent.clear(screen.getByTestId(editorTestId))
    await userEvent.type(screen.getByTestId(editorTestId), 'updated value')
    await userEvent.click(
      within(screen.getByTestId('value-full-screen-editor')).getByRole('button', { name: 'Confirm' })
    )

    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onSave).toHaveBeenCalledWith('updated value')
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('should close without saving when pressing Escape, even with an edited value', async () => {
    const onSave = jest.fn()
    const onOpenChange = jest.fn()
    const { userEvent } = renderWithProviders(
      <VariableValueEditorModal {...baseProps} open={true} onOpenChange={onOpenChange} onSave={onSave} />
    )

    await screen.findByTestId('submit-button')
    await userEvent.type(screen.getByTestId('mock-code-editor'), ' edited')
    await userEvent.keyboard('{Escape}')

    expect(onSave).not.toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('should close without saving when clicking the close cross', async () => {
    const onSave = jest.fn()
    const onOpenChange = jest.fn()
    const { userEvent } = renderWithProviders(
      <VariableValueEditorModal {...baseProps} open={true} onOpenChange={onOpenChange} onSave={onSave} />
    )

    await screen.findByTestId('submit-button')
    await userEvent.click(screen.getByRole('button', { name: 'Close fullscreen editor' }))

    expect(onSave).not.toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('should focus the close cross on open, keep focus inside the modal and leave it on the page body once closed', async () => {
    const onSave = jest.fn()
    const { userEvent } = renderWithProviders(<ModalWithTrigger onSave={onSave} />)

    await userEvent.click(screen.getByRole('button', { name: 'Open value editor' }))
    const dialog = await screen.findByRole('dialog', { name: 'Value editor' })

    expect(screen.getByRole('button', { name: 'Close fullscreen editor' })).toHaveFocus()

    await userEvent.tab()
    expect(screen.getByTestId('mock-code-editor')).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Confirm' })).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Close fullscreen editor' })).toHaveFocus()

    await userEvent.keyboard('{Escape}')

    expect(dialog).not.toBeInTheDocument()
    expect(document.body).toHaveFocus()
    expect(onSave).not.toHaveBeenCalled()
  })
})
