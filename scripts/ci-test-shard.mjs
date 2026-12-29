import { createProjectGraphAsync } from '@nx/devkit'
import { globSync } from 'node:fs'

// Assign entire projects so each Jest coverage directory belongs to just one runner.
export function splitTestProjects(projects, count) {
  if (!Number.isInteger(count) || count < 1 || count > projects.length) {
    throw new Error('Each shard needs at least one test project')
  }

  const shards = Array.from({ length: count }, () => ({ weight: 0, names: [] }))
  const ordered = projects.toSorted((a, b) => b.files - a.files || a.name.localeCompare(b.name, 'en'))
  for (const { name, files } of ordered) {
    const shard = shards.reduce((lightest, current) => (current.weight < lightest.weight ? current : lightest))
    shard.names.push(name)
    // Even projects with no specs pay the Jest startup cost.
    shard.weight += files + 1
  }
  return shards.map((shard) => shard.names)
}

if (import.meta.main) {
  const [index, count] = process.argv.slice(2).map(Number)
  const { nodes } = await createProjectGraphAsync()
  const projects = Object.values(nodes)
    .filter(({ data }) => data.targets?.test)
    .map(({ name, data }) => ({
      name,
      files: globSync('**/*.{spec,test}.{js,jsx,ts,tsx}', { cwd: data.root, exclude: ['**/node_modules/**'] }).length,
    }))

  const shard = splitTestProjects(projects, count)[index]
  if (!shard?.length) throw new Error('Invalid test shard index')
  console.log(shard.join(','))
}
