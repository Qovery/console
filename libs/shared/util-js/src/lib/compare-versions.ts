const semanticVersion = /^v?(\d+\.\d+\.\d+)(.*)$/

export function isSemanticVersion(version: string): boolean {
  return semanticVersion.test(version)
}

export function getVersionSuffix(version: string): string | undefined {
  return version.match(semanticVersion)?.[2]
}

function compareWithLocale(a: string, b: string): number {
  return b.replace(/^v/i, '').localeCompare(a.replace(/^v/i, ''), undefined, { numeric: true })
}

export function compareVersionsDesc(a: string, b: string): number {
  const aMatch = a.match(semanticVersion)
  const bMatch = b.match(semanticVersion)

  if (aMatch && bMatch) {
    const [, aCore, aSuffix] = aMatch
    const [, bCore, bSuffix] = bMatch
    if (compareWithLocale(aCore, bCore) === 0) {
      if (aSuffix === '' && bSuffix.startsWith('-')) return -1
      if (bSuffix === '' && aSuffix.startsWith('-')) return 1
    }
    return compareWithLocale(a, b)
  }
  if (aMatch) return -1
  if (bMatch) return 1
  return a.localeCompare(b)
}
