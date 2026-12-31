import equal from 'fast-deep-equal'
import { type AdvancedSettingChoice, type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import { type SettingDefault, isCaseFoldedMatch } from './setting-codec'
import { NOT_SET } from './setting-value-text'

export const UNKNOWN_VALUE = 'Unknown value'
export const UNKNOWN_VALUE_HINT = 'Not one of the known values. Pick one below.'
export const DEFAULT_BADGE = 'Default'
export const MOST_CHOSEN_BADGE = 'Most chosen'
export const SEARCH_ABOVE_CHOICES = 8

export interface UnsupportedChoice {
  value: unknown
  reason: string
}

export interface ChoiceRow {
  key: string
  saved: unknown
  default: SettingDefault
  definition?: ClusterAdvancedSettingDefinition
  unsupportedChoices: UnsupportedChoice[]
}

export interface ChoiceLine {
  // `unknown`: a stored value that is no choice; `other`: the same on a key that accepts other values
  kind: 'unset' | 'unknown' | 'other' | 'choice'
  value: unknown
  title: string
  valueText?: string
  explanation?: string
  whenToUse?: string
  caution?: string
  refused: boolean
  refusedReason?: string
  badges: string[]
}

export type ListKey = 'ArrowDown' | 'ArrowUp' | 'Home' | 'End'

export function rawValueText(value: unknown): string {
  if (value === '') return '""'
  return typeof value === 'string' ? value : JSON.stringify(value ?? null)
}

function textOrUndefined(text: string | undefined): string | undefined {
  return text?.trim() ? text : undefined
}

export function matchChoice(
  value: unknown,
  definition: Pick<ClusterAdvancedSettingDefinition, 'choices'> | undefined,
  key: string
): { choice?: AdvancedSettingChoice; folded: boolean } {
  const choices = definition?.choices ?? []
  const exact = choices.find((choice) => equal(choice.value ?? null, value ?? null))
  if (exact) return { choice: exact, folded: false }
  const folded = choices.find((choice) => isCaseFoldedMatch(choice.value, value, key))
  return folded ? { choice: folded, folded: true } : { folded: false }
}

function isUnsetValue(value: unknown, row: Pick<ChoiceRow, 'definition'>): boolean {
  return (value ?? null) === null && row.definition?.can_be_unset === true
}

export function isKnownChoiceValue(value: unknown, row: Pick<ChoiceRow, 'key' | 'definition'>): boolean {
  return isUnsetValue(value, row) || matchChoice(value, row.definition, row.key).choice !== undefined
}

export function choiceBadges(value: unknown, row: Pick<ChoiceRow, 'default' | 'definition'>): string[] {
  const badges: string[] = []
  const settingDefault = row.default
  if (settingDefault.known && !settingDefault.uncertain && equal(settingDefault.value ?? null, value ?? null)) {
    badges.push(DEFAULT_BADGE)
  }
  const mostChosen = row.definition?.most_chosen
  if (mostChosen !== undefined && mostChosen !== null && equal(mostChosen, value)) badges.push(MOST_CHOSEN_BADGE)
  return badges
}

export function choiceTitle(value: unknown, row: Pick<ChoiceRow, 'key' | 'definition'>): string {
  if ((value ?? null) === null) return NOT_SET
  const { choice } = matchChoice(value, row.definition, row.key)
  return choice?.title || rawValueText(value)
}

export function refusalOf(
  value: unknown,
  row: Pick<ChoiceRow, 'key' | 'definition' | 'unsupportedChoices'>
): UnsupportedChoice | undefined {
  const { choice } = matchChoice(value, row.definition, row.key)
  const known = choice ? choice.value ?? null : value ?? null
  return row.unsupportedChoices.find((refused) => equal(refused.value ?? null, known))
}

export function refusedReasonOf(value: unknown, row: Pick<ChoiceRow, 'key' | 'definition' | 'unsupportedChoices'>) {
  return textOrUndefined(refusalOf(value, row)?.reason)
}

function storedLine(row: ChoiceRow): ChoiceLine | undefined {
  if (isKnownChoiceValue(row.saved, row)) return undefined
  const other = row.definition?.accepts_other_values === true
  const text = (row.saved ?? null) === null ? NOT_SET : rawValueText(row.saved)
  return {
    kind: other ? 'other' : 'unknown',
    value: row.saved ?? null,
    title: text,
    explanation: other ? undefined : UNKNOWN_VALUE_HINT,
    refused: false,
    badges: [],
  }
}

export function allChoiceLines(row: ChoiceRow): ChoiceLine[] {
  const definition = row.definition
  const unset: ChoiceLine[] = definition?.can_be_unset
    ? [
        {
          kind: 'unset',
          value: null,
          title: NOT_SET,
          explanation: textOrUndefined(definition.when_unset),
          refused: false,
          badges: choiceBadges(null, row),
        },
      ]
    : []
  const stored = storedLine(row)
  const choices = (definition?.choices ?? []).map((choice): ChoiceLine => {
    const value = choice.value ?? null
    const refusal = refusalOf(value, row)
    return {
      kind: 'choice',
      value,
      title: choice.title || rawValueText(value),
      valueText: rawValueText(value),
      explanation: textOrUndefined(choice.explanation),
      whenToUse: refusal ? undefined : textOrUndefined(choice.when_to_use),
      caution: textOrUndefined(choice.caution),
      refused: refusal !== undefined,
      refusedReason: textOrUndefined(refusal?.reason),
      badges: choiceBadges(value, row),
    }
  })
  return [...unset, ...(stored ? [stored] : []), ...choices]
}

export function filterChoiceLines(lines: ChoiceLine[], query: string): ChoiceLine[] {
  const words = query.trim().toLowerCase()
  if (!words) return lines
  return lines.filter(
    (line) =>
      line.kind !== 'choice' ||
      [line.title, line.valueText, line.explanation, line.whenToUse].some((text) => text?.toLowerCase().includes(words))
  )
}

export function choiceLines(row: ChoiceRow, query = ''): ChoiceLine[] {
  return filterChoiceLines(allChoiceLines(row), query)
}

export function hasChoiceSearch(lines: ChoiceLine[]): boolean {
  return lines.filter(({ kind }) => kind === 'choice').length > SEARCH_ABOVE_CHOICES
}

export function selectedLineIndex(lines: ChoiceLine[], value: unknown, key: string): number {
  const exact = lines.findIndex((line) => equal(line.value, value ?? null))
  if (exact !== -1) return exact
  return lines.findIndex((line) => line.kind === 'choice' && isCaseFoldedMatch(line.value, value, key))
}

export function moveActive(lines: ChoiceLine[], active: number, key: ListKey): number {
  const last = lines.length - 1
  if (last < 0) return -1
  switch (key) {
    case 'Home':
      return 0
    case 'End':
      return last
    case 'ArrowDown':
      return Math.min(active + 1, last)
    case 'ArrowUp':
      return active < 0 ? last : Math.max(active - 1, 0)
  }
}

// One letter moves to the next line with that initial; more letters typed fast refine from the current line.
export function typeAhead(lines: ChoiceLine[], active: number, letters: string): number {
  const prefix = letters.toLowerCase()
  if (!prefix || lines.length === 0) return active
  const start = prefix.length > 1 ? Math.max(active, 0) : active + 1
  for (let offset = 0; offset < lines.length; offset++) {
    const index = (start + offset) % lines.length
    if (lines[index].title.toLowerCase().startsWith(prefix)) return index
  }
  return active
}
