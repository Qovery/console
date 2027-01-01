import equal from 'fast-deep-equal'
import { type AdvancedSettingChoice, type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import { type SettingDefault, isCaseFoldedMatch, multiItems } from './setting-codec'
import { NOT_SET } from './setting-value-text'

export const UNKNOWN_VALUE = 'Unknown value'
export const UNKNOWN_VALUE_HINT = 'Not one of the known values. Pick one below.'
export const DEFAULT_BADGE = 'Default'
export const MOST_CHOSEN_BADGE = 'Most chosen'
export const SEARCH_ABOVE_CHOICES = 8
export const ALL_SELECTED = 'All'
export const NONE_SELECTED = 'None'
export const USE_ANOTHER_VALUE = 'Use another value'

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
  // `unknown`: a stored value that is no choice; `other`: the same on a key that accepts other values;
  // `another`: the line that opens a text field for a value of one's own
  kind: 'unset' | 'unknown' | 'other' | 'choice' | 'another'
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

function unsetLines(row: ChoiceRow): ChoiceLine[] {
  const definition = row.definition
  if (!definition?.can_be_unset) return []
  return [
    {
      kind: 'unset',
      value: null,
      title: NOT_SET,
      explanation: textOrUndefined(definition.when_unset),
      refused: false,
      badges: choiceBadges(null, row),
    },
  ]
}

function knownChoiceLines(row: ChoiceRow): ChoiceLine[] {
  return (row.definition?.choices ?? []).map((choice): ChoiceLine => {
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
}

function anotherLines(row: ChoiceRow): ChoiceLine[] {
  if (row.definition?.accepts_other_values !== true) return []
  return [{ kind: 'another', value: undefined, title: USE_ANOTHER_VALUE, refused: false, badges: [] }]
}

export function allChoiceLines(row: ChoiceRow): ChoiceLine[] {
  const stored = storedLine(row)
  return [...unsetLines(row), ...(stored ? [stored] : []), ...knownChoiceLines(row), ...anotherLines(row)]
}

function includesValue(values: unknown[], value: unknown): boolean {
  return values.some((item) => equal(item, value))
}

function uniqueValues(values: unknown[]): unknown[] {
  return values.filter((value, index) => values.findIndex((item) => equal(item, value)) === index)
}

// Saved items that are no choice stay as lines of their own, so unchecking one can be undone.
export function multiChoiceLines(row: ChoiceRow): ChoiceLine[] {
  const choiceValues = (row.definition?.choices ?? []).map((choice) => choice.value ?? null)
  const extras = uniqueValues(multiItems(row.saved, row.definition) ?? []).filter(
    (item) => !includesValue(choiceValues, item)
  )
  const extraLines = extras.map(
    (value): ChoiceLine => ({
      kind: 'unknown',
      value,
      title: rawValueText(value),
      explanation: UNKNOWN_VALUE,
      refused: false,
      badges: [],
    })
  )
  return [...unsetLines(row), ...extraLines, ...knownChoiceLines(row)]
}

export function isLineChecked(line: ChoiceLine, values: unknown[] | null): boolean {
  if (line.kind === 'unset') return values === null
  return values !== null && includesValue(values, line.value)
}

// Known items go in the API's order, then the other items in their stored order.
export function toggleMultiValue(values: unknown[] | null, line: ChoiceLine, row: ChoiceRow): unknown[] | null {
  if (line.kind === 'unset') return null
  const current = values ?? []
  const next = includesValue(current, line.value)
    ? current.filter((item) => !equal(item, line.value))
    : [...current, line.value]
  const lines = multiChoiceLines(row)
  const order = [...lines.filter(({ kind }) => kind === 'choice'), ...lines.filter(({ kind }) => kind === 'unknown')]
  const rank = (value: unknown) => {
    const index = order.findIndex((orderLine) => equal(orderLine.value, value))
    return index === -1 ? order.length : index
  }
  const ordered = [...next].sort((a, b) => rank(a) - rank(b))
  if (ordered.length > 0 || row.definition?.stored_as !== 'COMMA_TEXT') return ordered
  // A saved `""` reads as none: unchecking back to it must give the saved value, not a `null` draft.
  return multiItems(row.saved, row.definition)?.length === 0 ? [] : null
}

export interface MultiItemText {
  text: string
  unknown: boolean
}

export function multiItemTexts(value: unknown, row: Pick<ChoiceRow, 'key' | 'definition'>): MultiItemText[] | null {
  const items = multiItems(value, row.definition)
  if (items === null) return null
  return items.map((item) => {
    const { choice } = matchChoice(item, row.definition, row.key)
    return { text: choice?.title || rawValueText(item), unknown: choice === undefined }
  })
}

export function isRawMultiSummary(values: unknown[] | null, lines: ChoiceLine[]): boolean {
  const unique = uniqueValues(values ?? [])
  if (unique.length !== 1) return false
  return lines.find((line) => line.kind !== 'unset' && equal(line.value, unique[0]))?.kind !== 'choice'
}

export function multiSummary(values: unknown[] | null, lines: ChoiceLine[]): string {
  if (values === null) return NOT_SET
  if (values.length === 0) return NONE_SELECTED
  const items = lines.filter(({ kind }) => kind !== 'unset')
  const checked = items.filter((line) => includesValue(values, line.value))
  const outside = uniqueValues(values).filter((value) => !items.some((line) => equal(line.value, value)))
  const count = checked.length + outside.length
  const total = items.length + outside.length
  if (count === 1) return checked[0]?.title ?? rawValueText(outside[0])
  if (count === total) return ALL_SELECTED
  return `${count} of ${total} selected`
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

// A value no line holds (a typed one not saved yet) is held by "Use another value".
export function currentLineIndex(lines: ChoiceLine[], value: unknown, key: string): number {
  const index = selectedLineIndex(lines, value, key)
  if (index !== -1 || (value ?? null) === null) return index
  return lines.findIndex(({ kind }) => kind === 'another')
}

// The text "Use another value" starts with: the current value, unless a choice or "Not set" holds it.
export function anotherValueText(lines: ChoiceLine[], value: unknown, key: string): string {
  const current = lines[currentLineIndex(lines, value, key)]
  if (!current || current.kind === 'choice' || current.kind === 'unset' || (value ?? null) === null) return ''
  return typeof value === 'string' ? value : JSON.stringify(value)
}

export function displayedLine(line: ChoiceLine, current: ChoiceLine | undefined, value: unknown): ChoiceLine {
  return line.kind === 'another' && line === current ? { ...line, valueText: rawValueText(value) } : line
}

// After a search, Enter must land on a match, never on "Not set" or a stored line the search always keeps.
export function searchStartLine(lines: ChoiceLine[], isSelected: (line: ChoiceLine) => boolean): number {
  const selected = lines.findIndex((line) => line.kind === 'choice' && isSelected(line))
  return selected !== -1 ? selected : lines.findIndex((line) => line.kind === 'choice')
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
