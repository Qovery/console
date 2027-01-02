import { useEffect, useRef } from 'react'

interface MockEditorProps {
  value?: string
  onChange?: (value: string) => void
  onMount?: (editor: unknown, monaco: unknown) => void
  options?: { ariaLabel?: string; readOnly?: boolean }
}

// Monaco doesn't run in jsdom: a textarea takes its place, with the editor calls the settings editor makes.
export function Editor({ value, onChange, onMount, options }: MockEditorProps) {
  const domRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const editor = {
      focus: () => textareaRef.current?.focus(),
      getModel: () => ({ getLineCount: () => 1000, getLineMaxColumn: () => 1 }),
      getDomNode: () => domRef.current,
      revealLineInCenter: () => undefined,
      setPosition: () => undefined,
    }
    const monaco = { editor: { setModelMarkers: () => undefined }, MarkerSeverity: { Error: 8 } }
    onMount?.(editor, monaco)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div ref={domRef}>
      <textarea
        ref={textareaRef}
        aria-label={options?.ariaLabel}
        readOnly={options?.readOnly}
        value={value}
        onChange={(event) => onChange?.(event.target.value)}
      />
    </div>
  )
}
