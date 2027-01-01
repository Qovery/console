import equal from 'fast-deep-equal'
import {
  type AdvancedSettingsConflictProblemResponse,
  type AdvancedSettingsConflictResponse,
  type AdvancedSettingsErrorResponse,
  type AdvancedSettingsProblemResponse,
} from 'qovery-typescript-axios'
import { timeAgo } from '@qovery/shared/util-dates'
import { type SaveRow, isSavable } from './save-request'
import { type FieldInput } from './setting-codec'
import { type Drafts, ownValue } from './setting-drafts'
import { type ValueTextDefinition, settingSummaryText } from './setting-value-text'

export interface RowProblem {
  message: string
  blocksSave: boolean
  // The field as it was sent: the problem shows until the person changes it.
  input?: FieldInput
}

export interface PageProblem {
  key: string
  message: string
}

export interface RowConflict {
  currentValue: unknown
  changedAt: string | null
  origin: string
  // The field as it was sent: editing it again answers the conflict.
  input: FieldInput
}

export type SaveProblem =
  | { type: 'refused'; rows: Readonly<Record<string, RowProblem>>; page: PageProblem[] }
  | { type: 'conflict'; conflicts: Readonly<Record<string, RowConflict>> }
  | { type: 'forbidden' }
  | { type: 'busy' }
  | { type: 'network' }
  | { type: 'server' }

export type ProblemRow = SaveRow & { label: string }

const REFUSED_WITHOUT_MESSAGE = 'The API refused this value.'
const STORED_ELSEWHERE_FIX = "It isn't your change; change it with the Qovery API, CLI or Terraform."

const ORIGIN_TEXT = new Map([
  ['TERRAFORM_PROVIDER', 'Terraform'],
  ['CLI', 'the Qovery CLI'],
  ['CONSOLE', 'someone in the Console'],
  ['API', 'the API'],
  ['GIT', 'Git'],
  ['SKILL', 'a Qovery skill'],
  ['QOVERY_INTERNAL', 'Qovery'],
])
const UNKNOWN_ORIGIN_TEXT = 'someone else'

type ProblemBody =
  | (Pick<AdvancedSettingsProblemResponse, 'errors' | 'detail'> &
      Pick<AdvancedSettingsConflictProblemResponse, 'conflicts'>)
  | undefined

interface FailedAnswer {
  response?: { status?: number; data?: ProblemBody }
}

function withoutFinalPeriod(text: string): string {
  return text.replace(/\.\s*$/, '')
}

function textOr(text: unknown, fallback: string): string {
  return typeof text === 'string' && text !== '' ? text : fallback
}

function isStored({ source }: AdvancedSettingsErrorResponse): boolean {
  return typeof source === 'string' && source.toUpperCase() === 'STORED'
}

function refusedErrors(data: ProblemBody): AdvancedSettingsErrorResponse[] {
  const errors: unknown = data?.errors
  return (Array.isArray(errors) ? errors : []).filter(
    (error): error is AdvancedSettingsErrorResponse => typeof error?.key === 'string'
  )
}

function refused(data: ProblemBody, rows: readonly ProblemRow[], sent: Drafts) {
  const rowsByKey = new Map(rows.map((row) => [row.key, row]))
  const rowProblems = new Map<string, RowProblem>()
  const page: PageProblem[] = []
  const errors = refusedErrors(data)
  if (errors.length === 0) {
    page.push({ key: '', message: textOr(data?.detail, REFUSED_WITHOUT_MESSAGE) })
  }
  for (const error of errors) {
    const message = textOr(error.message, REFUSED_WITHOUT_MESSAGE)
    const stored = isStored(error)
    const row = rowsByKey.get(error.key)
    if (error.key === '') {
      page.push({ key: '', message })
    } else if (row && isSavable(row)) {
      const text = stored ? `The saved value is invalid: ${message}` : message
      const previous = rowProblems.get(error.key)
      const sentDraft = ownValue(sent, error.key)
      rowProblems.set(error.key, {
        message: previous ? `${previous.message} ${text}` : text,
        // The API can refuse a key the request didn't change, for another key's new value: only a sent key blocks Save.
        blocksSave: (previous?.blocksSave ?? false) || (!stored && sentDraft !== undefined),
        input: sentDraft?.input,
      })
    } else {
      const label = row?.label ?? error.key
      page.push({
        key: error.key,
        message: stored
          ? `${label}: the saved value is invalid and blocks every save: ${withoutFinalPeriod(message)}. ${STORED_ELSEWHERE_FIX}`
          : `${label}: ${message}`,
      })
    }
  }
  // `Object.fromEntries` defines each key as an own property, `__proto__` included.
  return { rows: Object.fromEntries(rowProblems), page }
}

function changedAtOrNull(changedAt: unknown): string | null {
  return typeof changedAt === 'string' && !Number.isNaN(Date.parse(changedAt)) ? changedAt : null
}

// A key the request didn't change can't be the person's to choose on.
function conflicted(data: ProblemBody, sent: Drafts): SaveProblem {
  const list: unknown = data?.conflicts
  const conflicts = new Map<string, RowConflict>()
  for (const conflict of Array.isArray(list) ? list : []) {
    if (typeof conflict?.key !== 'string') continue
    const { key, current_value, changed_at, origin } = conflict as AdvancedSettingsConflictResponse
    const sentDraft = ownValue(sent, key)
    if (!sentDraft) continue
    conflicts.set(key, {
      currentValue: current_value ?? null,
      changedAt: changedAtOrNull(changed_at),
      origin: typeof origin === 'string' ? origin : 'UNKNOWN',
      input: sentDraft.input,
    })
  }
  // `Object.fromEntries` defines each key as an own property, `__proto__` included.
  return conflicts.size > 0 ? { type: 'conflict', conflicts: Object.fromEntries(conflicts) } : { type: 'server' }
}

// Reads only the status, `errors`, `conflicts` and `detail`: the rest of the error can carry the request.
export function saveProblem(error: unknown, rows: readonly ProblemRow[], sent: Drafts): SaveProblem {
  const response = (error as FailedAnswer | null | undefined)?.response
  // The HTTP interceptor rejects with no `response` when the request never got an answer.
  if (!response) return { type: 'network' }
  switch (response.status) {
    case 400:
      return { type: 'refused', ...refused(response.data, rows, sent) }
    case 409:
      return conflicted(response.data, sent)
    case 403:
      return { type: 'forbidden' }
    case 503:
      return { type: 'busy' }
    default:
      return { type: 'server' }
  }
}

// A row's problem is about the value that was sent: once the person changes that value, it no longer applies.
export function openRowProblems(
  problems: Readonly<Record<string, RowProblem>>,
  drafts: Drafts
): Record<string, RowProblem> {
  return Object.fromEntries(
    Object.entries(problems).filter(([key, { input }]) => equal(ownValue(drafts, key)?.input, input))
  )
}

// Keep mine moves the draft's `base` to the value found; Use theirs drops the draft; editing it again leaves it.
export function openConflicts(
  conflicts: Readonly<Record<string, RowConflict>>,
  drafts: Drafts
): Record<string, RowConflict> {
  return Object.fromEntries(
    Object.entries(conflicts).filter(([key, { input, currentValue }]) => {
      const draft = ownValue(drafts, key)
      return draft !== undefined && equal(draft.input, input) && !equal(draft.base, currentValue)
    })
  )
}

// The origin is what the client reported: the text names that client, never a person, and doesn't vouch for it.
export function conflictText(
  { currentValue, changedAt, origin }: Pick<RowConflict, 'currentValue' | 'changedAt' | 'origin'>,
  definition?: ValueTextDefinition
): string {
  const by = ORIGIN_TEXT.get(origin) ?? UNKNOWN_ORIGIN_TEXT
  const when = changedAt ? `, ${timeAgo(new Date(changedAt))} ago` : ''
  return `Changed to ${settingSummaryText(currentValue, definition)} by ${by}${when}.`
}

export function settingsToFix(rowProblems: Readonly<Record<string, RowProblem>>, page: readonly PageProblem[]): number {
  return new Set([...Object.keys(rowProblems), ...page.map(({ key }) => key).filter(Boolean)]).size
}
