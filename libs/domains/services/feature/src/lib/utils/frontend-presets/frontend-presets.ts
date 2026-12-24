import Angular from 'devicon/icons/angular/angular-original.svg'
import Astro from 'devicon/icons/astro/astro-original.svg'
import Gatsby from 'devicon/icons/gatsby/gatsby-original.svg'
import NextJS from 'devicon/icons/nextjs/nextjs-original.svg'
import NuxtJS from 'devicon/icons/nuxtjs/nuxtjs-original.svg'
import React from 'devicon/icons/react/react-original.svg'
import Svelte from 'devicon/icons/svelte/svelte-original.svg'
import Vite from 'devicon/icons/vitejs/vitejs-original.svg'
import Vue from 'devicon/icons/vuejs/vuejs-original.svg'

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

export function detectFramework(manifest: { dependencies?: object; devDependencies?: object }) {
  const deps = { ...manifest.dependencies, ...manifest.devDependencies }
  return Object.entries(packages).find(([key]) => Object.prototype.hasOwnProperty.call(deps, key))?.[1] ?? null
}

export function publicManifestUrl(repository: string, branch: string, root: string) {
  const repo = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(repository)
  if (!repo || !branch) return
  const parts = [repo[1], repo[2], ...branch.split('/'), ...root.split('/').filter(Boolean)]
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
