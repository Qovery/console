import { useEffect, useId, useRef } from 'react'
import { match } from 'ts-pattern'
import { Badge, Button, InputTextSmall, InputToggle, SettingsCatalog } from '@qovery/shared/ui'
import { generateAdvancedSettingDocUrl } from '@qovery/shared/util-js'
import { type AdvancedSettingsPageRow } from './build-advanced-settings-page'
import { type FieldInput, decode } from './setting-codec'
import { type DraftAction, type DraftEntry, type RowState, draftsReducer, rowState } from './setting-drafts'
import { linesText, settingSummaryText, textLines } from './setting-value-text'

export interface SettingRowProps {
  row: AdvancedSettingsPageRow
  draft?: DraftEntry
  showKey?: boolean
  /** Topic name shown after the label, for a copy of the row outside its category. */
  topicName?: string
  dispatch: (action: DraftAction) => void
  announce: (message: string) => void
}

function describedBy(...ids: (string | false | undefined)[]): string | undefined {
  return ids.filter(Boolean).join(' ') || undefined
}

function RowBadge({ unsupported, badge }: { unsupported: boolean; badge: RowState['badge'] }) {
  return match({ unsupported, badge })
    .with({ unsupported: true }, () => (
      <Badge size="sm" variant="surface" color="neutral" className="font-medium">
        Not supported
      </Badge>
    ))
    .with({ badge: 'unsaved' }, () => (
      <Badge size="sm" variant="surface" color="yellow" className="font-medium">
        Unsaved
      </Badge>
    ))
    .with({ badge: 'customized' }, () => (
      <Badge size="sm" variant="surface" color="sky" className="font-medium">
        Customized
      </Badge>
    ))
    .otherwise(() => null)
}

interface SettingTextFieldProps {
  id: string
  name: string
  label: string
  text: string | null
  error?: string
  errorId: string
  emptyText: '' | null
  onChange: (text: string | null) => void
}

function SettingTextField({ id, name, label, text, error, errorId, emptyText, onChange }: SettingTextFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  // InputTextSmall takes no aria props, so they go on its native input
  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    if (error) {
      input.setAttribute('aria-invalid', 'true')
      input.setAttribute('aria-describedby', errorId)
    } else {
      input.removeAttribute('aria-invalid')
      input.removeAttribute('aria-describedby')
    }
  }, [error, errorId])

  return (
    <InputTextSmall
      ref={inputRef}
      id={id}
      name={name}
      label={label}
      value={text ?? ''}
      error={error}
      errorMessagePosition="none"
      onChange={(event) => onChange(event.currentTarget.value === '' ? emptyText : event.currentTarget.value)}
    />
  )
}

function MultiLineText({ lines }: { lines: string[] }) {
  return (
    <p className="flex min-h-9 items-center gap-2">
      <span className="min-w-0 truncate">{lines[0]}</span>
      <span className="shrink-0 text-neutral-subtle">{linesText(lines)}</span>
    </p>
  )
}

export function SettingRow({ row, draft, showKey = true, topicName, dispatch, announce }: SettingRowProps) {
  const fieldRef = useRef<HTMLDivElement>(null)
  const fieldId = useId()
  const errorId = useId()
  const lineId = useId()
  const labelId = useId()
  const unknownTextId = useId()

  const state = rowState(row, draft)
  const { definition } = row
  const controlName = topicName ? `${row.label}, in ${topicName}` : row.label
  const shared = {
    label: row.label,
    settingKey: showKey ? row.key : undefined,
    copyKeyLabel: topicName ? `Copy ${row.key}, in ${topicName}` : undefined,
    description: row.description,
    details: row.details,
    useCase: row.useCase,
    // The API can send an empty `docs_url`: it falls back like a missing one.
    docsUrl: row.docsUrl || generateAdvancedSettingDocUrl(row.key, 'cluster'),
    badge: (
      <>
        {topicName && (
          <span className="text-sm font-normal text-neutral-subtle">
            <span className="sr-only">, in </span>
            {topicName}
          </span>
        )}
        <RowBadge unsupported={row.unsupported} badge={state.badge} />
      </>
    ),
  }

  if (!row.editable || !definition) {
    return (
      <SettingsCatalog.Row
        {...shared}
        field={row.valueText}
        fieldNote={row.unsupported ? row.unsupportedReason : row.lockedReason}
      />
    )
  }

  const savedInput = decode(row.saved, definition)
  const input = draft?.input ?? savedInput
  // An empty field reads as the saved `""` when that is what is saved, so retyping it clears the draft.
  const emptyText = savedInput.type === 'text' && savedInput.text === '' ? '' : null
  const savedText = settingSummaryText(row.saved, definition)
  const defaultText = row.default.known ? settingSummaryText(row.default.value, definition) : undefined

  const focusField = () => fieldRef.current?.querySelector<HTMLElement>('button, input')?.focus()

  const edit = (next: FieldInput) => {
    const action: DraftAction = { type: 'edit', row, input: next }
    const isUnsaved = row.key in draftsReducer(draft ? { [row.key]: draft } : {}, action)
    dispatch(action)
    if (isUnsaved && !draft) announce(`${row.label}: unsaved change`)
    if (!isUnsaved && draft) announce(`${row.label}: back to ${savedText}`)
  }

  const undo = () => {
    dispatch({ type: 'undo', key: row.key })
    announce(`${row.label}: back to ${savedText}`)
    focusField()
  }

  const reset = () => {
    dispatch({ type: 'reset', row })
    announce(`${row.label}: reset to ${defaultText}, unsaved`)
    focusField()
  }

  const line = match(state.line)
    .with('was', () => ({ text: `Was: ${savedText}`, action: { name: 'Undo', onClick: undo } }))
    .with('default', () => ({
      text: `Default: ${defaultText}`,
      action: state.canReset ? { name: 'Reset', onClick: reset } : undefined,
    }))
    .with('new-clusters', () => ({ text: `Default for new clusters: ${defaultText}`, action: undefined }))
    .with(null, () => undefined)
    .exhaustive()

  // A one-line input would drop the line breaks of a Corefile or an NGINX snippet on the first keystroke.
  const multiLines = input.type === 'text' ? textLines(input.text) : undefined
  const field =
    input.type === 'toggle' ? (
      <div className="flex items-center gap-2">
        <InputToggle
          small
          value={input.on}
          onChange={(on) => edit({ type: 'toggle', on })}
          ariaLabel={controlName}
          ariaDescribedBy={describedBy(input.unknownText !== undefined && unknownTextId, state.error && errorId)}
          ariaInvalid={state.error ? true : undefined}
        />
        {input.unknownText !== undefined ? (
          <span id={unknownTextId} className="text-sm text-neutral">
            {input.unknownText}
          </span>
        ) : (
          <span className="text-sm text-neutral" aria-hidden="true">
            {input.on ? 'On' : 'Off'}
          </span>
        )}
      </div>
    ) : multiLines ? (
      <MultiLineText lines={multiLines} />
    ) : (
      <SettingTextField
        id={fieldId}
        name={row.key}
        label={controlName}
        text={input.text}
        error={state.error}
        errorId={errorId}
        emptyText={emptyText}
        onChange={(text) => edit({ type: 'text', text })}
      />
    )

  const fieldNote = (state.error || line) && (
    <>
      {state.error && (
        <p id={errorId} className="w-full text-xs text-negative">
          {state.error}
        </p>
      )}
      {line && (
        <>
          <span id={lineId}>{line.text}</span>
          {line.action && (
            <>
              <Button
                type="button"
                variant="plain"
                color="brand"
                size="xs"
                className="px-0"
                aria-describedby={`${lineId} ${labelId}`}
                onClick={line.action.onClick}
              >
                {line.action.name}
              </Button>
              <span id={labelId} hidden>
                {row.label}
              </span>
            </>
          )}
        </>
      )}
    </>
  )

  return <SettingsCatalog.Row {...shared} field={<div ref={fieldRef}>{field}</div>} fieldNote={fieldNote} />
}
