import {
  getMockStaticFrontendDetection,
  guessStaticFrontendFramework,
  isValidCustomDomain,
  mergeVariables,
  normalizeRootPath,
  parseDotEnv,
  toServiceSlug,
} from './static-frontend-utils'

describe('guessStaticFrontendFramework', () => {
  it.each([
    ['Qovery/console', 'vite'],
    ['acme/portfolio-2025', 'nextjs'],
    ['acme/docs', 'astro'],
    ['acme/billing-api', null],
    ['acme/engine', null],
    ['acme/cli', null],
    ['acme/k8s-operators', null],
    ['acme/agents', null],
    ['acme/lambdas', null],
    ['acme/client-portal', 'other'],
    ['acme/feedback-site', 'vite'],
    ['acme/something', 'other'],
  ])('maps %s to %s', (repositoryName, expected) => {
    expect(guessStaticFrontendFramework(repositoryName)).toBe(expected)
  })
})

describe('getMockStaticFrontendDetection', () => {
  it('detects the Nx monorepo build', () => {
    const detection = getMockStaticFrontendDetection({ repositoryName: 'Qovery/console', rootPath: './' })

    expect(detection).toMatchObject({
      framework: 'vite',
      packageManager: 'yarn',
      buildCommand: 'npx nx build console',
      outputDirectory: 'dist/apps/console',
    })
  })

  it('builds an app of the monorepo from its own folder', () => {
    const detection = getMockStaticFrontendDetection({ repositoryName: 'Qovery/console', rootPath: '/apps/console/' })

    expect(detection).toMatchObject({ buildCommand: 'yarn build', outputDirectory: 'dist' })
    expect(detection.sources.framework).toBe('apps/console/vite.config.ts')
  })

  it('uses the framework output folder for a single-app repository', () => {
    const detection = getMockStaticFrontendDetection({ repositoryName: 'acme/portfolio', rootPath: './' })

    expect(detection.framework).toBe('nextjs')
    expect(detection.outputDirectory).toBe('out')
  })
})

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

describe('isValidCustomDomain', () => {
  it.each([
    ['app.example.com', true],
    ['my-app.example.co.uk', true],
    ['https://app.example.com', false],
    ['app.example.com/path', false],
    ['app example.com', false],
    ['localhost', false],
    ['-app.example.com', false],
  ])('%s is %s', (domain, expected) => {
    expect(isValidCustomDomain(domain)).toBe(expected)
  })
})

describe('normalizeRootPath', () => {
  it.each([
    ['/', ''],
    ['./', ''],
    ['/apps/console/', 'apps/console'],
    ['apps/console', 'apps/console'],
  ])('normalizes %s to %s', (rootPath, expected) => {
    expect(normalizeRootPath(rootPath)).toBe(expected)
  })
})
