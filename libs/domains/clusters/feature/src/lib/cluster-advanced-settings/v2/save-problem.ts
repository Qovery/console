import equal from 'fast-deep-equal'
import { type AdvancedSettingsErrorResponse, type AdvancedSettingsProblemResponse } from 'qovery-typescript-axios'
import { type SaveRow, isSavable } from './save-request'
import { type FieldInput } from './setting-codec'
import { type Drafts } from './setting-drafts'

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

export type SaveProblem =
  | { type: 'refused'; rows: Readonly<Record<string, RowProblem>>; page: PageProblem[] }
  | { type: 'forbidden' }
  | { type: 'busy' }
  | { type: 'network' }
  | { type: 'server' }

export type ProblemRow = SaveRow & { label: string }

const REFUSED_WITHOUT_MESSAGE = 'The API refused this value.'
const STORED_ELSEWHERE_FIX = "It isn't your change; change it with the Qovery API, CLI or Terraform."

type ProblemBody = Pick<AdvancedSettingsProblemResponse, 'errors' | 'detail'> | undefined

interface FailedAnswer {
  response?: { status?: number; data?: ProblemBody }
}

// API keys can be named like `Object.prototype` members (`toString`, `__proto__`): only own entries count.
export function ownValue<T>(record: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined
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

// Reads only the status, `errors` and `detail`: the rest of the error can carry the request.
export function saveProblem(error: unknown, rows: readonly ProblemRow[], sent: Drafts): SaveProblem {
  const response = (error as FailedAnswer | null | undefined)?.response
  // The HTTP interceptor rejects with no `response` when the request never got an answer.
  if (!response) return { type: 'network' }
  switch (response.status) {
    case 400:
      return { type: 'refused', ...refused(response.data, rows, sent) }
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

export function settingsToFix(rowProblems: Readonly<Record<string, RowProblem>>, page: readonly PageProblem[]): number {
  return new Set([...Object.keys(rowProblems), ...page.map(({ key }) => key).filter(Boolean)]).size
}
