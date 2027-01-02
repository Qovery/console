export interface JsonProblem {
  line: number
  column?: number
  message: string
}

export interface JsonScan {
  problems: JsonProblem[]
  // Only when there is no problem
  value?: unknown
}

type TokenKind = 'open' | 'close' | 'colon' | 'comma' | 'value'

interface Token {
  kind: TokenKind
  index: number
  char?: string
  value?: unknown
  // A bare word or a single-quoted text: already reported, then read as a string so no second error follows
  isKeyLike?: boolean
}

interface Frame {
  type: 'object' | 'array'
  openIndex: number
  state: 'first' | 'after-comma' | 'colon' | 'value' | 'comma-or-close'
  commaIndex: number
  key?: string
  keys: Set<string>
  value: Record<string, unknown> | unknown[]
}

const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?$/
const LITERALS: Record<string, unknown> = { true: true, false: false, null: null }
const ESCAPES: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' }
const WHITESPACE = new Set([' ', '\t', '\n', '\r', String.fromCharCode(0xfeff)])
const WORD_END = new Set([...WHITESPACE, '{', '}', '[', ']', ':', ',', '"', "'"])
const CLOSING: Record<string, string> = { '{': '}', '[': ']' }
const SHOWN_WORD_LENGTH = 20

function lineStarts(text: string): number[] {
  const starts = [0]
  for (const match of text.matchAll(/\r\n|\r|\n/g)) starts.push((match.index ?? 0) + match[0].length)
  return starts
}

function shortWord(word: string): string {
  return word.length > SHOWN_WORD_LENGTH ? `${word.slice(0, SHOWN_WORD_LENGTH)}…` : word
}

/**
 * A strict JSON reader that goes on after an error, so it can name the first error of every line.
 * Raw line breaks and tabs inside a text are read as spaces, as the engine does.
 */
export function scanJson(text: string): JsonScan {
  const starts = lineStarts(text)
  const problems = new Map<number, JsonProblem>()

  const position = (index: number) => {
    let low = 0
    let high = starts.length - 1
    while (low < high) {
      const middle = Math.ceil((low + high) / 2)
      if (starts[middle] <= index) low = middle
      else high = middle - 1
    }
    return { line: low + 1, column: index - starts[low] + 1 }
  }

  const report = (index: number, message: string, withColumn = true) => {
    const { line, column } = position(index)
    if (!problems.has(line)) problems.set(line, withColumn ? { line, column, message } : { line, message })
  }

  const tokens = tokenize(text, report)
  const value = parseTokens(tokens, text, report)
  const sorted = [...problems.values()].sort((a, b) => a.line - b.line)
  return sorted.length === 0 ? { problems: sorted, value } : { problems: sorted }
}

type Report = (index: number, message: string, withColumn?: boolean) => void

function readString(text: string, start: number, report: Report): { end: number; value: string } {
  let value = ''
  let index = start + 1
  while (index < text.length) {
    const char = text[index]
    if (char === '"') return { end: index + 1, value }
    if (char === '\\') {
      const next = text[index + 1] ?? ''
      if (next === 'u' && /^[0-9a-fA-F]{4}$/.test(text.slice(index + 2, index + 6))) {
        value += String.fromCharCode(parseInt(text.slice(index + 2, index + 6), 16))
        index += 6
        continue
      }
      if (ESCAPES[next] === undefined) {
        report(index, `\\${next} is not a JSON escape. Write \\\\ for a backslash.`)
        value += next
      } else {
        value += ESCAPES[next]
      }
      index += 2
      continue
    }
    if (char === '\n' || char === '\r' || char === '\t') {
      value += ' '
    } else if (char < ' ') {
      report(index, 'a control character is in this text. Remove it.')
    } else {
      value += char
    }
    index += 1
  }
  report(start, 'this text has no closing ". Add " at its end.')
  return { end: text.length, value }
}

function tokenize(text: string, report: Report): Token[] {
  const tokens: Token[] = []
  let index = 0
  while (index < text.length) {
    const char = text[index]
    if (WHITESPACE.has(char)) {
      index += 1
    } else if (char === '{' || char === '[') {
      tokens.push({ kind: 'open', index, char })
      index += 1
    } else if (char === '}' || char === ']') {
      tokens.push({ kind: 'close', index, char })
      index += 1
    } else if (char === ':' || char === ',') {
      tokens.push({ kind: char === ':' ? 'colon' : 'comma', index })
      index += 1
    } else if (char === '"') {
      const { end, value } = readString(text, index, report)
      tokens.push({ kind: 'value', index, value })
      index = end
    } else if (char === '/' && (text[index + 1] === '/' || text[index + 1] === '*')) {
      report(index, 'comments are not JSON. Remove the comment.')
      const end =
        text[index + 1] === '/' ? text.slice(index).search(/\r|\n/) : text.indexOf('*/', index + 2) - index + 2
      index = end < 2 ? text.length : index + end
    } else if (char === "'") {
      report(index, 'single quotes are not JSON. Use double quotes.')
      const close = text.indexOf("'", index + 1)
      const end = close === -1 ? text.length : close + 1
      tokens.push({ kind: 'value', index, value: text.slice(index + 1, close === -1 ? end : close), isKeyLike: true })
      index = end
    } else {
      let end = index
      while (end < text.length && !WORD_END.has(text[end]) && !text.startsWith('//', end)) end += 1
      const word = text.slice(index, end)
      tokens.push(wordToken(word, index, report))
      index = end
    }
  }
  return tokens
}

function wordToken(word: string, index: number, report: Report): Token {
  if (Object.prototype.hasOwnProperty.call(LITERALS, word)) return { kind: 'value', index, value: LITERALS[word] }
  if (NUMBER.test(word)) {
    const value = Number(word)
    // The engine refuses a number out of range, and Infinity would read back as null
    if (!Number.isFinite(value))
      report(index, `${shortWord(word)} is too large a number. Write a smaller one, such as 503.`)
    return { kind: 'value', index, value }
  }
  if (/^[-+.\d]/.test(word)) {
    report(index, `${shortWord(word)} is not a JSON number. Write numbers such as 503 or 0.5.`)
  } else {
    report(index, `${shortWord(word)} is not a JSON value. Put text in double quotes, such as "${shortWord(word)}".`)
  }
  return { kind: 'value', index, value: word, isKeyLike: true }
}

function openingOf(frame: Frame): '{' | '[' {
  return frame.type === 'object' ? '{' : '['
}

function parseTokens(tokens: Token[], text: string, report: Report): unknown {
  const stack: Frame[] = []
  let topValue: unknown
  let hasTopValue = false

  const reportUnclosed = (frame: Frame) => {
    const opening = openingOf(frame)
    report(frame.openIndex, `this ${opening} is never closed. Add ${CLOSING[opening]} after its last entry.`)
  }

  const addValue = (value: unknown) => {
    const frame = stack[stack.length - 1]
    if (!frame) {
      topValue = value
      hasTopValue = true
      return
    }
    if (Array.isArray(frame.value)) frame.value.push(value)
    // Defined, not assigned: a `__proto__` key stays an own key
    else if (frame.key !== undefined)
      Object.defineProperty(frame.value, frame.key, { value, enumerable: true, writable: true, configurable: true })
    frame.key = undefined
    frame.state = 'comma-or-close'
  }

  // A bracket that closes an outer one reports the inner ones as never closed, where they open.
  const close = (token: Token) => {
    const type = token.char === '}' ? 'object' : 'array'
    let matching = stack.length - 1
    while (matching >= 0 && stack[matching].type !== type) matching -= 1
    while (matching !== -1 && stack.length - 1 > matching) {
      const inner = stack.pop() as Frame
      reportUnclosed(inner)
      addValue(inner.value)
    }
    const frame = stack.pop()
    if (!frame) return
    const expected = CLOSING[openingOf(frame)]
    if (token.char !== expected) {
      report(token.index, `this ${token.char} closes a ${openingOf(frame)}. Use ${expected} instead.`)
    } else if (frame.state === 'after-comma') {
      report(frame.commaIndex, `trailing comma before ${expected}. Remove it.`)
    } else if (frame.state === 'colon' || frame.state === 'value') {
      report(token.index, 'a value is missing. Add one after the key, such as "text".')
    }
    addValue(frame.value)
  }

  const open = (token: Token) => {
    const type = token.char === '{' ? 'object' : 'array'
    const value = type === 'object' ? {} : []
    stack.push({ type, openIndex: token.index, state: 'first', commaIndex: -1, keys: new Set(), value })
  }

  const readKey = (frame: Frame, token: Token) => {
    if (token.kind !== 'value' || (typeof token.value !== 'string' && !token.isKeyLike)) {
      report(token.index, 'a key is missing. Add one in double quotes, such as "path".')
      return false
    }
    const key = String(token.value)
    if (frame.keys.has(key)) report(token.index, `"${key}" is twice; the first value would be lost`, false)
    frame.keys.add(key)
    frame.key = key
    frame.state = 'colon'
    return true
  }

  const readValue = (token: Token) => {
    if (token.kind === 'open') open(token)
    else addValue(token.value)
  }

  for (const token of tokens) {
    const frame = stack[stack.length - 1]
    if (!frame) {
      if (hasTopValue) {
        report(token.index, 'there is text after the end of the JSON. Remove it.')
        break
      }
      if (token.kind === 'open' || token.kind === 'value') readValue(token)
      else report(token.index, 'a value is missing. Start the JSON with {.')
      continue
    }

    if (token.kind === 'close') {
      close(token)
      continue
    }

    if (frame.state === 'comma-or-close') {
      if (token.kind === 'comma') {
        frame.state = 'after-comma'
        frame.commaIndex = token.index
        continue
      }
      report(token.index, 'a comma is missing. Add , before this entry.')
      frame.state = 'after-comma'
    }

    if (frame.type === 'object' && (frame.state === 'first' || frame.state === 'after-comma')) {
      if (readKey(frame, token)) continue
      if (token.kind === 'open' || token.kind === 'value') readValue(token)
      continue
    }

    if (frame.state === 'colon') {
      if (token.kind === 'colon') {
        frame.state = 'value'
        continue
      }
      report(token.index, 'a colon is missing. Add : after the key.')
      frame.state = 'value'
    }

    if (token.kind === 'open' || token.kind === 'value') {
      readValue(token)
    } else if (token.kind === 'comma') {
      report(token.index, 'a value is missing. Add one before the comma.')
      frame.key = undefined
      frame.state = 'after-comma'
      frame.commaIndex = token.index
    } else {
      report(token.index, 'this : is not after a key. Remove it.')
    }
  }

  stack.forEach(reportUnclosed)
  if (!hasTopValue && stack.length === 0 && text.trim() !== '') report(0, 'a value is missing. Start the JSON with {.')
  return topValue
}
