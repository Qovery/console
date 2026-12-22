import { mergeVariables, parseDotEnv, toServiceSlug, validBucketName, validBuildPath } from './static-frontend-utils'

describe('parseDotEnv', () => {
  it('parses keys, strips quotes and comments, and marks secrets', () => {
    expect(
      parseDotEnv(`# comment
VITE_API_URL="https://api.example.com"
export NPM_AUTH_TOKEN=abc=123
invalid line
1BAD=value`)
    ).toEqual([
      { variable: 'VITE_API_URL', value: 'https://api.example.com', isSecret: false },
      { variable: 'NPM_AUTH_TOKEN', value: 'abc=123', isSecret: true },
    ])
  })

  it('drops inline comments after unquoted and quoted values', () => {
    expect(
      parseDotEnv(`FOO=bar # note
QUOTED="a # b" # note`)
    ).toEqual([
      { variable: 'FOO', value: 'bar', isSecret: false },
      { variable: 'QUOTED', value: 'a # b', isSecret: false },
    ])
  })
})

describe('mergeVariables', () => {
  it('replaces existing keys with imported values and drops empty rows', () => {
    expect(
      mergeVariables(
        [
          { variable: 'A', value: '1', isSecret: false },
          { variable: '', value: '', isSecret: false },
        ],
        [{ variable: 'A', value: '2', isSecret: false }]
      )
    ).toEqual([{ variable: 'A', value: '2', isSecret: false }])
  })

  it('keeps the last value when the paste repeats a key', () => {
    expect(
      mergeVariables(
        [],
        [
          { variable: 'A', value: '1', isSecret: false },
          { variable: 'A', value: '2', isSecret: false },
        ]
      )
    ).toEqual([{ variable: 'A', value: '2', isSecret: false }])
  })
})

describe('toServiceSlug', () => {
  it('builds a URL-safe service name', () => {
    expect(toServiceSlug('My Console_App!')).toBe('my-console-app')
  })

  it('never ends with a hyphen after truncating', () => {
    expect(toServiceSlug(`${'a'.repeat(39)}-b`)).toBe('a'.repeat(39))
  })
})

it.each(['/', 'dist', '/app/../dist', '/./out', '/app//out'])('rejects unsafe site folder %s', (path) =>
  expect(validBuildPath(path, true)).toBe(false)
)
it('checks the Dockerfile and image paths separately', () => {
  expect(validBuildPath('web/Dockerfile', false)).toBe(true)
  expect(validBuildPath('../Dockerfile', false)).toBe(false)
  expect(validBuildPath('/app/dist', true)).toBe(true)
})
it.each(['ab', '-site', 'site-', 'a'.repeat(55), 'foo.bar'])('rejects invalid bucket base %s', (name) =>
  expect(validBucketName(name)).toBe(false)
)

it('keeps a manually protected variable secret when pasting a replacement', () => {
  expect(mergeVariables([{ variable: 'CONFIG', value: 'old', isSecret: true }], parseDotEnv('CONFIG=new'))).toEqual([
    { variable: 'CONFIG', value: 'new', isSecret: true },
  ])
})
