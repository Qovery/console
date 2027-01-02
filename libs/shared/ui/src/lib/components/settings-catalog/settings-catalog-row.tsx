import clsx from 'clsx'
import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { useCopyToClipboard } from '@qovery/shared/util-hooks'
import { highlightRanges } from '@qovery/shared/util-js'
import { Button } from '../button/button'
import { HighlightText } from '../highlight-text/highlight-text'
import { Icon } from '../icon/icon'
import { ExternalLink } from '../link/link'
import { FIELD_SCROLL_MARGIN_CLASS_NAME, SCROLL_MARGIN_CLASS_NAME } from './settings-catalog-category'

export const COPIED_DURATION_MS = 2000
export const FLASH_DURATION_MS = 2000

export interface RowProps {
  /** Makes the row a scroll target: it gets the header's scroll margin, and its label `${id}-label` can take focus. */
  id?: string
  label: string
  badge?: ReactNode
  settingKey?: string
  /** Accessible name of the copy button, when the same key is listed twice on a page. */
  copyKeyLabel?: string
  description?: ReactNode
  /** A string is split into paragraphs on blank lines. */
  details?: ReactNode
  useCase?: ReactNode
  docsUrl?: string
  field: ReactNode
  fieldNote?: ReactNode
  notes?: ReactNode
  /** Fades in and out on a row with an `id`; without one, pass `false` rather than `undefined`. */
  highlighted?: boolean
  /** Search terms to mark in the label, the key, and the text props given as strings. */
  highlight?: string[]
  /** Controls the Details disclosure; it keeps its own state when unset. */
  detailsOpen?: boolean
  onDetailsOpenChange?: (open: boolean) => void
  /** Lights the row up when it turns true, then fades back after `FLASH_DURATION_MS`. */
  flash?: boolean
}

function withHighlight(text: ReactNode, terms: string[] | undefined): ReactNode {
  if (typeof text !== 'string' || !terms?.length) return text
  return <HighlightText text={text} ranges={highlightRanges(text, terms)} />
}

function useFlash(flash: boolean) {
  const [faded, setFaded] = useState(false)
  const [previousFlash, setPreviousFlash] = useState(flash)
  if (flash !== previousFlash) {
    setPreviousFlash(flash)
    setFaded(false)
  }

  useEffect(() => {
    if (!flash) return
    const timer = setTimeout(() => setFaded(true), FLASH_DURATION_MS)
    return () => clearTimeout(timer)
  }, [flash])

  return flash && !faded
}

function CopyKeyButton({
  settingKey,
  highlight,
  label = `Copy ${settingKey}`,
}: {
  settingKey: string
  highlight?: string[]
  label?: string
}) {
  const [, copyToClipboard] = useCopyToClipboard()
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timerRef.current), [])

  const onClick = () => {
    copyToClipboard(settingKey)
    setCopied(true)
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => setCopied(false), COPIED_DURATION_MS)
  }

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <Button
        type="button"
        variant="surface"
        color="neutral"
        size="xs"
        aria-label={label}
        onClick={onClick}
        className={`h-auto min-h-6 max-w-full shrink select-text text-left font-code font-normal [overflow-wrap:anywhere] ${SCROLL_MARGIN_CLASS_NAME}`}
      >
        {/* One child: the button's flex gap would otherwise space out the text around each mark */}
        <span>{withHighlight(settingKey, highlight)}</span>
      </Button>
      <span role="status" className="inline-flex items-center gap-1 text-ssm text-positive">
        {copied && (
          <>
            <Icon iconName="check" iconStyle="regular" />
            Copied
          </>
        )}
      </span>
    </div>
  )
}

function DocsLink({ href }: { href: string }) {
  return (
    <ExternalLink href={href} size="sm" className={`self-start ${SCROLL_MARGIN_CLASS_NAME}`}>
      Open the documentation
    </ExternalLink>
  )
}

function paragraphs(text: string) {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
}

function DetailsDisclosure({
  details,
  useCase,
  docsUrl,
  highlight,
  detailsOpen,
  onDetailsOpenChange,
}: Pick<RowProps, 'details' | 'useCase' | 'docsUrl' | 'highlight' | 'detailsOpen' | 'onDetailsOpenChange'>) {
  const [ownOpen, setOwnOpen] = useState(false)
  const open = detailsOpen ?? ownOpen
  const regionId = useId()

  const toggle = () => {
    if (detailsOpen === undefined) setOwnOpen(!open)
    onDetailsOpenChange?.(!open)
  }

  return (
    <>
      <Button
        type="button"
        variant="plain"
        color="neutral"
        size="xs"
        aria-expanded={open}
        aria-controls={regionId}
        onClick={toggle}
        className={`-ml-1.5 self-start ${SCROLL_MARGIN_CLASS_NAME}`}
      >
        {open ? 'Hide details' : 'Details'}
        <Icon iconName={open ? 'chevron-up' : 'chevron-down'} iconStyle="regular" />
      </Button>
      {/* No display utility here: it would override the `hidden` attribute */}
      <div id={regionId} hidden={!open}>
        {open && (
          <div className="flex flex-col gap-2 text-neutral-subtle">
            {typeof details === 'string'
              ? paragraphs(details).map((text, index) => <p key={index}>{withHighlight(text, highlight)}</p>)
              : details}
            {useCase && (
              <div>
                <p className="font-medium text-neutral">When to change it</p>
                <p>{withHighlight(useCase, highlight)}</p>
              </div>
            )}
            {docsUrl && <DocsLink href={docsUrl} />}
          </div>
        )}
      </div>
    </>
  )
}

export function Row({
  id,
  label,
  badge,
  settingKey,
  copyKeyLabel,
  description,
  details,
  useCase,
  docsUrl,
  field,
  fieldNote,
  notes,
  highlighted,
  highlight,
  detailsOpen,
  onDetailsOpenChange,
  flash,
}: RowProps) {
  const hasDetails = Boolean(details || useCase)
  const lit = useFlash(flash ?? false)

  return (
    <li
      id={id}
      className={clsx('flex flex-col gap-3 px-4 py-3 text-sm', {
        [SCROLL_MARGIN_CLASS_NAME]: id,
        'transition-colors first:rounded-t-lg last:rounded-b-lg motion-reduce:transition-none':
          id || highlighted !== undefined || flash !== undefined,
        'duration-500': flash !== undefined,
        'bg-surface-neutral-subtle': highlighted && !lit,
        'bg-surface-brand-subtle': lit,
      })}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span
              id={id && `${id}-label`}
              tabIndex={id ? -1 : undefined}
              className="font-medium text-neutral [overflow-wrap:anywhere] focus:outline-none"
            >
              {withHighlight(label, highlight)}
            </span>
            {badge}
          </div>
          {settingKey && <CopyKeyButton settingKey={settingKey} highlight={highlight} label={copyKeyLabel} />}
          {description && <p className="text-neutral-subtle">{withHighlight(description, highlight)}</p>}
          {hasDetails ? (
            <DetailsDisclosure
              details={details}
              useCase={useCase}
              docsUrl={docsUrl}
              highlight={highlight}
              detailsOpen={detailsOpen}
              onDetailsOpenChange={onDetailsOpenChange}
            />
          ) : (
            docsUrl && <DocsLink href={docsUrl} />
          )}
        </div>
        <div className={`w-full shrink-0 lg:w-72 ${FIELD_SCROLL_MARGIN_CLASS_NAME}`}>
          <div className="text-neutral [overflow-wrap:anywhere]">{field}</div>
          {fieldNote && (
            <div className="mt-1 flex flex-wrap items-center gap-1 text-ssm text-neutral-subtle [overflow-wrap:anywhere]">
              {fieldNote}
            </div>
          )}
        </div>
      </div>
      {/* `empty:hidden`: a notes element that renders nothing adds no gap */}
      {notes && <div className={`empty:hidden ${FIELD_SCROLL_MARGIN_CLASS_NAME}`}>{notes}</div>}
    </li>
  )
}
