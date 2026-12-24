import {
  getBucketNameError,
  mergeVariables,
  parseDotEnv,
  toServiceSlug,
  validDockerfilePath,
  validSiteFolder,
} from './static-frontend-utils'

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

it.each([
  '/',
  'dist',
  '/app/../dist',
  '/./out',
  '/app//out',
  '/app/my site',
  '/app/dist/',
  '/app/.',
  '/app/..hidden',
  '/app/out@1',
  '/' + 'a'.repeat(255),
])('rejects unsafe site folder %s', (path) => expect(validSiteFolder(path)).toBe(false))
it.each(['/app/.output/public', '/build/v1.0/my_site-2', '/' + 'a'.repeat(254)])('accepts site folder %s', (path) =>
  expect(validSiteFolder(path)).toBe(true)
)
it.each(['app', 'xn-demo', 'demo-s3alias-2', 'a'.repeat(54)])('accepts bucket base %s', (name) =>
  expect(getBucketNameError(name)).toBeUndefined()
)
it('checks the Dockerfile and image paths separately', () => {
  expect(validDockerfilePath('web/Dockerfile')).toBe(true)
  expect(validDockerfilePath('../Dockerfile')).toBe(false)
  expect(validSiteFolder('/app/dist')).toBe(true)
})
it.each(['ab', 'a'.repeat(55), 'foo.bar'])('rejects invalid bucket base %s', (name) =>
  expect(getBucketNameError(name)).toBe('Use 3–54 lowercase letters, numbers or hyphens.')
)

it('keeps a manually protected variable secret when pasting a replacement', () => {
  expect(mergeVariables([{ variable: 'CONFIG', value: 'old', isSecret: true }], parseDotEnv('CONFIG=new'))).toEqual([
    { variable: 'CONFIG', value: 'new', isSecret: true },
  ])
})

it.each([
  ['xn--demo', 'Cannot start with xn--.'],
  ['demo-s3alias', 'Cannot end with -s3alias.'],
  ['-site', 'Cannot start or end with a hyphen.'],
  ['site-', 'Cannot start or end with a hyphen.'],
])('explains the invalid prefix or suffix in %s', (name, message) => {
  expect(getBucketNameError(name)).toBe(message)
})
