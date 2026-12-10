import {
  getMockStaticFrontendDetection,
  guessStaticFrontendFramework,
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
})

describe('toServiceSlug', () => {
  it('builds a URL-safe service name', () => {
    expect(toServiceSlug('My Console_App!')).toBe('my-console-app')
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
