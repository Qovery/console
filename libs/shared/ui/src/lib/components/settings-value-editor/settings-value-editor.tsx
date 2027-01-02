import { type OnMount } from '@monaco-editor/react'
import { type RefObject, useEffect, useMemo, useRef, useState } from 'react'
import { twMerge } from '@qovery/shared/util-js'
import { Button } from '../button/button'
import { CodeEditor } from '../code-editor/code-editor'
import { FullScreenEditorFrame } from '../full-screen-editor-frame/full-screen-editor-frame'
import { ModalAlert } from '../modal-alert/modal-alert'
import { type EditorError, type EditorMode, registerSettingsLanguages } from './editor-mode'

type MonacoEditor = Parameters<OnMount>[0]
type Monaco = Parameters<OnMount>[1]
type EditorModel = NonNullable<ReturnType<MonacoEditor['getModel']>>

const MARKER_OWNER = 'settings-value-editor'
const LISTED_ERRORS = 3
const STATUS_ANNOUNCE_DELAY_MS = 500
const OPEN_MONACO_WIDGET = '.suggest-widget.visible, .find-widget.visible, .parameter-hints-widget.visible'
const NO_ERRORS: EditorError[] = []

function clampToModel(line: number, model: EditorModel): number {
  return Math.min(Math.max(line, 1), model.getLineCount())
}

interface SettingsValueEditorBaseProps<TValue> {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  settingKey: string
  value: TValue
  mode: EditorMode<TValue>
  triggerRef?: RefObject<HTMLElement | null>
}

export type SettingsValueEditorProps<TValue> = SettingsValueEditorBaseProps<TValue> &
  ({ readOnly?: false; onConfirm: (value: TValue) => void } | { readOnly: true; onConfirm?: (value: TValue) => void })

export function SettingsValueEditor<TValue>({
  open,
  onOpenChange,
  title,
  description,
  settingKey,
  value,
  mode,
  readOnly = false,
  onConfirm,
  triggerRef,
}: SettingsValueEditorProps<TValue>) {
  const [openedText, setOpenedText] = useState(() => mode.initialText(value))
  const [text, setText] = useState(openedText)
  const [wasOpen, setWasOpen] = useState(open)
  const [editorApi, setEditorApi] = useState<{ editor: MonacoEditor; monaco: Monaco } | null>(null)
  const [isDiscardPromptOpen, setIsDiscardPromptOpen] = useState(false)
  const isDiscardingRef = useRef(false)

  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      const initialText = mode.initialText(value)
      setOpenedText(initialText)
      setText(initialText)
      setEditorApi(null)
      setIsDiscardPromptOpen(false)
    }
  }

  const validation = useMemo(() => mode.validate(text), [mode, text])
  const errors = readOnly ? NO_ERRORS : validation.errors
  const hasErrors = errors.length > 0
  // The text as opened is never normalised into a change; text with errors is always one, as toValue may drop what is wrong
  const isDirty = useMemo(
    () => !readOnly && text !== openedText && (validation.errors.length > 0 || !mode.isSame(mode.toValue(text), value)),
    [readOnly, text, openedText, validation, mode, value]
  )
  const status = readOnly && validation.errors.length > 0 ? '' : validation.status
  const [announcedStatus, setAnnouncedStatus] = useState(status)

  useEffect(() => {
    const timeout = setTimeout(() => setAnnouncedStatus(status), STATUS_ANNOUNCE_DELAY_MS)
    return () => clearTimeout(timeout)
  }, [status])

  useEffect(() => {
    const model = editorApi?.editor.getModel()
    if (!editorApi || !model) return

    editorApi.monaco.editor.setModelMarkers(
      model,
      MARKER_OWNER,
      errors.map(({ line, message }) => {
        const lineNumber = clampToModel(line, model)
        return {
          severity: editorApi.monaco.MarkerSeverity.Error,
          message,
          startLineNumber: lineNumber,
          startColumn: 1,
          endLineNumber: lineNumber,
          endColumn: model.getLineMaxColumn(lineNumber),
        }
      })
    )
  }, [editorApi, errors])

  const handleMount: OnMount = (editor, monaco) => {
    isDiscardingRef.current = false
    editor.focus()
    setEditorApi({ editor, monaco })
  }

  const goToLine = (line: number) => {
    const model = editorApi?.editor.getModel()
    if (!editorApi || !model) return
    const lineNumber = clampToModel(line, model)
    editorApi.editor.revealLineInCenter(lineNumber)
    editorApi.editor.setPosition({ lineNumber, column: 1 })
    editorApi.editor.focus()
  }

  const requestClose = () => {
    if (isDirty) {
      setIsDiscardPromptOpen(true)
    } else {
      onOpenChange(false)
    }
  }

  const discard = () => {
    isDiscardingRef.current = true
    onOpenChange(false)
  }

  const focusEditorToKeepEditing = (event: Event) => {
    if (isDiscardingRef.current || !editorApi) return
    event.preventDefault()
    editorApi.editor.focus()
  }

  const confirm = () => {
    if (isDirty) onConfirm?.(mode.toValue(text))
    onOpenChange(false)
  }

  const keepOpenWhileMonacoWidgetIsOpen = (event: KeyboardEvent) => {
    if (editorApi?.editor.getDomNode()?.querySelector(OPEN_MONACO_WIDGET)) event.preventDefault()
  }

  const focusTrigger = (event: Event) => {
    if (!triggerRef?.current) return
    event.preventDefault()
    triggerRef.current.focus()
  }

  return (
    <FullScreenEditorFrame
      open={open}
      onOpenChange={(nextOpen) => (nextOpen ? onOpenChange(true) : requestClose())}
      title={title}
      description={description}
      onEscapeKeyDown={keepOpenWhileMonacoWidgetIsOpen}
      onCloseAutoFocus={focusTrigger}
    >
      <div data-testid="settings-value-editor-body" className="flex h-full flex-col p-5">
        <div className="pr-10">
          <div aria-hidden="true">
            <h2 className="h4 max-w-sm truncate text-neutral">{title}</h2>
            <p className="mt-2 text-sm text-neutral-subtle">{description}</p>
          </div>
          <p className="mt-1 truncate font-code text-xs text-neutral-subtle">{settingKey}</p>
        </div>
        <div
          data-testid="settings-value-editor-box"
          className="mt-6 min-h-0 flex-1 overflow-hidden rounded-md border border-neutral"
        >
          <CodeEditor
            width="100%"
            height="100%"
            language={mode.language}
            value={text}
            onChange={(nextText) => setText(nextText ?? '')}
            readOnly={readOnly}
            beforeMount={registerSettingsLanguages}
            onMount={handleMount}
            options={{
              ariaLabel: title,
              automaticLayout: true,
              wordWrap: 'on',
              lineNumbers: 'on',
              scrollBeyondLastLine: false,
            }}
          />
        </div>
        {hasErrors && (
          <ul className="mt-3 flex flex-col gap-1 text-sm">
            {errors.slice(0, LISTED_ERRORS).map(({ line, message }, index) => (
              <li key={`${line}-${index}`} className="flex min-w-0 items-center gap-2">
                <Button type="button" variant="plain" color="brand" size="xs" onClick={() => goToLine(line)}>
                  Line {line}
                </Button>
                <span className="min-w-0 truncate text-negative" title={message}>
                  {message}
                </span>
              </li>
            ))}
            {errors.length > LISTED_ERRORS && (
              <li className="text-neutral-subtle">and {errors.length - LISTED_ERRORS} more to fix</li>
            )}
          </ul>
        )}
        <div className="mt-6 flex items-center justify-end gap-3">
          <p className={twMerge('mr-auto text-sm text-neutral-subtle', hasErrors && 'text-negative')}>{status}</p>
          <Button type="button" variant="plain" color="neutral" size="lg" onClick={requestClose}>
            {readOnly ? 'Close' : 'Cancel'}
          </Button>
          {!readOnly && (
            <Button type="button" color="brand" size="lg" disabled={hasErrors} onClick={confirm}>
              Confirm
            </Button>
          )}
        </div>
        <p role="status" className="sr-only">
          {announcedStatus}
        </p>
      </div>
      <ModalAlert
        isOpen={isDiscardPromptOpen}
        onOpenChange={setIsDiscardPromptOpen}
        onConfirm={discard}
        onCloseAutoFocus={focusEditorToKeepEditing}
        title="Discard your edits?"
        description="The value stays as it was before you opened the editor."
        cancelLabel="Keep editing"
        confirmLabel="Discard"
      />
    </FullScreenEditorFrame>
  )
}
