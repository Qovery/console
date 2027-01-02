import { type EditorMode } from '@qovery/shared/ui'
import { isSame } from '../setting-codec'
import { LINE_BREAK, type ModeRow, type TextValue, emptyValidation, emptyValue } from './mode-row'

export function linesStatus(text: string): string {
  const count = text.split(LINE_BREAK).length
  return count === 1 ? '1 line' : `${count} lines`
}

export function plainTextMode(row: ModeRow): EditorMode<TextValue> {
  return {
    language: 'plaintext',
    initialText: (value) => value ?? '',
    validate: (text) => (text === '' ? emptyValidation(row) : { errors: [], status: linesStatus(text) }),
    // The dialog converts only a changed text: an untouched value keeps its CRLF line breaks.
    toValue: (text) => (text === '' ? emptyValue(row) : text.replace(/\r\n?/g, '\n')),
    isSame: (a, b) => isSame(a, b, row.definition),
  }
}
