import equal from 'fast-deep-equal'
import { type AdvancedSettingUnmetRequirement, type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import { type AdvancedSettingsPageRow } from './build-advanced-settings-page'
import { fieldTypeOf, isSame } from './setting-codec'
import { type DraftEntry } from './setting-drafts'
import { settingValueText } from './setting-value-text'

export const TERRAFORM_PROVIDER = 'TERRAFORM_PROVIDER'

type SettingNoteKind =
  | 'needs'
  | 'conflict'
  | 'terraform'
  | 'downtime'
  | 'cost'
  | 'pending'
  | 'redeploy'
  | 'impact'
  | 'unsupported'

export type SettingNoteText = (string | { strong: string })[]

export interface SettingNote {
  /** Unique within its row only. */
  id: string
  kind: SettingNoteKind
  tone: 'warning' | 'info'
  text: SettingNoteText
  /** The key of the setting "Go to setting" moves to, only while that setting is on the page. */
  target?: string
}

export type NotesDefinition = Pick<
  ClusterAdvancedSettingDefinition,
  'kind' | 'stored_as' | 'boolean_texts' | 'unit' | 'secret_fields' | 'requires' | 'impact' | 'conflicts_with'
>

export interface SettingNoteTarget {
  label: string
  definition?: NotesDefinition
  rendered: boolean
  effectiveValue: unknown
  hasDraft: boolean
  /** The context hides it on this resource: only the context can tell what it holds. */
  hidden: boolean
}

export type SettingNotesRow = Pick<
  AdvancedSettingsPageRow,
  'key' | 'unsupportedReason' | 'unmetRequirements' | 'lastChange' | 'conflictsWith'
> & { definition?: NotesDefinition }

export interface SettingNotesInput {
  row: SettingNotesRow
  hasDraft: boolean
  effectiveValue: unknown
  historyAvailable: boolean
  /** The row holds an open API refusal: it already says the save is refused. */
  saveRefused: boolean
  lookup: (key: string) => SettingNoteTarget | undefined
}

const KIND_ORDER: SettingNoteKind[] = [
  'needs',
  'conflict',
  'terraform',
  'downtime',
  'cost',
  'pending',
  'redeploy',
  'impact',
  'unsupported',
]

const SAVE_REFUSED = ' The save is refused until it is.'
const SAVE_REFUSED_KEYLESS = ' The save is refused until there is one.'
const REDEPLOY_TEXT = 'Services use this value after their next deployment.'
const PENDING_TEXT = 'Instances that cannot be placed stay pending.'
const TERRAFORM_TEXT = 'Last set with Terraform. Update your code too, or the next terraform apply reverts this change.'

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isOnValue(value: unknown, definition?: NotesDefinition): boolean {
  if (definition?.stored_as === 'BOOLEAN_TEXT') return value === definition.boolean_texts?.on
  return value === true
}

/** As the API's `requires` reads it: a toggle that is on, a number that is set, a text or list that is not empty. */
export function holdsAValue(value: unknown, definition?: NotesDefinition): boolean {
  if (value === null || value === undefined) return false
  if (fieldTypeOf(definition) === 'toggle' || typeof value === 'boolean') return isOnValue(value, definition)
  if (typeof value === 'string') return value.trim() !== ''
  if (Array.isArray(value)) return value.length > 0
  if (isPlainObject(value)) return Object.keys(value).length > 0
  return true
}

function chosenValues(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  }
  return []
}

/** Whether `value` meets a requirement for `needed`: on a multi-choice setting, `needed` is among the chosen values. */
export function holds(value: unknown, needed: unknown, definition?: NotesDefinition): boolean {
  if (definition?.kind === 'MULTI_CHOICE') return chosenValues(value).some((chosen) => equal(chosen, needed))
  return isSame(value, needed, definition)
}

export function effectiveValueOf(row: Pick<AdvancedSettingsPageRow, 'saved'>, draft?: DraftEntry): unknown {
  return draft?.parsed.ok ? draft.parsed.value : row.saved
}

// q-core sends a keyless requirement as a sentence-case noun phrase ("A Docker Hub container registry ...")
function lowercaseLeadingArticle(label: string): string {
  return label.replace(/^(A|An|The)\b/, (article) => article.toLowerCase())
}

function needsText(
  label: string,
  needed: unknown,
  definition: NotesDefinition | undefined,
  saveRefused: boolean
): SettingNoteText {
  const value = settingValueText(needed, definition)
  const what =
    definition?.kind === 'MULTI_CHOICE'
      ? ` to include ${value}`
      : isOnValue(needed, definition)
        ? ' turned on'
        : ` set to ${value}`
  return ['Needs ', { strong: label }, `${what}.${saveRefused ? '' : SAVE_REFUSED}`]
}

function needsNotes({ row, saveRefused, lookup }: SettingNotesInput): SettingNote[] {
  const unmet = row.unmetRequirements ?? []
  const unmetByKey = new Map(unmet.filter(({ key }) => key).map((entry) => [entry.key as string, entry]))
  const requiredKeys = new Set<string>()
  const notes: SettingNote[] = []

  const contextNote = (entry: AdvancedSettingUnmetRequirement, index: number): SettingNote | undefined => {
    if (!entry.key) {
      if (!entry.label) return undefined
      return {
        id: `needs-${index}`,
        kind: 'needs',
        tone: 'warning',
        text: [`Needs ${lowercaseLeadingArticle(entry.label)}.${saveRefused ? '' : SAVE_REFUSED_KEYLESS}`],
      }
    }
    const target = lookup(entry.key)
    return {
      id: `needs-${entry.key}`,
      kind: 'needs',
      tone: 'warning',
      text: needsText(target?.label || entry.label || entry.key, entry.needed_value, target?.definition, saveRefused),
      target: target?.rendered ? entry.key : undefined,
    }
  }

  for (const requirement of row.definition?.requires ?? []) {
    const key = requirement.key
    if (!key || requiredKeys.has(key)) continue
    requiredKeys.add(key)
    const target = lookup(key)

    if (target && target.hasDraft && !target.hidden) {
      if (!holds(target.effectiveValue, requirement.value, target.definition)) {
        notes.push({
          id: `needs-${key}`,
          kind: 'needs',
          tone: 'warning',
          text: needsText(target.label, requirement.value, target.definition, saveRefused),
          target: target.rendered ? key : undefined,
        })
      }
      continue
    }

    const entry = unmetByKey.get(key)
    const note = entry && contextNote(entry, 0)
    if (note) notes.push(note)
  }

  unmet.forEach((entry, index) => {
    if (entry.key && requiredKeys.has(entry.key)) return
    const note = contextNote(entry, index)
    if (note) notes.push(note)
  })

  return notes
}

function conflictNotes({ row, lookup }: SettingNotesInput): SettingNote[] {
  return (row.conflictsWith ?? []).flatMap((key) => {
    const other = lookup(key)
    if (!other || other.hidden || !holdsAValue(other.effectiveValue, other.definition)) return []
    return [
      {
        id: `conflict-${key}`,
        kind: 'conflict' as const,
        tone: 'warning' as const,
        text: ['Use one of the two: remove ', { strong: other.label }, ' first.'],
        target: other.rendered ? key : undefined,
      },
    ]
  })
}

function impactNotes({ row }: SettingNotesInput): SettingNote[] {
  return (row.definition?.impact ?? []).flatMap(({ type, text }, index): SettingNote[] => {
    const id = `impact-${index}`
    switch (type) {
      case 'DOWNTIME':
        return text ? [{ id, kind: 'downtime', tone: 'warning', text: [text] }] : []
      case 'CLOUD_COST':
        return text ? [{ id, kind: 'cost', tone: 'warning', text: [text] }] : []
      case 'PENDING_INSTANCES':
        return [{ id, kind: 'pending', tone: 'warning', text: [PENDING_TEXT] }]
      case 'SERVICES_REDEPLOY':
        return [{ id, kind: 'redeploy', tone: 'info', text: [REDEPLOY_TEXT] }]
      default:
        return text ? [{ id, kind: 'impact', tone: 'info', text: [text] }] : []
    }
  })
}

export function buildSettingNotes(input: SettingNotesInput): SettingNote[] {
  const { row, hasDraft, effectiveValue, historyAvailable } = input
  const notes: SettingNote[] = []

  if (holdsAValue(effectiveValue, row.definition)) {
    notes.push(...needsNotes(input), ...conflictNotes(input))
  }
  if (hasDraft) {
    if (historyAvailable && row.lastChange?.origin === TERRAFORM_PROVIDER) {
      notes.push({ id: 'terraform', kind: 'terraform', tone: 'warning', text: [TERRAFORM_TEXT] })
    }
    notes.push(...impactNotes(input))
  }
  if (row.unsupportedReason) {
    notes.push({ id: 'unsupported', kind: 'unsupported', tone: 'info', text: [row.unsupportedReason] })
  }

  return notes.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))
}
