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

// Quotes become spaces so every line and column still points at the editor's text.
function withoutSurroundingQuotes(text: string): string {
  const start = text.search(/\S/)
  const end = text.search(/\s*$/)
  if (start === -1 || end - start < 2 || text[start] !== '"' || text[end - 1] !== '"') return text
  let from = start
  while (from < end && text[from] === '"') from += 1
  let to = end
  while (to > from && text[to - 1] === '"') to -= 1
  return `${text.slice(0, start)}${' '.repeat(from - start)}${text.slice(from, to)}${' '.repeat(end - to)}${text.slice(end)}`
}

function readObject(text: string): LogFormatRead {
  const { problems, value } = scanJson(withoutSurroundingQuotes(text))
  if (problems.length > 0) return { problems }
  if (!isPlainObject(value)) return { problems: [{ line: firstTextLine(text), message: NOT_A_JSON_OBJECT }] }
  return { problems: [], value }
}

/**
 * Reads the text as the engine does before it parses it: a value that parses as a JSON string is unwrapped, surrounding
 * double quotes are dropped, and raw line breaks and tabs inside a text are spaces. Then it reads strict JSON.
 */
export function readEnvoyLogFormat(text: string): LogFormatRead {
  const content = jsonStringContent(text.trim())
  if (content === undefined) return readObject(text)
  // The quoted text is one line of the editor: its own lines and columns point nowhere the person can see.
  const line = firstTextLine(text)
  const { problems, value } = readObject(content)
  return { problems: problems.slice(0, 1).map(({ message }) => ({ line, message })), value }
}

// Keys sorted: two objects that differ only in key order give the same text.
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (!isPlainObject(value)) return JSON.stringify(value)
  const entries = Object.keys(value)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
  return `{${entries.join(',')}}`
}

export function isSameLogFormat(a: unknown, b: unknown): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const first = readEnvoyLogFormat(a).value
  const second = readEnvoyLogFormat(b).value
  return first !== undefined && second !== undefined && canonicalJson(first) === canonicalJson(second)
}
