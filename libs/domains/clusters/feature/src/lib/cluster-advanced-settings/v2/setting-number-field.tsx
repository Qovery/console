import { useEffect, useRef } from 'react'
import { InputTextSmall } from '@qovery/shared/ui'
import { type CommonValueOption, NumberCommonValues, useCommonValuesMenu } from './number-common-values'

export const REVEAL_DELAY_MS = 500

export interface SettingNumberFieldProps {
  id: string
  name: string
  label: string
  text: string | null
  unit: string
  unitId: string
  inputMode: 'numeric' | 'text'
  placeholder?: string
  error?: string
  // Also set for a conflict, which is no error: it marks the field without the red border.
  invalid?: boolean
  describedBy?: string
  commonValues?: CommonValueOption[]
  onChange: (text: string | null) => void
  onPause: () => void
  onBlur: () => void
}

export function SettingNumberField({
  id,
  name,
  label,
  text,
  unit,
  unitId,
  inputMode,
  placeholder,
  error,
  invalid = Boolean(error),
  describedBy,
  commonValues = [],
  onChange,
  onPause,
  onBlur,
}: SettingNumberFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const pauseTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const change = (next: string | null) => {
    onChange(next)
    clearTimeout(pauseTimerRef.current)
    pauseTimerRef.current = setTimeout(onPause, REVEAL_DELAY_MS)
  }
  const menu = useCommonValuesMenu(commonValues, text, change)
  const isCombobox = commonValues.length > 0

  useEffect(() => () => clearTimeout(pauseTimerRef.current), [])

  // InputTextSmall takes no inputMode, role or aria props, so they go on its native input
  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.setAttribute('inputmode', inputMode)
    if (invalid) input.setAttribute('aria-invalid', 'true')
    else input.removeAttribute('aria-invalid')
    if (describedBy) input.setAttribute('aria-describedby', describedBy)
    else input.removeAttribute('aria-describedby')
    const combobox: Record<string, string | undefined> = {
      role: isCombobox ? 'combobox' : undefined,
      'aria-expanded': isCombobox ? String(menu.open) : undefined,
      'aria-controls': isCombobox ? menu.listboxId : undefined,
      'aria-activedescendant': menu.activeOptionId,
    }
    for (const [name, value] of Object.entries(combobox)) {
      if (value === undefined) input.removeAttribute(name)
      else input.setAttribute(name, value)
    }
  }, [inputMode, invalid, describedBy, isCombobox, menu.open, menu.listboxId, menu.activeOptionId])

  return (
    <div className="flex w-full items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <InputTextSmall
          ref={inputRef}
          id={id}
          name={name}
          label={label}
          value={text ?? ''}
          placeholder={placeholder}
          error={error}
          errorMessagePosition="none"
          inputClassName={isCombobox ? 'pr-8' : undefined}
          onChange={(event) => {
            menu.setOpen(false)
            change(event.currentTarget.value === '' ? null : event.currentTarget.value)
          }}
          onKeyDown={menu.onKeyDown}
          onBlur={(event) => {
            if (event.relatedTarget instanceof Node && menuRef.current?.contains(event.relatedTarget)) return
            menu.setOpen(false)
            clearTimeout(pauseTimerRef.current)
            onBlur()
          }}
        />
        {isCombobox && <NumberCommonValues menu={menu} label={label} inputRef={inputRef} contentRef={menuRef} />}
      </div>
      {unit && (
        <span id={unitId} className="shrink-0 text-sm text-neutral-subtle">
          {unit}
        </span>
      )}
    </div>
  )
}
