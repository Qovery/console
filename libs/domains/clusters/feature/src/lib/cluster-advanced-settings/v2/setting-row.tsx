import clsx from 'clsx'
import { type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import { Fragment, type ReactNode, type RefObject, useEffect, useId, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { match } from 'ts-pattern'
import {
  Badge,
  Button,
  Icon,
  InputTextSmall,
  InputToggle,
  OpenEditorButton,
  SettingsCatalog,
  SettingsValueEditor,
} from '@qovery/shared/ui'
import { useIntervalTick } from '@qovery/shared/util-hooks'
import { generateAdvancedSettingDocUrl } from '@qovery/shared/util-js'
import { type AdvancedSettingsPageRow } from './build-advanced-settings-page'
import { editorModeFor } from './editor-modes/editor-mode-for'
import { type TextValue } from './editor-modes/mode-row'
import { commonValueOptions } from './number-common-values'
import { type RowConflict, conflictText } from './save-problem'
import { SettingChoiceField } from './setting-choice-field'
import {
  type ChoiceLine,
  type MultiItemText,
  NONE_SELECTED,
  allChoiceLines,
  choiceTitle,
  isKnownChoiceValue,
  multiChoiceLines,
  multiItemTexts,
  multiSummary,
  refusedReasonOf,
  toggleMultiValue,
} from './setting-choices'
import {
  type FieldInput,
  decode,
  isChoiceDefinition,
  isJsonTextKey,
  isMultiChoiceDefinition,
  multiItems,
} from './setting-codec'
import {
  type DraftAction,
  type DraftEntry,
  type PairError,
  type PairRows,
  type RowState,
  draftsReducer,
  hasChange,
  rowState,
} from './setting-drafts'
import { type SettingNote, type SettingNoteText } from './setting-notes'
import { numberInputMode, numberMeaning, numberText, numberValueText, shownUnitOf, unitText } from './setting-number'
import { SettingNumberField } from './setting-number-field'
import { NOT_SET, linesText, settingSummaryText, textLines } from './setting-value-text'

const CONFLICT_TIME_TICK_MS = 60_000

const GO_TO_SETTING = 'Go to setting'

export interface SettingRowProps {
  row: AdvancedSettingsPageRow
  draft?: DraftEntry
  notes?: SettingNote[]
  highlighted?: boolean
  onGoToSetting?: (key: string) => void
  pair?: PairRows
  pairError?: PairError
  apiError?: string
  conflict?: RowConflict
  /** `copy` wraps this row's field: a setting shown twice keeps the focus on the copy the person used. */
  onConflictAnswered?: (key: string, copy: HTMLElement | null) => void
  onUseTheirs?: (key: string, currentValue: unknown) => void
  showKey?: boolean
  /** Topic name shown after the label, for a copy of the row outside its category. */
  topicName?: string
  note?: string
  dispatch: (action: DraftAction) => void
  announce: (message: string) => void
  /** Makes the row a scroll and focus target; give it to one copy of a setting only. */
  id?: string
  highlight?: string[]
  detailsOpen?: boolean
  onDetailsOpenChange?: (open: boolean) => void
  flash?: boolean
}

function describedBy(...ids: (string | false | undefined)[]): string | undefined {
  return ids.filter(Boolean).join(' ') || undefined
}

function noteText(text: SettingNoteText) {
  return text.map((part, index) =>
    typeof part === 'string' ? (
      part
    ) : (
      <strong key={index} className="font-medium">
        {part.strong}
      </strong>
    )
  )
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
  invalid: boolean
  ariaDescribedBy?: string
  emptyText: '' | null
  onChange: (text: string | null) => void
  opener?: ReactNode
}

function SettingTextField({
  id,
  name,
  label,
  text,
  error,
  invalid,
  ariaDescribedBy,
  emptyText,
  onChange,
  opener,
}: SettingTextFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  // InputTextSmall takes no aria props, so they go on its native input
  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    if (invalid) input.setAttribute('aria-invalid', 'true')
    else input.removeAttribute('aria-invalid')
    if (ariaDescribedBy) input.setAttribute('aria-describedby', ariaDescribedBy)
    else input.removeAttribute('aria-describedby')
  }, [invalid, ariaDescribedBy])

  const input = (
    <InputTextSmall
      ref={inputRef}
      id={id}
      name={name}
      label={label}
      value={text ?? ''}
      error={error}
      errorMessagePosition="none"
      inputClassName={opener ? 'pr-9' : undefined}
      onChange={(event) => onChange(event.currentTarget.value === '' ? emptyText : event.currentTarget.value)}
    />
  )
  if (!opener) return input
  return (
    <div className="relative">
      {input}
      <div className="absolute right-1 top-1">{opener}</div>
    </div>
  )
}

function firstFilledLine(lines: string[]): string {
  return lines.find((line) => line.trim() !== '') ?? ''
}

function MultiLineText({ lines }: { lines: string[] }) {
  return (
    <p className="flex min-h-9 items-center gap-2">
      <span className="min-w-0 truncate">{firstFilledLine(lines)}</span>
      <span className="shrink-0 text-neutral-subtle">{linesText(lines)}</span>
    </p>
  )
}

interface MultiLineTriggerProps {
  triggerRef: RefObject<HTMLButtonElement | null>
  label: string
  lines: string[]
  invalid: boolean
  hasError: boolean
  describedBy?: string
  onClick: () => void
}

function MultiLineTrigger({
  triggerRef,
  label,
  lines,
  invalid,
  hasError,
  describedBy,
  onClick,
}: MultiLineTriggerProps) {
  const summary = [firstFilledLine(lines), linesText(lines)].filter(Boolean).join(', ')
  return (
    // aria-invalid marks a refused value or a conflict, whose line is the button's description
    // eslint-disable-next-line jsx-a11y/role-supports-aria-props
    <button
      ref={triggerRef}
      type="button"
      aria-label={`Open editor for ${label}: ${summary}`}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className={clsx(
        'group relative flex h-9 w-full items-center gap-2 rounded border bg-surface-neutral pl-3 pr-8 text-left text-sm text-neutral transition-colors hover:bg-surface-neutral-component focus-visible:border-brand-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand-outline',
        hasError ? 'border-negative' : 'border-neutral'
      )}
      onClick={onClick}
    >
      <span className="min-w-0 truncate">{firstFilledLine(lines)}</span>
      <span className="shrink-0 text-neutral-subtle">{linesText(lines)}</span>
      <Icon
        iconName="arrows-maximize"
        iconStyle="regular"
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs leading-3 text-neutral-subtle group-hover:text-neutral"
      />
    </button>
  )
}

function editorDescription(definition: ClusterAdvancedSettingDefinition): string {
  if (definition.kind === 'STATUS_CODES') return 'One status code per line, or separated by commas or spaces.'
  if (isJsonTextKey(definition.key)) return 'A JSON object, one key per field of the log line.'
  return 'The text is sent as typed, with its line breaks, spaces and tabs.'
}

function textValueOf(value: unknown): TextValue {
  return typeof value === 'string' ? value : null
}

function MultiItemsText({ items }: { items: MultiItemText[] }) {
  if (items.length === 0) return NONE_SELECTED
  return (
    <span>
      {items.map((item, index) => (
        <Fragment key={index}>
          {index > 0 && ', '}
          <span className={item.unknown ? 'font-code' : undefined}>{item.text}</span>
        </Fragment>
      ))}
    </span>
  )
}

interface NoteLineProps {
  text: string
  action?: { name: string; onClick: () => void }
  rowLabel: string
}

function NoteLine({ text, action, rowLabel }: NoteLineProps) {
  const textId = useId()
  const labelId = useId()

  return (
    <span className="flex w-full flex-wrap items-center gap-1">
      <span id={textId}>{text}</span>
      {action && (
        <>
          <Button
            type="button"
            variant="plain"
            color="brand"
            size="xs"
            className="px-0"
            aria-describedby={`${textId} ${labelId}`}
            onClick={action.onClick}
          >
            {action.name}
          </Button>
          <span id={labelId} hidden>
            {rowLabel}
          </span>
        </>
      )}
    </span>
  )
}

export function SettingRow({
  row,
  draft,
  notes = [],
  highlighted = false,
  onGoToSetting,
  pair,
  pairError,
  apiError,
  conflict,
  onConflictAnswered,
  onUseTheirs,
  showKey = true,
  topicName,
  note,
  dispatch: dispatchDraft,
  announce,
  id,
  highlight,
  detailsOpen,
  onDetailsOpenChange,
  flash,
}: SettingRowProps) {
  const fieldRef = useRef<HTMLDivElement>(null)
  const fieldId = useId()
  const errorId = useId()
  const pairErrorId = useId()
  const labelId = useId()
  const unknownTextId = useId()
  const unitId = useId()
  const meaningId = useId()
  const notesId = useId()
  const lockedId = useId()
  // One trigger shows at a time, so the ref always holds the current one for the editor to focus on close.
  const editorTriggerRef = useRef<HTMLButtonElement>(null)
  const [isEditorOpen, setIsEditorOpen] = useState(false)
  const editorMode = useMemo(() => editorModeFor(row), [row])

  const state = rowState(row, draft, pairError)
  const dispatch = (action: DraftAction) => dispatchDraft(pair ? { ...action, pair } : action)
  const { definition } = row
  const controlName = topicName ? `${row.label}, in ${topicName}` : row.label
  const shownConflict = conflict && !state.error && !apiError ? conflict : undefined
  // Keeps "2 minutes ago" true while the choice waits.
  useIntervalTick(Boolean(shownConflict?.changedAt), CONFLICT_TIME_TICK_MS)

  const rowNotes: SettingsCatalog.RowNote[] = notes.map(({ id, tone, text, target }) => ({
    id: `${notesId}-${id}`,
    tone,
    text: noteText(text),
    action: target && onGoToSetting ? { label: GO_TO_SETTING, onClick: () => onGoToSetting(target) } : undefined,
  }))
  // A warning behind "Show more" is still read: accname 1.2 step 2A keeps a hidden node referenced directly
  const warningIds = rowNotes.filter(({ tone }) => tone === 'warning').map(({ id }) => id)

  const shared = {
    id,
    highlight,
    detailsOpen,
    onDetailsOpenChange,
    flash,
    highlighted,
    notes: rowNotes.length > 0 ? <SettingsCatalog.RowNotes notes={rowNotes} /> : undefined,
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
  const openEditor = () => setIsEditorOpen(true)
  const editorDialogProps = definition && {
    open: isEditorOpen,
    onOpenChange: setIsEditorOpen,
    title: row.label,
    description: editorDescription(definition),
    settingKey: row.key,
    triggerRef: editorTriggerRef,
  }

  if (!row.editable || !definition) {
    const hasValue = row.valueText !== NOT_SET
    const unknownChoice = isChoiceDefinition(definition) && hasValue && !isKnownChoiceValue(row.saved, row)
    const multiTexts = isMultiChoiceDefinition(definition) && hasValue ? multiItemTexts(row.saved, row) : null
    const readOnlyLines = hasValue ? textLines(row.saved) : undefined
    const viewMode = hasValue ? editorMode : undefined
    const valueField = unknownChoice ? (
      <span className="font-code">{row.valueText}</span>
    ) : multiTexts ? (
      <MultiItemsText items={multiTexts} />
    ) : readOnlyLines ? (
      <MultiLineText lines={readOnlyLines} />
    ) : (
      row.valueText
    )
    return (
      <SettingsCatalog.Row
        {...shared}
        field={
          viewMode && editorDialogProps ? (
            <div className="flex min-h-9 items-center gap-2">
              <div className="min-w-0 flex-1">{valueField}</div>
              <OpenEditorButton
                ref={editorTriggerRef}
                readOnly
                aria-label={`View ${controlName}`}
                onClick={openEditor}
              />
              <SettingsValueEditor {...editorDialogProps} readOnly value={textValueOf(row.saved)} mode={viewMode} />
            </div>
          ) : (
            valueField
          )
        }
        fieldNote={row.lockedReason}
      />
    )
  }

  const savedInput = decode(row.saved, definition)
  const input = draft?.input ?? savedInput
  // An empty field reads as the saved `""` when that is what is saved, so retyping it clears the draft.
  const emptyText = savedInput.type === 'text' && savedInput.text === '' ? '' : null
  const isChoice = savedInput.type === 'choice'
  const choiceMultiLines = savedInput.type === 'multi' ? multiChoiceLines(row) : []
  const valueText = (value: unknown, multiLines: ChoiceLine[]) =>
    match(savedInput.type)
      .with('choice', () => choiceTitle(value, row))
      .with('multi', () => multiSummary(multiItems(value, definition), multiLines))
      .with('number', () => numberValueText(value, definition))
      .otherwise(() => settingSummaryText(value, definition))
  const savedText = valueText(row.saved, choiceMultiLines)
  // The saved value's unknown items are no lines of another value's summary.
  const otherValueText = (value: unknown) =>
    valueText(value, savedInput.type === 'multi' ? multiChoiceLines({ ...row, saved: value }) : [])
  const defaultText = row.default.known ? otherValueText(row.default.value) : undefined
  // A count or "All" would hide what the other value holds from the person choosing between the two.
  const conflictValueText = (value: unknown) => {
    if (savedInput.type !== 'multi') return otherValueText(value)
    const items = multiItemTexts(value, row)
    if (items === null) return NOT_SET
    return items.length === 0 ? NONE_SELECTED : items.map(({ text }) => text).join(', ')
  }
  const conflictLine = shownConflict && conflictText(shownConflict, conflictValueText)
  // Only a saved value can be refused: the field never lets a refused choice be picked.
  const refusedReason = isChoice && !draft ? refusedReasonOf(row.saved, row) : undefined
  const error = state.error ?? apiError ?? refusedReason
  // A pair error never hides a refused value or a conflict: each has its own line.
  const pairText = state.pairError
  const invalid = Boolean(error || pairText || conflictLine)
  // In the order they show; the conflict line shows only without `error`, so it reuses its id.
  const messageIds = describedBy(error && errorId, pairText && pairErrorId, conflictLine && errorId)
  const fieldDescribedBy = describedBy(messageIds, row.lockedReason && lockedId, ...warningIds)

  const focusField = () => fieldRef.current?.querySelector<HTMLElement>('button, input')?.focus()

  const edit = (next: FieldInput) => {
    const action: DraftAction = { type: 'edit', row, input: next }
    const isUnsaved = hasChange(row, draftsReducer(draft ? { [row.key]: draft } : {}, action)[row.key])
    const wasUnsaved = hasChange(row, draft)
    dispatch(action)
    if (isUnsaved && !wasUnsaved) announce(`${row.label}: unsaved change`)
    if (!isUnsaved && wasUnsaved) announce(`${row.label}: back to ${savedText}`)
  }

  // Rendered before the focus: going to or from several lines swaps the field's element.
  const undo = () => {
    flushSync(() => dispatch({ type: 'undo', key: row.key }))
    announce(`${row.label}: back to ${savedText}`)
    focusField()
  }

  const reset = () => {
    flushSync(() => dispatch({ type: 'reset', row }))
    announce(`${row.label}: reset to ${defaultText}, unsaved`)
    focusField()
  }

  // The dialog only confirms a value that differs from the one it opened with, which may be a draft.
  const confirmEditorValue = (next: TextValue) => {
    if (draft && editorMode?.isSame(next, textValueOf(row.saved))) {
      dispatch({ type: 'undo', key: row.key })
      announce(`${row.label}: back to ${savedText}`)
      return
    }
    edit({ type: 'text', text: next })
  }

  const keepMine = (chosen: RowConflict) => {
    dispatch({ type: 'keep-mine', key: row.key, base: chosen.currentValue })
    announce(`${row.label}: your change is kept, unsaved`)
    onConflictAnswered?.(row.key, fieldRef.current)
  }

  const takeTheirs = (chosen: RowConflict) => {
    dispatch({ type: 'undo', key: row.key })
    onUseTheirs?.(row.key, chosen.currentValue)
    announce(`${row.label}: back to ${conflictValueText(chosen.currentValue)}`)
    onConflictAnswered?.(row.key, fieldRef.current)
  }

  const choices = shownConflict && [
    { name: 'Keep mine', onClick: () => keepMine(shownConflict) },
    { name: 'Use theirs', onClick: () => takeTheirs(shownConflict) },
  ]

  const wasLine = { text: `Was: ${savedText}`, action: { name: 'Undo', onClick: undo } }
  const resetLine = { text: `Default: ${defaultText}`, action: { name: 'Reset', onClick: reset } }
  // The choices replace Undo, which would do what Use theirs does.
  // A locked row that stays editable (once set) can be replaced, not reset.
  const lines: Omit<NoteLineProps, 'rowLabel'>[] = shownConflict
    ? []
    : match({ line: state.line, canReset: state.canReset && !row.lockedReason })
        .with({ line: 'was', canReset: true }, () => [wasLine, resetLine])
        .with({ line: 'was' }, () => [wasLine])
        .with({ line: 'default', canReset: true }, () => [resetLine])
        .with({ line: 'default' }, () => [{ text: `Default: ${defaultText}` }])
        .with({ line: 'new-clusters' }, () => [{ text: `Default for new clusters: ${defaultText}` }])
        .otherwise(() => [])

  const currentValue = draft ? (draft.parsed.ok ? draft.parsed.value : undefined) : row.saved
  const meaning =
    input.type === 'number' && currentValue !== undefined ? numberMeaning(currentValue, definition) : undefined
  // A one-line input would drop the line breaks of a Corefile or an NGINX snippet on the first keystroke.
  const multiLines = input.type === 'text' ? textLines(input.text) : undefined
  const field = multiLines ? (
    editorMode ? (
      <MultiLineTrigger
        triggerRef={editorTriggerRef}
        label={controlName}
        lines={multiLines}
        invalid={invalid}
        hasError={Boolean(error)}
        describedBy={fieldDescribedBy}
        onClick={openEditor}
      />
    ) : (
      <MultiLineText lines={multiLines} />
    )
  ) : (
    match(input)
      .with({ type: 'toggle' }, ({ on, unknownText }) => (
        <div className="flex items-center gap-2">
          <InputToggle
            small
            value={on}
            onChange={(next) => edit({ type: 'toggle', on: next })}
            ariaLabel={controlName}
            ariaDescribedBy={describedBy(unknownText !== undefined && unknownTextId, fieldDescribedBy)}
            ariaInvalid={invalid || undefined}
          />
          {unknownText !== undefined ? (
            <span id={unknownTextId} className="text-sm text-neutral">
              {unknownText}
            </span>
          ) : (
            <span className="text-sm text-neutral" aria-hidden="true">
              {on ? 'On' : 'Off'}
            </span>
          )}
        </div>
      ))
      .with({ type: 'choice' }, ({ value }) => (
        <SettingChoiceField
          label={controlName}
          settingKey={row.key}
          summary={row.description}
          lines={allChoiceLines(row)}
          value={value}
          invalid={invalid}
          hasError={Boolean(error)}
          describedBy={fieldDescribedBy}
          onPick={(next) => edit({ type: 'choice', value: next })}
        />
      ))
      .with({ type: 'multi' }, ({ values }) => (
        <SettingChoiceField
          label={controlName}
          settingKey={row.key}
          summary={row.description}
          lines={choiceMultiLines}
          value={values}
          multiple
          invalid={invalid}
          hasError={Boolean(error)}
          describedBy={fieldDescribedBy}
          onPick={(_, picked) => edit({ type: 'multi', values: toggleMultiValue(values, picked, row) })}
        />
      ))
      .with({ type: 'number' }, ({ text }) => {
        const shownValue = currentValue === undefined ? undefined : Number(numberText(currentValue, definition))
        const unit = unitText(shownUnitOf(definition), shownValue)
        return (
          <SettingNumberField
            id={fieldId}
            name={row.key}
            label={controlName}
            text={text}
            unit={unit}
            unitId={unitId}
            inputMode={numberInputMode(definition)}
            placeholder={definition.can_be_unset ? NOT_SET : undefined}
            error={error ?? pairText}
            invalid={invalid}
            describedBy={describedBy(unit !== '' && unitId, meaning && meaningId, fieldDescribedBy)}
            commonValues={commonValueOptions(definition, row.default)}
            onChange={(next) => edit({ type: 'number', text: next })}
            onPause={() => dispatch({ type: 'reveal', key: row.key })}
            onBlur={() => dispatch({ type: 'blur', row })}
          />
        )
      })
      .with({ type: 'text' }, ({ text }) => (
        <SettingTextField
          id={fieldId}
          name={row.key}
          label={controlName}
          text={text}
          error={error}
          invalid={invalid}
          ariaDescribedBy={fieldDescribedBy}
          emptyText={emptyText}
          onChange={(next) => edit({ type: 'text', text: next })}
          opener={
            editorMode && (
              <OpenEditorButton
                ref={editorTriggerRef}
                aria-label={`Open editor for ${controlName}`}
                onClick={openEditor}
              />
            )
          }
        />
      ))
      .exhaustive()
  )

  const noteButton = ({ name, onClick }: { name: string; onClick: () => void }, describedById: string) => (
    <Button
      key={name}
      type="button"
      variant="plain"
      color="brand"
      size="xs"
      className="px-0"
      aria-describedby={`${describedById} ${labelId}`}
      onClick={onClick}
    >
      {name}
    </Button>
  )

  const fieldNote = (error || pairText || conflictLine || note || meaning || lines.length > 0 || row.lockedReason) && (
    <>
      {error && (
        <p id={errorId} className="w-full text-xs text-negative">
          {error}
        </p>
      )}
      {pairText && (
        <p id={pairErrorId} className="w-full text-xs text-negative">
          {pairText}
        </p>
      )}
      {conflictLine && (
        <p id={errorId} className="flex w-full items-baseline gap-1.5 text-xs text-warning">
          <Icon iconName="triangle-exclamation" className="shrink-0" />
          <span>{conflictLine}</span>
        </p>
      )}
      {choices && <div className="flex items-center gap-3">{choices.map((choice) => noteButton(choice, errorId))}</div>}
      {note && <p className="w-full">{note}</p>}
      {meaning && (
        <span id={meaningId} className="w-full">
          {meaning}
        </span>
      )}
      {lines.map((line) => (
        <NoteLine key={line.text} text={line.text} action={line.action} rowLabel={row.label} />
      ))}
      {row.lockedReason && (
        <p id={lockedId} className="w-full">
          {row.lockedReason}
        </p>
      )}
      {choices && (
        <span id={labelId} hidden>
          {row.label}
        </span>
      )}
    </>
  )

  return (
    <SettingsCatalog.Row
      {...shared}
      field={
        <div ref={fieldRef} data-setting-field={row.key}>
          {field}
          {editorMode && editorDialogProps && (
            <SettingsValueEditor
              {...editorDialogProps}
              value={input.type === 'text' ? input.text : null}
              mode={editorMode}
              onConfirm={confirmEditorValue}
            />
          )}
        </div>
      }
      fieldNote={fieldNote}
    />
  )
}
