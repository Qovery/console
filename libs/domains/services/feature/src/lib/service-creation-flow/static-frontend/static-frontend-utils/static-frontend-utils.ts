import Angular from 'devicon/icons/angular/angular-original.svg'
import Astro from 'devicon/icons/astro/astro-original.svg'
import Gatsby from 'devicon/icons/gatsby/gatsby-original.svg'
import NextJS from 'devicon/icons/nextjs/nextjs-original.svg'
import NuxtJS from 'devicon/icons/nuxtjs/nuxtjs-original.svg'
import React from 'devicon/icons/react/react-original.svg'
import Svelte from 'devicon/icons/svelte/svelte-original.svg'
import Vite from 'devicon/icons/vitejs/vitejs-original.svg'
import Vue from 'devicon/icons/vuejs/vuejs-original.svg'
import { match } from 'ts-pattern'
import { type VariableData } from '@qovery/shared/interfaces'

// Prototype only: framework detection, folder scan and deployment are mocked in the Console.
// The shapes below are the contract the backend is expected to provide.

export type StaticFrontendFrameworkId =
  | 'vite'
  | 'create-react-app'
  | 'nextjs'
  | 'astro'
  | 'angular'
  | 'vue'
  | 'nuxt'
  | 'sveltekit'
  | 'gatsby'
  | 'other'

export type StaticFrontendPackageManager = 'yarn' | 'npm' | 'pnpm'

export interface StaticFrontendFramework {
  id: StaticFrontendFrameworkId
  name: string
  icon?: string
  outputDirectory: string
}

export const STATIC_FRONTEND_FRAMEWORKS: StaticFrontendFramework[] = [
  {
    id: 'vite',
    name: 'Vite',
    icon: Vite,
    outputDirectory: 'dist',
  },
  {
    id: 'create-react-app',
    name: 'Create React App',
    icon: React,
    outputDirectory: 'build',
  },
  {
    id: 'nextjs',
    name: 'Next.js (static export)',
    icon: NextJS,
    outputDirectory: 'out',
  },
  {
    id: 'astro',
    name: 'Astro',
    icon: Astro,
    outputDirectory: 'dist',
  },
  {
    id: 'angular',
    name: 'Angular',
    icon: Angular,
    outputDirectory: 'dist',
  },
  {
    id: 'vue',
    name: 'Vue',
    icon: Vue,
    outputDirectory: 'dist',
  },
  {
    id: 'nuxt',
    name: 'Nuxt (static)',
    icon: NuxtJS,
    outputDirectory: '.output/public',
  },
  {
    id: 'sveltekit',
    name: 'SvelteKit (static)',
    icon: Svelte,
    outputDirectory: 'build',
  },
  {
    id: 'gatsby',
    name: 'Gatsby',
    icon: Gatsby,
    outputDirectory: 'public',
  },
  {
    id: 'other',
    name: 'Other',
    outputDirectory: 'dist',
  },
]

export const STATIC_FRONTEND_NODE_VERSIONS = ['18', '20', '22', '24']

export interface StaticFrontendDetection {
  /** `null` when the folder does not look like a static frontend (an API, a worker...). */
  framework: StaticFrontendFrameworkId | null
  packageManager: StaticFrontendPackageManager
  installCommand: string
  buildCommand: string
  outputDirectory: string
  nodeVersion: string
  /** File each detected value comes from, shown next to the field. */
  sources: {
    framework: string
    packageManager: string
    nodeVersion: string
  }
}

const MONOREPO_REPOSITORIES = ['console']

export function getStaticFrontendFramework(frameworkId?: StaticFrontendFrameworkId | null) {
  return STATIC_FRONTEND_FRAMEWORKS.find(({ id }) => id === frameworkId)
}

function getRepositoryShortName(repositoryName: string) {
  return repositoryName.split('/').pop()?.toLowerCase() ?? ''
}

const includesAny = (value: string, keywords: string[]) => keywords.some((keyword) => value.includes(keyword))

// Short keywords like `cli` or `db` must match a whole word (`client-portal` is a frontend), plural included.
const hasAnyToken = (value: string, keywords: string[]) =>
  value.split(/[^a-z0-9]+/).some((token) => keywords.includes(token) || keywords.includes(token.replace(/s$/, '')))

export function guessStaticFrontendFramework(repositoryName: string): StaticFrontendFrameworkId | null {
  const name = getRepositoryShortName(repositoryName)

  return match<string, StaticFrontendFrameworkId | null>(name)
    .when(
      (value) => includesAny(value, ['api', 'backend', 'engine', 'server', 'worker', 'infra', 'terraform', 'helm']),
      () => null
    )
    .when(
      (value) => hasAnyToken(value, ['operator', 'cli', 'agent', 'lambda', 'db', 'migration']),
      () => null
    )
    .when(
      (value) => value.includes('next') || value.includes('portfolio'),
      () => 'nextjs' as const
    )
    .when(
      (value) => includesAny(value, ['astro', 'docs', 'blog']),
      () => 'astro' as const
    )
    .when(
      (value) => value.includes('nuxt'),
      () => 'nuxt' as const
    )
    .when(
      (value) => value.includes('vue'),
      () => 'vue' as const
    )
    .when(
      (value) => value.includes('angular'),
      () => 'angular' as const
    )
    .when(
      (value) => value.includes('svelte'),
      () => 'sveltekit' as const
    )
    .when(
      (value) => value.includes('gatsby'),
      () => 'gatsby' as const
    )
    .when(
      (value) => includesAny(value, ['console', 'front', 'web', 'app', 'ui', 'site', 'dashboard', 'landing', 'vite']),
      () => 'vite' as const
    )
    .otherwise(() => 'other' as const)
}

export function isMonorepoRepository(repositoryName: string) {
  return MONOREPO_REPOSITORIES.includes(getRepositoryShortName(repositoryName))
}

/** `/`, `./` and `` all mean the repository root; `/apps/web/` becomes `apps/web`. */
export function normalizeRootPath(rootPath: string) {
  return rootPath
    .trim()
    .replace(/^\.?\/+/, '')
    .replace(/\/+$/, '')
}

export function getMockStaticFrontendDetection({
  repositoryName,
  rootPath,
}: {
  repositoryName: string
  rootPath: string
}): StaticFrontendDetection {
  const isMonorepo = isMonorepoRepository(repositoryName)
  const framework = isMonorepo ? 'vite' : guessStaticFrontendFramework(repositoryName)
  const frameworkDetails = getStaticFrontendFramework(framework) ?? getStaticFrontendFramework('other')
  const appName = getRepositoryShortName(repositoryName)
  const appPath = normalizeRootPath(rootPath)
  const isMonorepoApp = isMonorepo && appPath.startsWith('apps/')

  if (isMonorepo) {
    return {
      framework,
      packageManager: 'yarn',
      installCommand: 'yarn install --immutable',
      buildCommand: isMonorepoApp ? 'yarn build' : `npx nx build ${appName}`,
      outputDirectory: isMonorepoApp ? 'dist' : `dist/apps/${appName}`,
      nodeVersion: '20',
      sources: {
        framework: isMonorepoApp ? `${appPath}/vite.config.ts` : `apps/${appName}/vite.config.ts`,
        packageManager: 'yarn.lock',
        nodeVersion: '.nvmrc',
      },
    }
  }

  return {
    framework,
    packageManager: 'npm',
    installCommand: 'npm ci',
    // Runs the repository's own build script, whatever the framework calls underneath.
    buildCommand: 'npm run build',
    outputDirectory: frameworkDetails?.outputDirectory ?? 'dist',
    nodeVersion: '22',
    sources: {
      framework: 'package.json',
      packageManager: 'package-lock.json',
      nodeVersion: 'package.json engines',
    },
  }
}

export function parseDotEnv(content: string): VariableData[] {
  return content
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => {
      const [rawKey, ...rest] = line.replace(/^export\s+/, '').split('=')
      const rawValue = rest.join('=').trim()
      const quoted = rawValue.match(/^(['"])(.*?)\1(\s+#.*)?$/)
      // Unquoted values end at an inline comment: `FOO=bar # note` is `bar`.
      const value = quoted ? quoted[2] : rawValue.replace(/\s+#.*$/, '')
      const key = rawKey.trim()
      return { variable: key, value, isSecret: /SECRET|TOKEN|PASSWORD|KEY/i.test(key) }
    })
    .filter(({ variable }) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(variable))
}

/** Pasted keys replace existing ones with the same name; within the paste, the last value wins. */
export function mergeVariables(current: VariableData[], incoming: VariableData[]) {
  const incomingByKey = new Map(incoming.map((variable) => [variable.variable, variable]))
  return [...current.filter(({ variable }) => variable && !incomingByKey.has(variable)), ...incomingByKey.values()]
}

export function toServiceSlug(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '')
}

/** A bare hostname such as `app.example.com`: no scheme, path, port or spaces. */
export function isValidCustomDomain(domain: string) {
  return /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domain)
}

export function getMockStaticFrontendUrl({
  serviceName,
  environmentId,
}: {
  serviceName: string
  environmentId: string
}) {
  return `https://${toServiceSlug(serviceName) || 'frontend'}-${environmentId.slice(0, 6)}.static.qovery.io`
}
