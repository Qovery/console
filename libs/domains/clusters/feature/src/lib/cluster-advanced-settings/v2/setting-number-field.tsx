import { useEffect, useRef } from 'react'
import { InputTextSmall } from '@qovery/shared/ui'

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
  describedBy?: string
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
  describedBy,
  onChange,
  onPause,
  onBlur,
}: SettingNumberFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const pauseTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(pauseTimerRef.current), [])

  // InputTextSmall takes no inputMode or aria props, so they go on its native input
  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.setAttribute('inputmode', inputMode)
    if (error) input.setAttribute('aria-invalid', 'true')
    else input.removeAttribute('aria-invalid')
    if (describedBy) input.setAttribute('aria-describedby', describedBy)
    else input.removeAttribute('aria-describedby')
  }, [inputMode, error, describedBy])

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
          onChange={(event) => {
            onChange(event.currentTarget.value === '' ? null : event.currentTarget.value)
            clearTimeout(pauseTimerRef.current)
            pauseTimerRef.current = setTimeout(onPause, REVEAL_DELAY_MS)
          }}
          onBlur={() => {
            clearTimeout(pauseTimerRef.current)
            onBlur()
          }}
        />
      </div>
      {unit && (
        <span id={unitId} className="shrink-0 text-sm text-neutral-subtle">
          {unit}
        </span>
      )}
    </div>
  )
}
