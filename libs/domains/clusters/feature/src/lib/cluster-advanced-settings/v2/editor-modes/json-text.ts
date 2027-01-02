import { type EditorError, type EditorMode, SETTINGS_JSON_LANGUAGE } from '@qovery/shared/ui'
import { isSame } from '../setting-codec'
import { readEnvoyLogFormat } from './envoy-log-format'
import { type JsonProblem } from './json-scanner'
import { type ModeRow, type TextValue, emptyValidation, emptyValue, errorStatus } from './mode-row'

export const VALID_JSON = 'Valid JSON'

function editorError({ line, column, message }: JsonProblem): EditorError {
  if (column !== undefined) return { line, message: `Column ${column}: ${message}` }
  return { line, message: `${message.charAt(0).toUpperCase()}${message.slice(1)}` }
}

export function jsonTextMode(row: ModeRow): EditorMode<TextValue> {
  return {
    language: SETTINGS_JSON_LANGUAGE,
    initialText: (value) => value ?? '',
    validate: (text) => {
      if (text.trim() === '') return emptyValidation(row)
      const { problems } = readEnvoyLogFormat(text)
      if (problems.length === 0) return { errors: [], status: VALID_JSON }
      return { errors: problems.map(editorError), status: errorStatus(problems.length) }
    },
    toValue: (text) => (text.trim() === '' ? emptyValue(row) : text),
    isSame: (a, b) => isSame(a, b, row.definition),
  }
}
