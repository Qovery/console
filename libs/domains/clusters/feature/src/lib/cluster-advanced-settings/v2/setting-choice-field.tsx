import clsx from 'clsx'
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import { Badge, Button, Checkbox, Icon, InputSearch, InputTextSmall, Popover } from '@qovery/shared/ui'
import {
  type ChoiceLine,
  type ListKey,
  UNKNOWN_VALUE,
  anotherValueText,
  currentLineIndex,
  filterChoiceLines,
  hasChoiceSearch,
  isLineChecked,
  isRawMultiSummary,
  moveActive,
  multiSummary,
  rawValueText,
  searchStartLine,
  typeAhead,
} from './setting-choices'
import { ENTER_A_VALUE } from './setting-codec'

const LIST_KEYS: string[] = ['ArrowDown', 'ArrowUp', 'Home', 'End'] satisfies ListKey[]
const CARET_KEYS = ['Home', 'End']
const TYPE_AHEAD_PAUSE_MS = 500
// Radix's focus guards are tabbable spans it removes on close: focusing one drops focus to the body.
const TABBABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]',
]
  .map((selector) => `${selector}:not([data-radix-focus-guard])`)
  .join(', ')

export interface SettingChoiceFieldProps {
  label: string
  settingKey: string
  summary?: string
  lines: ChoiceLine[]
  // With `multiple`, the checked values: `null` is not set, `[]` none
  value: unknown
  multiple?: boolean
  invalid?: boolean
  describedBy?: string
  onPick: (value: unknown, line: ChoiceLine) => void
}

// Lines whose title is a raw value, not a choice's title
function isRawLine(line: ChoiceLine | undefined): boolean {
  return line?.kind === 'unknown' || line?.kind === 'other' || line?.kind === 'another'
}

function isTabbable(element: HTMLElement): boolean {
  if (element.tabIndex < 0 || element.closest('[hidden], [inert]')) return false
  return typeof element.checkVisibility === 'function' ? element.checkVisibility() : true
}

// The control Tab would reach from the trigger, the panel left out: the panel is portaled at the end of the page.
function tabNeighbour(trigger: HTMLElement, panel: HTMLElement | null, backward: boolean): HTMLElement | undefined {
  const tabbables = Array.from(document.querySelectorAll<HTMLElement>(TABBABLE)).filter(
    (element) => element === trigger || (!panel?.contains(element) && isTabbable(element))
  )
  const index = tabbables.indexOf(trigger)
  return index === -1 ? undefined : tabbables[index + (backward ? -1 : 1)]
}

// InputSearch takes no aria props, so the combobox attributes go on its native input
function setSearchAria(input: HTMLInputElement, listboxId: string, activeId: string | undefined) {
  input.setAttribute('role', 'combobox')
  input.setAttribute('aria-expanded', 'true')
  input.setAttribute('aria-controls', listboxId)
  input.setAttribute('aria-autocomplete', 'list')
  if (activeId) input.setAttribute('aria-activedescendant', activeId)
  else input.removeAttribute('aria-activedescendant')
}

interface ChoiceOptionProps {
  id: string
  line: ChoiceLine
  selected: boolean
  multiple: boolean
  active: boolean
  onPick: () => void
  onHover: () => void
}

function ChoiceOption({ id, line, selected, multiple, active, onPick, onHover }: ChoiceOptionProps) {
  const refused = line.refused

  return (
    <li
      id={id}
      role="option"
      aria-selected={selected}
      aria-disabled={refused || undefined}
      className={clsx(
        'flex gap-2 rounded px-2 py-1.5',
        refused ? 'cursor-not-allowed' : 'cursor-pointer',
        active && 'bg-surface-brand-component'
      )}
      // Keeps the focus where it is (the search or the list), so the keys still reach it after a click
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPick}
      onMouseMove={refused ? undefined : onHover}
    >
      <span className="w-4 shrink-0 pt-0.5">
        {multiple && line.kind !== 'unset' ? (
          <Checkbox
            checked={selected}
            disabled={refused}
            tabIndex={-1}
            aria-hidden="true"
            className="pointer-events-none"
          />
        ) : (
          selected && <Icon iconName="check" className="text-brand" />
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
            {line.kind === 'another' && <Icon iconName="pen" className="text-ssm text-neutral-subtle" />}
            <span
              className={clsx(
                'font-medium [overflow-wrap:anywhere]',
                (line.kind === 'unknown' || line.kind === 'other') && 'font-code',
                refused ? 'text-neutral-disabled' : active ? 'text-brand' : 'text-neutral'
              )}
            >
              {line.title}
            </span>
            {line.badges.map((badge) => (
              <Badge key={badge} size="sm" variant="surface" color="neutral" className="font-medium">
                {badge}
              </Badge>
            ))}
          </div>
          {line.valueText !== undefined && (
            <span
              className={clsx(
                'max-w-[45%] shrink-0 text-right font-code text-ssm [overflow-wrap:anywhere]',
                refused ? 'text-neutral-disabled' : 'text-neutral-subtle'
              )}
            >
              {line.valueText}
            </span>
          )}
        </div>
        {line.explanation && <p className="text-ssm text-neutral-subtle">{line.explanation}</p>}
        {refused
          ? line.refusedReason && <p className="text-ssm text-neutral-subtle">{line.refusedReason}</p>
          : line.whenToUse && <p className="text-ssm text-neutral-subtle">Good for {line.whenToUse}</p>}
        {line.caution && (
          <p className="flex gap-1.5 text-ssm text-neutral-subtle">
            <Icon iconName="triangle-exclamation" className="pt-0.5 text-warning" />
            <span>{line.caution}</span>
          </p>
        )}
      </div>
    </li>
  )
}

interface AnotherValueFieldProps {
  text: string
  empty: boolean
  onChange: (text: string) => void
  onSubmit: () => void
}

function AnotherValueField({ text, empty, onChange, onSubmit }: AnotherValueFieldProps) {
  const inputId = useId()
  const errorId = useId()
  const inputRef = useRef<HTMLInputElement>(null)

  // InputTextSmall takes no aria props, so they go on its native input
  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    if (empty) {
      input.setAttribute('aria-invalid', 'true')
      input.setAttribute('aria-describedby', errorId)
    } else {
      input.removeAttribute('aria-invalid')
      input.removeAttribute('aria-describedby')
    }
  }, [empty, errorId])

  return (
    <div className="flex flex-col gap-1 border-t border-neutral p-2">
      <div className="flex items-center gap-2">
        <InputTextSmall
          ref={inputRef}
          id={inputId}
          name="another-value"
          label="Value"
          placeholder="Value"
          value={text}
          error={empty ? ENTER_A_VALUE : undefined}
          errorMessagePosition="none"
          autoFocus
          className="min-w-0 flex-1"
          onChange={(event) => onChange(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            onSubmit()
          }}
        />
        <Button type="button" size="md" onClick={onSubmit}>
          Use this value
        </Button>
      </div>
      {empty && (
        <p id={errorId} className="text-xs text-negative">
          {ENTER_A_VALUE}
        </p>
      )}
    </div>
  )
}

export function SettingChoiceField({
  label,
  settingKey,
  summary,
  lines,
  value,
  multiple = false,
  invalid,
  describedBy,
  onPick,
}: SettingChoiceFieldProps) {
  const baseId = useId()
  const listboxId = `${baseId}-listbox`
  const optionId = (index: number) => `${baseId}-option-${index}`
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const searchRef = useRef<HTMLDivElement>(null)
  const anotherRef = useRef<HTMLDivElement>(null)
  const typedRef = useRef({ letters: '', at: 0 })
  const tabTargetRef = useRef<HTMLElement | undefined>(undefined)

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(-1)
  // The text of "Use another value" while its field is open, `null` while it is closed
  const [anotherText, setAnotherText] = useState<string | null>(null)
  const [anotherEmpty, setAnotherEmpty] = useState(false)

  const searchable = hasChoiceSearch(lines)
  const visibleLines = filterChoiceLines(lines, query)
  const checkedValues = multiple && Array.isArray(value) ? value : null
  const current = multiple ? undefined : lines[currentLineIndex(lines, value, settingKey)]
  const currentTitle = multiple
    ? multiSummary(checkedValues, lines)
    : current && current.kind !== 'another'
      ? current.title
      : rawValueText(value)
  const isSelected = (line: ChoiceLine) => (multiple ? isLineChecked(line, checkedValues) : line === current)
  const selectedIndex = (list: ChoiceLine[]) =>
    multiple ? list.findIndex(isSelected) : currentLineIndex(list, value, settingKey)
  const unknown = current?.kind === 'unknown'
  const rawTitle = multiple ? isRawMultiSummary(checkedValues, lines) : isRawLine(current)
  const activeId = open && visibleLines[active] ? optionId(active) : undefined

  const searchInput = () => searchRef.current?.querySelector('input') ?? undefined

  // Follows the active line once the panel is open; onOpenAutoFocus sets it on the first frame
  useEffect(() => {
    const input = searchRef.current?.querySelector('input')
    if (input) setSearchAria(input, listboxId, activeId)
  }, [activeId, listboxId])

  const scrollToLine = (index: number) =>
    document.getElementById(optionId(index))?.scrollIntoView?.({ block: 'nearest' })

  const moveTo = (index: number) => {
    setActive(index)
    scrollToLine(index)
  }

  const onOpenChange = (next: boolean) => {
    if (next) {
      tabTargetRef.current = undefined
      setQuery('')
      setActive(Math.max(selectedIndex(lines), 0))
      typedRef.current = { letters: '', at: 0 }
      setAnotherText(null)
    }
    setOpen(next)
  }

  const openAnother = () => {
    if (anotherText !== null) {
      anotherRef.current?.querySelector('input')?.focus()
      return
    }
    setAnotherText(anotherValueText(lines, value, settingKey))
    setAnotherEmpty(false)
  }

  const closeAnother = () => {
    setAnotherText(null)
    const list = searchable ? searchInput() : listRef.current
    list?.focus()
  }

  // Sent exactly as typed: no trim, no re-spelling
  const submitAnother = () => {
    const anotherLine = lines.find(({ kind }) => kind === 'another')
    if (anotherText === null || !anotherLine) return
    if (anotherText === '') {
      setAnotherEmpty(true)
      return
    }
    setOpen(false)
    onPick(anotherText, anotherLine)
  }

  const pick = (line: ChoiceLine | undefined) => {
    if (!line || line.refused) return
    if (line.kind === 'another') {
      openAnother()
      return
    }
    if (!multiple) setOpen(false)
    onPick(line.value, line)
  }

  const onSearch = (text: string) => {
    setQuery(text)
    const filtered = filterChoiceLines(lines, text)
    setActive(text.trim() ? searchStartLine(filtered, isSelected) : Math.max(selectedIndex(filtered), 0))
    // InputSearch's clear button keeps the focus: the search input takes it back
    if (text === '') searchInput()?.focus()
  }

  const onTypeAhead = (letter: string) => {
    const now = Date.now()
    const typed = typedRef.current
    const letters = now - typed.at < TYPE_AHEAD_PAUSE_MS ? typed.letters + letter : letter
    typedRef.current = { letters, at: now }
    moveTo(typeAhead(visibleLines, active, letters))
  }

  const onListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // In the "Use another value" field, keys type and move as usual; only Tab past its button leaves the panel
    const leavesAnother = event.key === 'Tab' && !event.shiftKey && event.target instanceof HTMLButtonElement
    if (anotherRef.current?.contains(event.target as Node) && !leavesAnother) return
    const editsSearch = CARET_KEYS.includes(event.key) && event.target === searchInput() && query !== ''
    if (LIST_KEYS.includes(event.key) && !editsSearch) {
      event.preventDefault()
      moveTo(moveActive(visibleLines, active, event.key as ListKey))
    } else if (
      (event.key === 'Enter' || (multiple && !searchable && event.key === ' ')) &&
      (event.target === searchInput() || event.target === listRef.current)
    ) {
      event.preventDefault()
      pick(visibleLines[active])
    } else if (event.key === 'Tab') {
      const trigger = triggerRef.current
      tabTargetRef.current = trigger ? tabNeighbour(trigger, panelRef.current, event.shiftKey) : undefined
      if (tabTargetRef.current) event.preventDefault()
      setOpen(false)
    } else if (!searchable && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault()
      onTypeAhead(event.key)
    }
  }

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' && !open) {
      event.preventDefault()
      onOpenChange(true)
    }
  }

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger>
        {/* aria-invalid marks a refused saved value, whose reason is the button's description */}
        {/* eslint-disable-next-line jsx-a11y/role-supports-aria-props */}
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="listbox"
          aria-controls={listboxId}
          aria-label={`${label}: ${currentTitle}${unknown ? `, ${UNKNOWN_VALUE}` : ''}`}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={clsx(
            'group relative flex h-9 w-full items-center gap-2 rounded border bg-surface-neutral pl-3 pr-8 text-left text-sm text-neutral transition-colors hover:bg-surface-neutral-component focus-visible:border-brand-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand-outline data-[state=open]:border-brand-strong',
            invalid ? 'border-negative' : 'border-neutral'
          )}
          onKeyDown={onTriggerKeyDown}
        >
          <span className={clsx('min-w-0 truncate', rawTitle && 'font-code text-ssm')}>{currentTitle}</span>
          {unknown && <span className="shrink-0 text-ssm text-neutral-subtle">{UNKNOWN_VALUE}</span>}
          <Icon
            iconName="chevron-down"
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs leading-3 text-neutral-subtle group-hover:text-neutral"
          />
        </button>
      </Popover.Trigger>
      <Popover.Content
        ref={panelRef}
        aria-label={label}
        align="end"
        className="flex max-h-[min(32rem,var(--radix-popover-content-available-height))] w-[400px] max-w-[calc(100vw-32px)] flex-col overflow-hidden p-0 text-sm"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          const input = searchInput()
          if (input) setSearchAria(input, listboxId, activeId)
          const target = searchable ? input : listRef.current
          target?.focus()
          scrollToLine(active)
        }}
        onCloseAutoFocus={(event) => {
          const target = tabTargetRef.current
          tabTargetRef.current = undefined
          if (!target) return
          event.preventDefault()
          target.focus()
        }}
        onEscapeKeyDown={(event) => {
          if (anotherText === null) return
          event.preventDefault()
          closeAnother()
        }}
        onKeyDown={onListKeyDown}
      >
        <div className="flex flex-col gap-1 border-b border-neutral bg-surface-neutral-subtle px-3 py-2">
          {summary ? (
            <p className="text-sm text-neutral">{summary}</p>
          ) : (
            <p className="text-sm font-medium text-neutral">{label}</p>
          )}
          <p className="font-code text-ssm text-neutral-subtle [overflow-wrap:anywhere]">{settingKey}</p>
        </div>
        {searchable && (
          <div ref={searchRef} className="border-b border-neutral p-2">
            <InputSearch
              placeholder="Search"
              ariaLabel="Search choices"
              value={query}
              onChange={onSearch}
              isEmpty={visibleLines.length === 0}
            />
          </div>
        )}
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label={label}
          aria-multiselectable={multiple || undefined}
          aria-activedescendant={activeId}
          tabIndex={searchable ? -1 : 0}
          className={clsx(
            'flex min-h-0 flex-col gap-0.5 overflow-y-auto outline-none',
            visibleLines.length > 0 && 'p-1'
          )}
        >
          {visibleLines.map((line, index) => (
            <ChoiceOption
              key={`${line.kind}-${rawValueText(line.value)}`}
              id={optionId(index)}
              line={line.kind === 'another' && line === current ? { ...line, valueText: rawValueText(value) } : line}
              selected={isSelected(line)}
              multiple={multiple}
              active={index === active}
              onPick={() => pick(line)}
              onHover={() => setActive(index)}
            />
          ))}
        </ul>
        {anotherText !== null && (
          <div ref={anotherRef}>
            <AnotherValueField
              text={anotherText}
              empty={anotherEmpty}
              onChange={(text) => {
                setAnotherText(text)
                setAnotherEmpty(false)
              }}
              onSubmit={submitAnother}
            />
          </div>
        )}
      </Popover.Content>
    </Popover.Root>
  )
}
