import { type BeforeMount } from '@monaco-editor/react'

// Monaco's own `json` language would add its worker's markers on top of the mode's errors
export const SETTINGS_JSON_LANGUAGE = 'qovery-settings-json'

export type EditorLanguage = 'plaintext' | typeof SETTINGS_JSON_LANGUAGE

export interface EditorError {
  line: number
  // Without a "Line N" prefix: the dialog shows the line as its own button
  message: string
}

export interface EditorValidation {
  errors: EditorError[]
  status: string
}

export interface EditorMode<TValue> {
  language: EditorLanguage
  initialText: (value: TValue) => string
  validate: (text: string) => EditorValidation
  toValue: (text: string) => TValue
  isSame: (a: TValue, b: TValue) => boolean
}

export const registerSettingsLanguages: BeforeMount = (monaco) => {
  if (monaco.languages.getLanguages().some(({ id }) => id === SETTINGS_JSON_LANGUAGE)) return

  monaco.languages.register({ id: SETTINGS_JSON_LANGUAGE })
  monaco.languages.setMonarchTokensProvider(SETTINGS_JSON_LANGUAGE, {
    tokenizer: {
      root: [
        [/"(?:[^"\\]|\\.)*"(?=\s*:)/, 'type'],
        [/"(?:[^"\\]|\\.)*"/, 'string'],
        [/-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?/, 'number'],
        [/\b(?:true|false|null)\b/, 'keyword'],
        [/[{}[\],:]/, 'delimiter'],
      ],
    },
  })
  monaco.languages.setLanguageConfiguration(SETTINGS_JSON_LANGUAGE, {
    brackets: [
      ['{', '}'],
      ['[', ']'],
    ],
    autoClosingPairs: [
      { open: '{', close: '}' },
      { open: '[', close: ']' },
      { open: '"', close: '"', notIn: ['string'] },
    ],
    surroundingPairs: [
      { open: '{', close: '}' },
      { open: '[', close: ']' },
      { open: '"', close: '"' },
    ],
  })
}
