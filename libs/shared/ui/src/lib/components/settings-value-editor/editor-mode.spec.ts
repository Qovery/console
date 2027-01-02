import { SETTINGS_JSON_LANGUAGE, registerSettingsLanguages } from './editor-mode'

const fakeMonaco = () => {
  const languages: { id: string }[] = []
  return {
    languages: {
      getLanguages: () => languages,
      register: jest.fn((language: { id: string }) => languages.push(language)),
      setMonarchTokensProvider: jest.fn(),
      setLanguageConfiguration: jest.fn(),
    },
  }
}

type Monaco = Parameters<typeof registerSettingsLanguages>[0]

describe('registerSettingsLanguages', () => {
  it('should register the JSON language once, with its tokens, brackets and pairs', () => {
    const monaco = fakeMonaco()

    registerSettingsLanguages(monaco as unknown as Monaco)
    registerSettingsLanguages(monaco as unknown as Monaco)

    expect(monaco.languages.register).toHaveBeenCalledTimes(1)
    expect(monaco.languages.register).toHaveBeenCalledWith({ id: SETTINGS_JSON_LANGUAGE })
    expect(SETTINGS_JSON_LANGUAGE).not.toBe('json')
    expect(monaco.languages.setMonarchTokensProvider).toHaveBeenCalledTimes(1)
    expect(monaco.languages.setLanguageConfiguration).toHaveBeenCalledTimes(1)
    const [id, configuration] = monaco.languages.setLanguageConfiguration.mock.calls[0]
    expect(id).toBe(SETTINGS_JSON_LANGUAGE)
    expect(configuration.brackets).toEqual([
      ['{', '}'],
      ['[', ']'],
    ])
    for (const pairs of [configuration.autoClosingPairs, configuration.surroundingPairs]) {
      expect(pairs.map(({ open, close }: { open: string; close: string }) => open + close)).toEqual(['{}', '[]', '""'])
    }
  })
})
