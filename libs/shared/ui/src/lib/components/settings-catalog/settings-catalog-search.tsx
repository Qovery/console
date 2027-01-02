import clsx from 'clsx'
import { type UseComboboxState, type UseComboboxStateChangeOptions, useCombobox } from 'downshift'
import { forwardRef, useEffect, useId, useImperativeHandle, useRef, useState } from 'react'
import { twMerge } from '@qovery/shared/util-js'
import { Icon } from '../icon/icon'
import { inputSearchVariants } from '../inputs/input-search/input-search'
import { Kbd } from '../kbd/kbd'

export interface PopularSetting {
  key: string
  label: string
}

export interface CommonNeed {
  text: string
  search: string
}

export interface SearchProps {
  value: string
  onValueChange: (value: string) => void
  popularSettings?: PopularSetting[]
  commonNeeds?: CommonNeed[]
  /** The field stays empty; the caller brings the setting into view and moves focus to it. */
  onPopularSettingPick?: (key: string) => void
  className?: string
}

type Suggestion = ({ group: 'popular' } & PopularSetting) | ({ group: 'need' } & CommonNeed)

const { ItemClick, InputKeyDownEnter, InputChange, InputKeyDownEscape } = useCombobox.stateChangeTypes

function suggestionText(suggestion: Suggestion | null) {
  if (!suggestion) return ''
  return suggestion.group === 'popular' ? suggestion.label : suggestion.text
}

// Suggestions only help before typing; Tab out (InputBlur) never picks, and Esc on a closed list clears.
function stateReducer(
  state: UseComboboxState<Suggestion>,
  { type, changes }: UseComboboxStateChangeOptions<Suggestion>
): Partial<UseComboboxState<Suggestion>> {
  const picks = type === ItemClick || type === InputKeyDownEnter
  const inputValue = type === InputChange || type === InputKeyDownEscape ? changes.inputValue ?? '' : state.inputValue
  return {
    ...changes,
    selectedItem: picks ? changes.selectedItem : state.selectedItem,
    inputValue,
    isOpen: Boolean(changes.isOpen) && inputValue === '',
  }
}

function isTypingTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])') !== null)
  )
}

function isDialogOpen() {
  return document.querySelector('[role="dialog"], [role="alertdialog"], dialog[open]') !== null
}

export const Search = forwardRef<HTMLInputElement, SearchProps>(function Search(
  { value, onValueChange, popularSettings = [], commonNeeds = [], onPopularSettingPick, className },
  forwardedRef
) {
  const inputRef = useRef<HTMLInputElement>(null)
  useImperativeHandle(forwardedRef, () => inputRef.current as HTMLInputElement)
  const [menuOpen, setMenuOpen] = useState(false)
  const [focused, setFocused] = useState(false)
  // A click opens the list itself (downshift toggles it on InputClick): its focus must not open it first.
  const pointerFocusRef = useRef(false)
  const popularHeadingId = useId()
  const needsHeadingId = useId()

  const items: Suggestion[] = [
    ...popularSettings.map((setting) => ({ group: 'popular' as const, ...setting })),
    ...commonNeeds.map((need) => ({ group: 'need' as const, ...need })),
  ]

  const { isOpen, highlightedIndex, getInputProps, getMenuProps, getItemProps } = useCombobox<Suggestion>({
    items,
    itemToString: suggestionText,
    inputValue: value,
    selectedItem: null,
    isOpen: menuOpen && value === '' && items.length > 0,
    stateReducer,
    onIsOpenChange: ({ isOpen }) => setMenuOpen(Boolean(isOpen)),
    // Typing reaches the caller from the input's own change event, below.
    onInputValueChange: ({ type, inputValue }) => {
      if (type !== InputChange) onValueChange(inputValue ?? '')
    },
    onSelectedItemChange: ({ selectedItem }) => {
      if (selectedItem?.group === 'popular') onPopularSettingPick?.(selectedItem.key)
      if (selectedItem?.group === 'need') onValueChange(selectedItem.search)
    },
  })

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return
      if (isTypingTarget(event.target) || isDialogOpen()) return
      event.preventDefault()
      inputRef.current?.focus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  const clear = () => {
    onValueChange('')
    inputRef.current?.focus()
  }

  const renderGroup = (group: Suggestion['group'], label: string, headingId: string, className?: string) => {
    const groupItems = items.flatMap((item, index) => (item.group === group ? [{ item, index }] : []))
    if (groupItems.length === 0) return null
    return (
      <div role="group" aria-labelledby={headingId} className={className}>
        <div id={headingId} className="px-2 py-1 text-sm text-neutral-subtle">
          {label}
        </div>
        {groupItems.map(({ item, index }) => (
          <div
            key={`${item.group}-${index}`}
            className={twMerge(
              'flex h-9 min-w-0 cursor-pointer items-center gap-2 rounded px-2 text-sm font-medium text-neutral',
              highlightedIndex === index && 'bg-surface-brand-component text-brand'
            )}
            title={item.group === 'popular' ? `${item.label}\n${item.key}` : undefined}
            {...getItemProps({ item, index })}
          >
            {/* The key gives its room first: two labels starting alike must stay readable. */}
            <span className="max-w-full shrink-0 truncate">{suggestionText(item)}</span>
            {item.group === 'popular' && (
              <span className="min-w-0 truncate font-code text-ssm font-normal text-neutral-subtle">{item.key}</span>
            )}
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className={twMerge('relative w-full min-w-0', className)}>
      <Icon
        iconName="magnifying-glass"
        className="pointer-events-none absolute left-3 top-1/2 block -translate-y-1/2 text-base leading-none text-neutral-subtle"
      />
      <input
        {...getInputProps({
          ref: inputRef,
          'aria-label': 'Search settings',
          'aria-keyshortcuts': '/',
          // A controlled input must get its new value inside the change event, or fast typing loses letters.
          onChange: (event) => onValueChange(event.currentTarget.value),
          onMouseDown: () => {
            pointerFocusRef.current = true
          },
          onClick: () => {
            pointerFocusRef.current = false
          },
          // `value` is still the one before a Clear that moves focus here, so a Clear leaves the list closed.
          onFocus: () => {
            setFocused(true)
            if (!pointerFocusRef.current && value === '') setMenuOpen(true)
          },
          onBlur: () => {
            setFocused(false)
            pointerFocusRef.current = false
          },
        })}
        type="text"
        name="search"
        spellCheck={false}
        placeholder="Describe what you need, or paste an error or a key"
        className={twMerge(inputSearchVariants({ size: 'md' }), 'h-8 text-ellipsis pr-8')}
      />
      {value !== '' ? (
        <button
          type="button"
          aria-label="Clear search"
          title="Clear search"
          className="absolute right-3 top-1/2 -translate-y-1/2"
          onClick={clear}
        >
          <Icon className="text-sm text-neutral" iconName="circle-xmark" />
        </button>
      ) : (
        !focused && (
          <span aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2">
            <Kbd className="px-1">/</Kbd>
          </span>
        )
      )}
      <div
        {...getMenuProps({ 'aria-label': 'Suggestions' })}
        className={clsx(
          'absolute left-0 top-full z-dropdown mt-1 max-h-96 w-full max-w-[640px] overflow-y-auto rounded-md border border-neutral bg-surface-neutral p-2 shadow-xl',
          !isOpen && 'hidden'
        )}
      >
        {isOpen && (
          <>
            {renderGroup('popular', 'Popular settings', popularHeadingId)}
            {renderGroup('need', 'Common needs', needsHeadingId, popularSettings.length > 0 ? 'mt-1' : undefined)}
          </>
        )}
      </div>
    </div>
  )
})
