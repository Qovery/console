import { type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import { type EditorError, type EditorMode } from '@qovery/shared/ui'
import { isSame } from '../setting-codec'
import { LINE_BREAK, type ModeRow, type TextValue, emptyValidation, emptyValue, errorStatus } from './mode-row'

const LOWEST_CODE = 100
const HIGHEST_CODE = 599
const EXAMPLE_CODE = 503
const SEPARATORS = /[\s,;]+/
const SHOWN_WORD_LENGTH = 20
const BYTE_ORDER_MARK = String.fromCharCode(0xfeff)

export const COMMENT_ERROR = 'Comments are not supported. Remove the # and the text after it.'

interface StatusCodes {
  codes: number[]
  duplicates: number
  errors: EditorError[]
}

type CodeRange = Pick<ClusterAdvancedSettingDefinition, 'min' | 'max'>

function codeError(word: string, { min, max }: CodeRange): string {
  const low = Math.max(LOWEST_CODE, min ?? LOWEST_CODE)
  const high = Math.min(HIGHEST_CODE, max ?? HIGHEST_CODE)
  const example = EXAMPLE_CODE >= low && EXAMPLE_CODE <= high ? EXAMPLE_CODE : low
  const expected = `Expected a number from ${low} to ${high}, such as ${example}.`
  const shown = word.length > SHOWN_WORD_LENGTH ? `${word.slice(0, SHOWN_WORD_LENGTH)}…` : word
  if (!/^\d+$/.test(word)) return `"${shown}" is not a status code. ${expected}`
  const code = Number(word)
  if (word.startsWith('0') || code < LOWEST_CODE || code > HIGHEST_CODE)
    return `${shown} is not a status code. ${expected}`
  return code < low || code > high ? `${shown} is not accepted here. ${expected}` : ''
}

// The first error of a line only: one wrong entry can't bury the lines after it.
export function readStatusCodes(text: string, range: CodeRange): StatusCodes {
  const codes: number[] = []
  const seen = new Set<number>()
  const errors: EditorError[] = []
  let duplicates = 0
  text
    .split(BYTE_ORDER_MARK)
    .join('')
    .split(LINE_BREAK)
    .forEach((lineText, index) => {
      const line = index + 1
      if (lineText.includes('#')) {
        errors.push({ line, message: COMMENT_ERROR })
        return
      }
      for (const word of lineText.split(SEPARATORS).filter(Boolean)) {
        const message = codeError(word, range)
        if (message) {
          errors.push({ line, message })
          return
        }
        const code = Number(word)
        if (seen.has(code)) {
          duplicates += 1
        } else {
          seen.add(code)
          codes.push(code)
        }
      }
    })
  return { codes, duplicates, errors }
}

export function statusCodesStatus(count: number, duplicates: number): string {
  const codes = count === 1 ? '1 status code' : `${count} status codes`
  if (duplicates === 0) return codes
  return `${codes}, ${duplicates === 1 ? '1 duplicate' : `${duplicates} duplicates`} will be removed`
}

export function statusCodesMode(row: ModeRow): EditorMode<TextValue> {
  return {
    language: 'plaintext',
    initialText: (value) =>
      (value ?? '')
        .split(',')
        .map((item) => item.trim())
        .join('\n'),
    validate: (text) => {
      const { codes, duplicates, errors } = readStatusCodes(text, row.definition)
      if (errors.length > 0) return { errors, status: errorStatus(errors.length) }
      if (codes.length === 0) return emptyValidation(row)
      return { errors: [], status: statusCodesStatus(codes.length, duplicates) }
    },
    toValue: (text) => {
      const { codes } = readStatusCodes(text, row.definition)
      return codes.length === 0 ? emptyValue(row) : codes.join(',')
    },
    isSame: (a, b) => isSame(a, b, row.definition),
  }
}
