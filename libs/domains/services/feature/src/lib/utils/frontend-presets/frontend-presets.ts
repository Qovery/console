import { type IconURI, ServiceIcons } from '../../service-icon/service-icon'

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
export interface StaticFrontendFramework {
  id: StaticFrontendFrameworkId
  name: string
  icon?: string
  iconUri?: IconURI
  outputDirectory: string
}

function frameworkIcon(iconUri: IconURI) {
  return { iconUri, icon: ServiceIcons[iconUri].icon }
}

export const STATIC_FRONTEND_FRAMEWORKS: StaticFrontendFramework[] = [
  {
    id: 'vite',
    name: 'Vite',
    ...frameworkIcon('app://qovery-console/vite'),
    outputDirectory: 'dist',
  },
  {
    id: 'create-react-app',
    name: 'Create React App',
    ...frameworkIcon('app://qovery-console/react'),
    outputDirectory: 'build',
  },
  {
    id: 'nextjs',
    name: 'Next.js (static export)',
    ...frameworkIcon('app://qovery-console/nextjs'),
    outputDirectory: 'out',
  },
  {
    id: 'astro',
    name: 'Astro',
    ...frameworkIcon('app://qovery-console/astro'),
    outputDirectory: 'dist',
  },
  {
    id: 'angular',
    name: 'Angular',
    ...frameworkIcon('app://qovery-console/angular'),
    outputDirectory: 'dist',
  },
  {
    id: 'vue',
    name: 'Vue',
    ...frameworkIcon('app://qovery-console/vue'),
    outputDirectory: 'dist',
  },
  {
    id: 'nuxt',
    name: 'Nuxt (static)',
    ...frameworkIcon('app://qovery-console/nuxtjs'),
    outputDirectory: '.output/public',
  },
  {
    id: 'sveltekit',
    name: 'SvelteKit (static)',
    ...frameworkIcon('app://qovery-console/svelte'),
    outputDirectory: 'build',
  },
  {
    id: 'gatsby',
    name: 'Gatsby',
    ...frameworkIcon('app://qovery-console/gatsby'),
    outputDirectory: 'public',
  },
  {
    id: 'other',
    name: 'Other',
    outputDirectory: 'dist',
  },
]

const packages: Record<string, StaticFrontendFrameworkId> = {
  next: 'nextjs',
  nuxt: 'nuxt',
  astro: 'astro',
  '@sveltejs/kit': 'sveltekit',
  gatsby: 'gatsby',
  '@angular/core': 'angular',
  'react-scripts': 'create-react-app',
  vue: 'vue',
  vite: 'vite',
}

interface PackageManifest {
  dependencies?: object
  devDependencies?: object
}

export function detectFramework(manifest: PackageManifest) {
  const deps = { ...manifest.dependencies, ...manifest.devDependencies }
  return Object.entries(packages).find(([key]) => Object.prototype.hasOwnProperty.call(deps, key))?.[1] ?? null
}

export function detectFrontend(manifest: PackageManifest) {
  const framework = detectFramework(manifest)
  // React identifies the UI, but it doesn't imply a Create React App build or a /build output folder.
  const isReact =
    (framework === 'vite' || !framework) &&
    (Object.prototype.hasOwnProperty.call(manifest.dependencies ?? {}, 'react') ||
      Object.prototype.hasOwnProperty.call(manifest.devDependencies ?? {}, 'react'))
  const iconUri: IconURI | undefined = isReact
    ? 'app://qovery-console/react'
    : STATIC_FRONTEND_FRAMEWORKS.find(({ id }) => id === framework)?.iconUri
  return { framework, iconUri }
}

export function githubRepositoryPath(repository: string) {
  const repo = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(repository)
  if (!repo || repo.slice(1).some((part) => part === '.' || part === '..')) return
  return repo[1] + '/' + repo[2]
}

export function publicManifestUrl(repository: string, branch: string, root: string) {
  const repo = githubRepositoryPath(repository)
  if (!repo || !branch) return
  const parts = [...repo.split('/'), ...branch.split('/'), ...root.split('/').filter(Boolean)]
  if (parts.some((part) => !part || part === '.' || part === '..')) return
  return 'https://raw.githubusercontent.com/' + parts.map(encodeURIComponent).join('/') + '/package.json'
}

// Only infer a path for an explicit copy into the document root of the final Nginx stage.
export function detectNginxOutput(dockerfile: string) {
  // Docker removes full-line comments before joining continued instructions.
  const instructions = dockerfile.replace(/^[ \t]*#.*\r?\n/gm, '').replace(/\\[ \t]*\r?\n/g, '')
  const stages = instructions.split(/^\s*FROM\s+/im)
  const finalStage = stages.at(-1)
  if (stages.length < 2 || !finalStage || !/^(?:--platform=\S+[ \t]+)?nginx(?:[:@]\S+)?(?:\s|$)/i.test(finalStage))
    return

  for (const [, args] of finalStage.matchAll(/^[ \t]*COPY[ \t]+(?:--\S+[ \t]+)*(.+)$/gim)) {
    const paths = args.trim()
    try {
      const entries: unknown = paths.startsWith('[') ? JSON.parse(paths) : paths.split(/\s+/)
      if (!Array.isArray(entries) || entries.length < 2 || !entries.every((entry) => typeof entry === 'string'))
        continue
      if (/^\/usr\/share\/nginx\/html\/?$/.test(entries.at(-1) ?? '')) return '/usr/share/nginx/html'
    } catch {
      // Ignore malformed JSON and check the next COPY instruction.
      continue
    }
  }
}
