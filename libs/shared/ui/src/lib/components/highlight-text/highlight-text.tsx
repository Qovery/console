import { type ReactNode } from 'react'

export interface HighlightTextProps {
  text: string
  highlight?: string
  /** `[start, end)` offsets of `text` to mark. When set, `highlight` is ignored. */
  ranges?: ReadonlyArray<readonly [start: number, end: number]>
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function Mark({ children }: { children: ReactNode }) {
  return <mark className="rounded-sm bg-surface-warning-highlight text-neutral">{children}</mark>
}

function partsFromRanges(text: string, ranges: NonNullable<HighlightTextProps['ranges']>): ReactNode[] {
  const parts: ReactNode[] = []
  let cursor = 0
  for (const [rangeStart, rangeEnd] of [...ranges].sort(([a], [b]) => a - b)) {
    const start = Math.max(rangeStart, cursor)
    const end = Math.min(rangeEnd, text.length)
    if (end <= start) continue
    if (start > cursor) parts.push(text.slice(cursor, start))
    parts.push(<Mark key={start}>{text.slice(start, end)}</Mark>)
    cursor = end
  }
  if (cursor < text.length) parts.push(text.slice(cursor))
  return parts
}

export function HighlightText({ text, highlight, ranges }: HighlightTextProps) {
  if (ranges) return <>{partsFromRanges(text, ranges)}</>

  const query = highlight?.trim()
  // Split with a capture group puts matches at odd indexes.
  const parts = query ? text.split(new RegExp(`(${escapeRegExp(query)})`, 'gi')) : [text]

  return <>{parts.map((part, index) => (index % 2 === 1 ? <Mark key={index}>{part}</Mark> : part))}</>
}

export default HighlightText
