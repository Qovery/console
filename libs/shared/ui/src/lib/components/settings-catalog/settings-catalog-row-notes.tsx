import { type ReactNode, useId, useState } from 'react'
import { Button } from '../button/button'
import { Callout } from '../callout/callout'
import { Icon } from '../icon/icon'

export type RowNoteTone = 'warning' | 'info'

export interface RowNote {
  id: string
  tone: RowNoteTone
  text: ReactNode
  action?: {
    label: string
    onClick: () => void
    /** Defaults to the note's own id. */
    describedBy?: string
  }
}

export interface RowNotesProps {
  notes: RowNote[]
  max?: number
}

const TONES = [
  { tone: 'warning', color: 'yellow', iconName: 'triangle-exclamation' },
  { tone: 'info', color: 'neutral', iconName: 'circle-info' },
] as const

function NoteLine({ note }: { note: RowNote }) {
  return (
    <li className="flex flex-wrap items-center gap-x-2 leading-6 [overflow-wrap:anywhere]">
      <span id={note.id}>{note.text}</span>
      {note.action && (
        <Button
          type="button"
          variant="plain"
          color="brand"
          size="xs"
          className="px-0"
          aria-describedby={note.action.describedBy ?? note.id}
          onClick={note.action.onClick}
        >
          {note.action.label}
        </Button>
      )}
    </li>
  )
}

export function RowNotes({ notes, max = 3 }: RowNotesProps) {
  const [expanded, setExpanded] = useState(false)
  const overflowId = useId()

  const sorted = TONES.flatMap(({ tone }) => notes.filter((note) => note.tone === tone))
  const shown = new Set(sorted.slice(0, max))
  const hiddenCount = sorted.length - shown.size

  // Collapse once nothing overflows, so the next overflow starts closed again
  if (expanded && hiddenCount === 0) setExpanded(false)
  if (sorted.length === 0) return null

  const overflowIds: string[] = []

  const boxes = TONES.map(({ tone, color, iconName }) => {
    const toneNotes = sorted.filter((note) => note.tone === tone)
    if (toneNotes.length === 0) return null

    const visible = toneNotes.filter((note) => shown.has(note))
    const overflow = toneNotes.filter((note) => !shown.has(note))
    const regionId = `${overflowId}-${tone}`
    if (overflow.length > 0) overflowIds.push(regionId)

    // A box whose notes all overflow is itself the region the toggle reveals.
    const onlyOverflow = visible.length === 0
    return (
      <Callout.Root
        key={tone}
        color={color}
        id={onlyOverflow ? regionId : undefined}
        className={onlyOverflow && !expanded ? 'hidden' : undefined}
      >
        <Callout.Icon>
          <Icon iconName={iconName} />
        </Callout.Icon>
        <Callout.Text className="flex flex-col gap-2">
          {visible.length > 0 && (
            <ul className="flex flex-col gap-2">
              {visible.map((note) => (
                <NoteLine key={note.id} note={note} />
              ))}
            </ul>
          )}
          {overflow.length > 0 && (
            <ul id={onlyOverflow ? undefined : regionId} className={expanded ? 'flex flex-col gap-2' : 'hidden'}>
              {overflow.map((note) => (
                <NoteLine key={note.id} note={note} />
              ))}
            </ul>
          )}
        </Callout.Text>
      </Callout.Root>
    )
  })

  return (
    <div className="flex flex-col gap-2">
      {boxes}
      {hiddenCount > 0 && (
        <Button
          type="button"
          variant="plain"
          color="brand"
          size="xs"
          className="self-start px-0"
          aria-expanded={expanded}
          aria-controls={overflowIds.join(' ')}
          onClick={() => setExpanded((isExpanded) => !isExpanded)}
        >
          {expanded ? 'Show fewer notes' : `Show ${hiddenCount} more ${hiddenCount === 1 ? 'note' : 'notes'}`}
        </Button>
      )}
    </div>
  )
}
