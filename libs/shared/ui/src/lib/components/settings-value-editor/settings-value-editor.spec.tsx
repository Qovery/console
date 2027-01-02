import { useRef, useState } from 'react'
import { act, renderWithProviders, screen, waitFor, within } from '@qovery/shared/util-tests'
import { type EditorMode } from './editor-mode'
import { OpenEditorButton } from './open-editor-button'
import { SettingsValueEditor, type SettingsValueEditorProps } from './settings-value-editor'

const mockEditorCalls: { method: string; args: unknown[] }[] = []
const mockMarkers: { current: { startLineNumber: number; message: string; severity: number }[] } = { current: [] }

jest.mock('@monaco-editor/react', () => {
  const { useEffect, useRef } = jest.requireActual('react')
  return {
    Editor: (props: {
      value?: string
      onChange?: (value: string) => void
      onMount?: (editor: unknown, monaco: unknown) => void
      options?: { ariaLabel?: string; readOnly?: boolean }
    }) => {
      const domRef = useRef(null)
      const textareaRef = useRef(null)
      useEffect(() => {
        const record =
          (method: string) =>
          (...args: unknown[]) =>
            mockEditorCalls.push({ method, args })
        const editor = {
          focus: () => {
            record('focus')()
            textareaRef.current?.focus()
          },
          getModel: () => ({ getLineCount: () => 100, getLineMaxColumn: () => 10 }),
          getDomNode: () => domRef.current,
          revealLineInCenter: record('revealLineInCenter'),
          setPosition: record('setPosition'),
        }
        const monaco = {
          editor: {
            setModelMarkers: (_model: unknown, _owner: string, markers: typeof mockMarkers.current) => {
              mockMarkers.current = markers
            },
          },
          MarkerSeverity: { Error: 8 },
        }
        props.onMount?.(editor, monaco)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])
      return (
        <div ref={domRef} data-testid="monaco-dom">
          <textarea
            ref={textareaRef}
            aria-label={props.options?.ariaLabel}
            readOnly={props.options?.readOnly}
            value={props.value}
            onChange={(event) => props.onChange?.(event.target.value)}
          />
        </div>
      )
    },
  }
})

const fakeMode: EditorMode<string> = {
  language: 'plaintext',
  initialText: (value) => value,
  validate: (text) => {
    const lines = text.split('\n')
    const errors = lines.flatMap((line, index) =>
      line.startsWith('bad') ? [{ line: index + 1, message: `"${line}" is not allowed` }] : []
    )
    return {
      errors,
      status: errors.length > 0 ? `${errors.length} errors to fix` : `${lines.length} lines`,
    }
  },
  toValue: (text) => text.trim(),
  isSame: (a, b) => a === b,
}

const renderEditor = (props: Partial<SettingsValueEditorProps<string>> = {}) => {
  const onOpenChange = jest.fn()
  const onConfirm = jest.fn()
  const result = renderWithProviders(
    <SettingsValueEditor
      open={true}
      onOpenChange={onOpenChange}
      onConfirm={onConfirm}
      title="CoreDNS extra config"
      description="Lines added to the Corefile."
      settingKey="dns.coredns.extra_config"
      value="one"
      mode={fakeMode}
      {...props}
    />
  )
  return { ...result, onOpenChange, onConfirm }
}

const editorTextbox = () => screen.getByRole('textbox', { name: 'CoreDNS extra config' })

// Radix attaches its outside-pointer listener, and dismisses after a click, on the next tick
const nextTick = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)))

describe('SettingsValueEditor', () => {
  beforeEach(() => {
    mockEditorCalls.length = 0
    mockMarkers.current = []
  })

  it('should show the label, what to type and the key, and focus the editor', async () => {
    renderEditor()

    const dialog = await screen.findByRole('dialog', { name: 'CoreDNS extra config' })

    expect(dialog).toHaveAccessibleDescription('Lines added to the Corefile.')
    expect(within(dialog).getByRole('heading', { name: 'CoreDNS extra config' })).toBeInTheDocument()
    expect(within(dialog).getAllByText('Lines added to the Corefile.')).toHaveLength(2)
    expect(within(dialog).getByText('dns.coredns.extra_config')).toBeInTheDocument()
    expect(editorTextbox()).toHaveValue('one')
    expect(editorTextbox()).toHaveFocus()
  })

  it('should update the status while typing and announce it after a pause', async () => {
    const { userEvent } = renderEditor()

    expect(screen.getByText('1 lines', { selector: 'p:not([role])' })).toHaveClass('text-neutral-subtle')

    await userEvent.type(editorTextbox(), '{Enter}two')

    expect(screen.getByText('2 lines', { selector: 'p:not([role])' })).not.toHaveClass('text-negative')
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('2 lines'), { timeout: 2000 })
  })

  it('should list 3 errors and how many more, mark them in the editor and disable Confirm', async () => {
    renderEditor({ value: 'bad1\nok\nbad3\nbad4\nbad5\nbad6' })

    const list = await screen.findByRole('list')
    const items = within(list).getAllByRole('listitem')

    expect(items).toHaveLength(4)
    expect(within(list).getByRole('button', { name: 'Line 1' })).toBeInTheDocument()
    expect(within(list).getByRole('button', { name: 'Line 3' })).toBeInTheDocument()
    expect(within(list).getByRole('button', { name: 'Line 4' })).toBeInTheDocument()
    expect(within(list).getByText('"bad1" is not allowed')).toHaveClass('text-negative')
    expect(items[3]).toHaveTextContent('and 2 more to fix')
    expect(screen.getByText('5 errors to fix', { selector: 'p:not([role])' })).toHaveClass('text-negative')
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
    expect(mockMarkers.current.map(({ startLineNumber }) => startLineNumber)).toEqual([1, 3, 4, 5, 6])
    expect(mockMarkers.current[0]).toMatchObject({ message: '"bad1" is not allowed', severity: 8 })
  })

  it('should clear the errors and enable Confirm once the text is fixed', async () => {
    const { userEvent } = renderEditor({ value: 'bad' })
    expect(await screen.findByRole('button', { name: 'Confirm' })).toBeDisabled()

    await userEvent.clear(editorTextbox())
    await userEvent.type(editorTextbox(), 'good')

    expect(screen.queryByRole('list')).not.toBeInTheDocument()
    expect(mockMarkers.current).toEqual([])
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled()
  })

  it('should move the cursor to the line of a listed error', async () => {
    const { userEvent } = renderEditor({ value: 'ok\nbad2' })

    await userEvent.click(await screen.findByRole('button', { name: 'Line 2' }))

    expect(mockEditorCalls).toContainEqual({ method: 'revealLineInCenter', args: [2] })
    expect(mockEditorCalls).toContainEqual({ method: 'setPosition', args: [{ lineNumber: 2, column: 1 }] })
    expect(mockEditorCalls[mockEditorCalls.length - 1].method).toBe('focus')
  })

  it.each([
    [0, 1],
    [250, 100],
  ])('should keep a listed error on line %i inside the text, at line %i', async (line, lineNumber) => {
    const outOfRangeMode: EditorMode<string> = {
      ...fakeMode,
      validate: () => ({ errors: [{ line, message: 'out of range' }], status: '1 error to fix' }),
    }
    const { userEvent } = renderEditor({ mode: outOfRangeMode })

    await userEvent.click(await screen.findByRole('button', { name: `Line ${line}` }))

    expect(mockEditorCalls).toContainEqual({ method: 'revealLineInCenter', args: [lineNumber] })
    expect(mockEditorCalls).toContainEqual({ method: 'setPosition', args: [{ lineNumber, column: 1 }] })
    expect(mockMarkers.current[0]).toMatchObject({ startLineNumber: lineNumber, endLineNumber: lineNumber })
  })

  it('should give the whole text of a long error on hover', async () => {
    const message = `"bad ${'x'.repeat(300)}" is not allowed`
    renderEditor({ value: `bad ${'x'.repeat(300)}` })

    const shown = await screen.findByText(message)

    expect(shown).toHaveClass('truncate')
    expect(shown).toHaveAttribute('title', message)
  })

  it('should keep the errors from adding a scrollbar to the dialog', async () => {
    renderEditor({ value: Array.from({ length: 40 }, (_, index) => `bad${index}`).join('\n') })

    const list = await screen.findByRole('list')
    const body = screen.getByTestId('settings-value-editor-body')

    expect(within(list).getAllByRole('listitem')).toHaveLength(4)
    within(list)
      .getAllByText(/is not allowed/)
      .forEach((message) => expect(message).toHaveClass('truncate'))
    expect(screen.getByTestId('settings-value-editor-box')).toHaveClass('min-h-0', 'flex-1')
    expect(body).toHaveClass('flex', 'h-full', 'flex-col')
    expect(body).not.toHaveClass('overflow-auto')
  })

  it('should give the edited value on Confirm and close', async () => {
    const { userEvent, onConfirm, onOpenChange } = renderEditor()

    await userEvent.type(editorTextbox(), ' two ')
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    expect(onConfirm).toHaveBeenCalledWith('one two')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it.each([
    ['untouched', ''],
    ['the same value once converted', '   '],
  ])('should close without a value on Confirm when the text is %s', async (_, typed) => {
    const { userEvent, onConfirm, onOpenChange } = renderEditor()

    if (typed) await userEvent.type(editorTextbox(), typed)
    await userEvent.click(await screen.findByRole('button', { name: 'Confirm' }))

    expect(onConfirm).not.toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  const closeWays: [string, (userEvent: ReturnType<typeof renderEditor>['userEvent']) => Promise<void>][] = [
    ['Cancel', (userEvent) => userEvent.click(screen.getByRole('button', { name: 'Cancel' }))],
    [
      'the close cross',
      (userEvent) => userEvent.click(screen.getByRole('button', { name: 'Close fullscreen editor' })),
    ],
    ['Escape', (userEvent) => userEvent.keyboard('{Escape}')],
  ]

  it.each(closeWays)('should close directly with %s when nothing changed', async (_, close) => {
    const { userEvent, onOpenChange } = renderEditor()
    await screen.findByRole('dialog')

    await close(userEvent)

    expect(screen.queryByRole('dialog', { name: 'Discard your edits?' })).not.toBeInTheDocument()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it.each(closeWays)('should ask before discarding edits with %s', async (_, close) => {
    const { userEvent, onOpenChange, onConfirm } = renderEditor()
    await userEvent.type(editorTextbox(), ' two')

    await close(userEvent)
    const prompt = await screen.findByRole('dialog', { name: 'Discard your edits?' })

    expect(onOpenChange).not.toHaveBeenCalled()
    await userEvent.click(within(prompt).getByRole('button', { name: 'Keep editing' }))
    expect(screen.queryByRole('dialog', { name: 'Discard your edits?' })).not.toBeInTheDocument()
    expect(editorTextbox()).toHaveValue('one two')
    expect(onOpenChange).not.toHaveBeenCalled()

    await close(userEvent)
    await userEvent.click(
      within(await screen.findByRole('dialog', { name: 'Discard your edits?' })).getByRole('button', {
        name: 'Discard',
      })
    )
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it.each(closeWays)('should close directly with %s when the edit gives the same value', async (_, close) => {
    const { userEvent, onOpenChange } = renderEditor()
    await userEvent.type(editorTextbox(), '   ')

    await close(userEvent)

    expect(screen.queryByRole('dialog', { name: 'Discard your edits?' })).not.toBeInTheDocument()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it.each(closeWays)(
    'should ask before discarding edits with %s when the value drops the lines with errors',
    async (_, close) => {
      const droppingMode: EditorMode<string> = {
        ...fakeMode,
        toValue: (text) =>
          text
            .split('\n')
            .filter((line) => !line.startsWith('bad'))
            .join('\n'),
      }
      const { userEvent, onOpenChange } = renderEditor({ mode: droppingMode })
      await userEvent.type(editorTextbox(), '{Enter}bad')

      await close(userEvent)

      expect(await screen.findByRole('dialog', { name: 'Discard your edits?' })).toBeInTheDocument()
      expect(onOpenChange).not.toHaveBeenCalled()
    }
  )

  it('should keep editing when Escape closes the discard prompt', async () => {
    const { userEvent, onOpenChange } = renderEditor()
    await userEvent.type(editorTextbox(), ' two')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await screen.findByRole('dialog', { name: 'Discard your edits?' })

    await userEvent.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Discard your edits?' })).not.toBeInTheDocument())
    expect(screen.getByRole('dialog', { name: 'CoreDNS extra config' })).toBeInTheDocument()
    expect(editorTextbox()).toHaveValue('one two')
    expect(onOpenChange).not.toHaveBeenCalled()
    await waitFor(() => expect(editorTextbox()).toHaveFocus())
  })

  it('should put the focus back in the editor on Keep editing', async () => {
    const { userEvent } = renderEditor()
    await userEvent.type(editorTextbox(), ' two')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    await userEvent.click(await screen.findByRole('button', { name: 'Keep editing' }))

    await waitFor(() => expect(editorTextbox()).toHaveFocus())
  })

  it.each(['suggest-widget', 'find-widget', 'parameter-hints-widget'])(
    'should keep the dialog open on Escape while the Monaco %s is visible',
    async (widget) => {
      const { userEvent, onOpenChange } = renderEditor()
      const widgetNode = document.createElement('div')
      widgetNode.className = `editor-widget ${widget} visible`
      ;(await screen.findByTestId('monaco-dom')).appendChild(widgetNode)

      await userEvent.keyboard('{Escape}')

      expect(onOpenChange).not.toHaveBeenCalled()
      expect(screen.queryByRole('dialog', { name: 'Discard your edits?' })).not.toBeInTheDocument()
      expect(screen.getByRole('dialog', { name: 'CoreDNS extra config' })).toBeInTheDocument()
    }
  )

  it('should close on Escape once the Monaco widget is hidden', async () => {
    const { userEvent, onOpenChange } = renderEditor()
    const widgetNode = document.createElement('div')
    widgetNode.className = 'editor-widget suggest-widget'
    ;(await screen.findByTestId('monaco-dom')).appendChild(widgetNode)

    await userEvent.keyboard('{Escape}')

    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('should never close on a click outside', async () => {
    const { baseElement, userEvent, onOpenChange } = renderEditor()
    await screen.findByRole('dialog')
    await nextTick()

    await userEvent.click(baseElement.querySelector('.bg-background-overlay') as Element)
    await nextTick()

    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('should show a read-only editor with Close and no Confirm in View mode', async () => {
    const { userEvent, onOpenChange } = renderEditor({ readOnly: true, value: 'bad1\nbad2' })

    expect(await screen.findByRole('button', { name: 'Close' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
    expect(mockMarkers.current).toEqual([])
    expect(screen.queryByText('2 errors to fix')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(editorTextbox()).toHaveAttribute('readonly')

    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('should show the status of a valid value in View mode', async () => {
    renderEditor({ readOnly: true, value: 'one\ntwo' })

    expect(await screen.findByText('2 lines', { selector: 'p:not([role])' })).toHaveClass('text-neutral-subtle')
  })

  function Row() {
    const [open, setOpen] = useState(false)
    const [value, setValue] = useState('one')
    const triggerRef = useRef<HTMLButtonElement>(null)
    return (
      <>
        <OpenEditorButton key={value} ref={triggerRef} onClick={() => setOpen(true)} />
        <SettingsValueEditor
          open={open}
          onOpenChange={setOpen}
          onConfirm={setValue}
          title="CoreDNS extra config"
          description="Lines added to the Corefile."
          settingKey="dns.coredns.extra_config"
          value={value}
          mode={fakeMode}
          triggerRef={triggerRef}
        />
      </>
    )
  }

  it('should return the focus to the trigger after discarding edits', async () => {
    const { userEvent } = renderWithProviders(<Row />)
    const trigger = screen.getByRole('button', { name: 'Open editor' })

    await userEvent.click(trigger)
    await userEvent.type(editorTextbox(), ' two')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Discard' }))

    await waitFor(() => expect(trigger).toHaveFocus())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('should return the focus to the current trigger after Confirm, even a new element', async () => {
    const { userEvent } = renderWithProviders(<Row />)
    const firstTrigger = screen.getByRole('button', { name: 'Open editor' })

    await userEvent.click(firstTrigger)
    await userEvent.type(editorTextbox(), ' two')
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(screen.getByRole('button', { name: 'Open editor' })).toHaveFocus())
    expect(screen.getByRole('button', { name: 'Open editor' })).not.toBe(firstTrigger)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('should close cleanly when the trigger ref points to nothing', async () => {
    function RowWithoutTrigger() {
      const [open, setOpen] = useState(true)
      const emptyRef = useRef<HTMLButtonElement>(null)
      return (
        <SettingsValueEditor
          open={open}
          onOpenChange={setOpen}
          onConfirm={jest.fn()}
          title="CoreDNS extra config"
          description="Lines added to the Corefile."
          settingKey="dns.coredns.extra_config"
          value="one"
          mode={fakeMode}
          triggerRef={emptyRef}
        />
      )
    }
    const { userEvent } = renderWithProviders(<RowWithoutTrigger />)

    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    await nextTick()

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.body).toHaveFocus()
  })

  it('should open again with the current value and no leftover edits', async () => {
    const { userEvent, rerender } = renderEditor()
    await userEvent.type(editorTextbox(), ' draft')

    const props = {
      onOpenChange: jest.fn(),
      onConfirm: jest.fn(),
      title: 'CoreDNS extra config',
      description: 'Lines added to the Corefile.',
      settingKey: 'dns.coredns.extra_config',
      mode: fakeMode,
    }
    rerender(<SettingsValueEditor {...props} open={false} value="saved" />)
    rerender(<SettingsValueEditor {...props} open={true} value="saved" />)

    expect(await screen.findByRole('textbox', { name: 'CoreDNS extra config' })).toHaveValue('saved')
  })
})

describe('OpenEditorButton', () => {
  it('should be named Open editor, or View when read-only', () => {
    const { rerender } = renderWithProviders(<OpenEditorButton />)
    expect(screen.getByRole('button', { name: 'Open editor' })).toBeInTheDocument()

    rerender(<OpenEditorButton readOnly />)
    expect(screen.getByRole('button', { name: 'View' })).toBeInTheDocument()
  })

  it.each([false, true])('should keep the name its caller gives when read-only is %s', (readOnly) => {
    renderWithProviders(<OpenEditorButton readOnly={readOnly} aria-label="Edit CoreDNS extra config" />)

    expect(screen.getByRole('button', { name: 'Edit CoreDNS extra config' })).toBeInTheDocument()
  })
})
