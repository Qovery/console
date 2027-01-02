import { type JsonProblem, scanJson } from './json-scanner'

export interface LogFormatRead {
  problems: JsonProblem[]
  value?: Record<string, unknown>
}

export const NOT_A_JSON_OBJECT = 'the log format is a JSON object. Start it with { and end it with }.'

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function firstTextLine(text: string): number {
  const start = Math.max(text.search(/\S/), 0)
  return (text.slice(0, start).match(/\r\n|\r|\n/g)?.length ?? 0) + 1
}

function jsonStringContent(text: string): string | undefined {
  try {
    const parsed: unknown = JSON.parse(text)
    return typeof parsed === 'string' ? parsed : undefined
  } catch {
    return undefined
  }
}

// As the engine does: matched pairs at the very ends only. Quotes become spaces so lines and columns still match.
function withoutSurroundingQuotes(text: string): string {
  let pairs = 0
  while (text.length - 2 * pairs > 2 && text[pairs] === '"' && text[text.length - 1 - pairs] === '"') pairs += 1
  if (pairs === 0) return text
  const blank = ' '.repeat(pairs)
  return `${blank}${text.slice(pairs, text.length - pairs)}${blank}`
}

function readObject(text: string): LogFormatRead {
  const { problems, value } = scanJson(withoutSurroundingQuotes(text))
  if (problems.length > 0) return { problems }
  if (!isPlainObject(value)) return { problems: [{ line: firstTextLine(text), message: NOT_A_JSON_OBJECT }] }
  return { problems: [], value }
}

/**
 * Reads the text as the engine does before it parses it: a value that parses as a JSON string is unwrapped, pairs of
 * double quotes around it are dropped, and raw line breaks and tabs inside a text are spaces. Then it reads strict JSON.
 */
export function readEnvoyLogFormat(text: string): LogFormatRead {
  const content = jsonStringContent(text.trim())
  if (content === undefined) return readObject(text)
  // The quoted text is one line of the editor: its own lines and columns point nowhere the person can see.
  const line = firstTextLine(text)
  const { problems, value } = readObject(content)
  return { problems: problems.slice(0, 1).map(({ message }) => ({ line, message })), value }
}

type CanonicalPart = { text: string } | { value: unknown }

// Keys sorted: two objects that differ only in key order give the same text.
// Iterative: a deeply nested value must not overflow the call stack.
function canonicalJson(root: unknown): string {
  const output: string[] = []
  const pending: CanonicalPart[] = [{ value: root }]
  while (pending.length > 0) {
    const part = pending.pop() as CanonicalPart
    if ('text' in part) {
      output.push(part.text)
      continue
    }
    const { value } = part
    if (!Array.isArray(value) && !isPlainObject(value)) {
      output.push(JSON.stringify(value))
      continue
    }
    const parts: CanonicalPart[] = Array.isArray(value)
      ? value.map((entry) => ({ value: entry }))
      : Object.keys(value)
          .sort()
          .flatMap((key) => [{ text: `${JSON.stringify(key)}:` }, { value: value[key] }])
    const itemSize = Array.isArray(value) ? 1 : 2
    pending.push({ text: Array.isArray(value) ? ']' : '}' })
    for (let index = parts.length - 1; index >= 0; index -= 1) {
      pending.push(parts[index])
      if (index > 0 && index % itemSize === 0) pending.push({ text: ',' })
    }
    pending.push({ text: Array.isArray(value) ? '[' : '{' })
  }
  return output.join('')
}

export function isSameLogFormat(a: unknown, b: unknown): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const first = readEnvoyLogFormat(a).value
  const second = readEnvoyLogFormat(b).value
  return first !== undefined && second !== undefined && canonicalJson(first) === canonicalJson(second)
}
