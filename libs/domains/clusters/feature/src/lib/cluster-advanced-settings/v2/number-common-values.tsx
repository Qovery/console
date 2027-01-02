import { type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import { type KeyboardEvent, type RefObject, useId, useState } from 'react'
import { Button, Icon, Popover } from '@qovery/shared/ui'
import { NumberOptionRow } from './number-option-row'
import { isSaveShortcut } from './save-request'
import { type SettingDefault } from './setting-codec'
import { type NumberDefinition, numberMeaning, numberText, numberValueText, specialMeaning } from './setting-number'
import { NOT_SET } from './setting-value-text'

export const COMMON_VALUES_HEADER = 'Common values. You can also type your own.'
export const DEFAULT_BADGE = 'Default'
export const MOST_CHOSEN_BADGE = 'Most chosen'

export type CommonValuesDefinition = NumberDefinition &
  Pick<ClusterAdvancedSettingDefinition, 'common_values' | 'most_chosen'>

export interface CommonValueOption {
  /** What a pick writes in the field, in its shown unit. */
  text: string | null
  title: string
  explanation?: string
  /** The real value, only for a special value: `-1` beside "Off". */
  specialText?: string
  badges: string[]
}

export function commonValueOptions(
  definition: CommonValuesDefinition,
  settingDefault: SettingDefault
): CommonValueOption[] {
  const sameShown = (a: unknown, b: unknown) => numberText(a, definition) === numberText(b, definition)
  const mostChosen = definition.most_chosen ?? null
  return (definition.common_values ?? []).map(({ value = null, explanation }) => {
    const text = numberText(value, definition)
    const badges: string[] = []
    if (settingDefault.known && !settingDefault.uncertain && sameShown(value, settingDefault.value)) {
      badges.push(DEFAULT_BADGE)
    }
    if (mostChosen !== null && sameShown(value, mostChosen)) badges.push(MOST_CHOSEN_BADGE)
    return {
      text,
      title: value === null ? numberMeaning(null, definition) ?? NOT_SET : numberValueText(value, definition),
      explanation: explanation || undefined,
      specialText: value !== null && specialMeaning(value, definition) ? text ?? undefined : undefined,
      badges,
    }
  })
}

export interface CommonValuesMenu {
  options: CommonValueOption[]
  open: boolean
  activeIndex: number
  listboxId: string
  activeOptionId?: string
  optionId: (index: number) => string
  setOpen: (open: boolean) => void
  setActiveIndex: (index: number) => void
  pick: (option: CommonValueOption) => void
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void
}

export function useCommonValuesMenu(
  options: CommonValueOption[],
  text: string | null,
  onPick: (text: string | null) => void
): CommonValuesMenu {
  const listboxId = useId()
  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const open = isOpen && options.length > 0
  const optionId = (index: number) => `${listboxId}-option-${index}`

  const setOpen = (next: boolean) => {
    if (next)
      setActiveIndex(
        Math.max(
          0,
          options.findIndex((option) => option.text === text)
        )
      )
    setIsOpen(next)
  }

  const pick = (option: CommonValueOption) => {
    setIsOpen(false)
    onPick(option.text)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // The page saves on the shortcut; an open menu would cover the errors a blocked save reveals.
    if (isSaveShortcut(event)) {
      setIsOpen(false)
      return
    }
    if (options.length === 0) return
    if (!open) {
      if (event.key !== 'ArrowDown') return
      event.preventDefault()
      setOpen(true)
      return
    }
    const last = options.length - 1
    const moves: Record<string, number> = {
      ArrowDown: Math.min(activeIndex + 1, last),
      ArrowUp: Math.max(activeIndex - 1, 0),
      Home: 0,
      End: last,
    }
    if (event.key in moves) {
      event.preventDefault()
      setActiveIndex(moves[event.key])
    } else if (event.key === 'Enter') {
      event.preventDefault()
      pick(options[activeIndex])
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setIsOpen(false)
    }
  }

  return {
    options,
    open,
    activeIndex,
    listboxId,
    activeOptionId: open ? optionId(activeIndex) : undefined,
    optionId,
    setOpen,
    setActiveIndex,
    pick,
    onKeyDown,
  }
}

export interface NumberCommonValuesProps {
  menu: CommonValuesMenu
  label: string
  inputRef: RefObject<HTMLInputElement | null>
  contentRef: RefObject<HTMLDivElement | null>
}

export function NumberCommonValues({ menu, label, inputRef, contentRef }: NumberCommonValuesProps) {
  const headerId = useId()
  const focusInput = () => inputRef.current?.focus()

  return (
    <Popover.Root open={menu.open} onOpenChange={menu.setOpen}>
      <div className="absolute inset-y-0 right-1.5 flex items-center">
        {/* The input is the combobox and holds the popup state, so the arrow carries none of Radix's */}
        <Popover.Trigger aria-haspopup={undefined} aria-expanded={undefined} aria-controls={undefined}>
          <Button
            type="button"
            variant="plain"
            color="neutral"
            size="xs"
            iconOnly
            tabIndex={-1}
            aria-label={`Common values for ${label}`}
            onMouseDown={(event) => {
              // The input keeps the focus: it is the combobox that handles the keys.
              event.preventDefault()
              focusInput()
            }}
          >
            <Icon iconName="angle-down" />
          </Button>
        </Popover.Trigger>
      </div>
      <Popover.Content
        ref={contentRef}
        role="presentation"
        align="end"
        className="flex max-h-[var(--radix-popover-content-available-height)] w-[400px] max-w-[calc(100vw-32px)] flex-col overflow-hidden p-0"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        // A press on the header or the list scrollbar focuses the menu: hand the focus back to the input
        onFocus={focusInput}
        onFocusOutside={(event) => {
          const target = event.target as Node
          if (target === inputRef.current || contentRef.current?.contains(target)) event.preventDefault()
        }}
      >
        <p
          id={headerId}
          className="shrink-0 border-b border-neutral bg-surface-neutral-subtle px-3 py-2 text-sm text-neutral"
        >
          {COMMON_VALUES_HEADER}
        </p>
        <ul id={menu.listboxId} role="listbox" aria-labelledby={headerId} className="min-h-0 overflow-y-auto py-1">
          {menu.options.map((option, index) => (
            <NumberOptionRow
              key={menu.optionId(index)}
              id={menu.optionId(index)}
              title={option.title}
              explanation={option.explanation}
              value={option.specialText}
              badges={option.badges}
              active={index === menu.activeIndex}
              onActivate={() => menu.setActiveIndex(index)}
              onPick={() => menu.pick(option)}
            />
          ))}
        </ul>
      </Popover.Content>
    </Popover.Root>
  )
}
