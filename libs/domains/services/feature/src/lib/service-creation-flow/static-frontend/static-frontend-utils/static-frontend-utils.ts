import { type VariableData } from '@qovery/shared/interfaces'

// Match the input constraints of AWS/static-frontend/default/1.0.0 before creating the Build.
export function getBucketNameError(name: string) {
  if (name.startsWith('xn--')) return 'Cannot start with xn--.'
  if (name.endsWith('-s3alias')) return 'Cannot end with -s3alias.'
  if (name.startsWith('-') || name.endsWith('-')) return 'Cannot start or end with a hyphen.'
  if (!/^[a-z0-9-]{3,54}$/.test(name)) return 'Use 3–54 lowercase letters, numbers or hyphens.'
  return undefined
}

export const validSiteFolder = (path: string) =>
  path.length <= 255 &&
  path.startsWith('/') &&
  path
    .slice(1)
    .split('/')
    .every((part) => /^\.?[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(part))

export function validDockerfilePath(path: string) {
  if (path.includes('\\') || Array.from(path).some((char) => char.charCodeAt(0) < 32)) return false
  return path.split('/').every((part) => part.trim() && part !== '.' && part !== '..')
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
  for (const { variable, isSecret } of current) {
    const replacement = incomingByKey.get(variable)
    if (isSecret && replacement) incomingByKey.set(variable, { ...replacement, isSecret: true })
  }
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
