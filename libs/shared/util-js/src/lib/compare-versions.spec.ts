import { compareVersionsDesc, getVersionSuffix, isSemanticVersion } from './compare-versions'

describe('compareVersionsDesc', () => {
  it('ranks a release above its suffixed variants of the same version', () => {
    expect(['2026.12.0-arm64', '2026.12.0', '2026.10.7', '2026.12.0-amd64'].sort(compareVersionsDesc)).toEqual([
      '2026.12.0',
      '2026.12.0-arm64',
      '2026.12.0-amd64',
      '2026.10.7',
    ])
    expect(['1.0.0-rc.1', '1.0.0', '1.0.0-rc.10', 'v0.9.0'].sort(compareVersionsDesc)).toEqual([
      '1.0.0',
      '1.0.0-rc.10',
      '1.0.0-rc.1',
      'v0.9.0',
    ])
  })

  it('keeps semantic versions before other tags', () => {
    expect(['latest', 'main', '1.2.3', 'v1.10.0'].sort(compareVersionsDesc)).toEqual([
      'v1.10.0',
      '1.2.3',
      'latest',
      'main',
    ])
  })
})

describe('getVersionSuffix', () => {
  it('returns what follows the semantic version, or undefined for other tags', () => {
    expect(getVersionSuffix('2026.12.0')).toBe('')
    expect(getVersionSuffix('v2026.12.0-arm64')).toBe('-arm64')
    expect(getVersionSuffix('main')).toBeUndefined()
    expect(isSemanticVersion('1.2.3-alpine')).toBe(true)
    expect(isSemanticVersion('1.2')).toBe(false)
  })
})
