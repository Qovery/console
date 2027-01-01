import {
  type AdvancedSettingContext,
  type ClusterAdvancedSettingDefinition,
  type ClusterAdvancedSettings,
} from 'qovery-typescript-axios'
import { type AdvancedSettingsPageCategory, buildAdvancedSettingsPage } from './build-advanced-settings-page'
import { customizedCount, isShownWhenCustomized, noCustomizedDescription, uncertainDifferCount } from './customized'
import { type DraftAction, draftsReducer } from './setting-drafts'

const NGINX_CPU = 'nginx.vcpu.request_in_milli_cpu'
const TIMEOUT = 'traffic.timeout'
const RETRIES = 'traffic.retries'
const KARPENTER = 'karpenter.enabled'
const MTLS = 'security.mtls'

function definition(
  key: string,
  overrides: Partial<ClusterAdvancedSettingDefinition> = {}
): ClusterAdvancedSettingDefinition {
  return {
    key,
    label: key,
    category: 'traffic',
    topic: 'timeouts',
    kind: 'NUMBER',
    stored_as: 'NUMBER',
    can_be_unset: false,
    cluster_kinds: [],
    secret_fields: [],
    ...overrides,
  }
}

const TOGGLE = { kind: 'TOGGLE', stored_as: 'BOOLEAN', boolean_texts: null } as const

const SETTINGS = [
  definition(TIMEOUT, { default: 60 }),
  definition(RETRIES, { position: 2, default: 3 }),
  definition(KARPENTER, { default: false, ...TOGGLE }),
  definition(MTLS, { default: false, ...TOGGLE }),
  definition(NGINX_CPU, { category: 'nginx_legacy', topic: 'nginx', default: 100 }),
]

const DEFAULTS = { [TIMEOUT]: 60, [RETRIES]: 3, [KARPENTER]: false, [MTLS]: false, [NGINX_CPU]: 100 }

function page(values: Record<string, unknown>, context: AdvancedSettingContext[] = []) {
  return buildAdvancedSettingsPage({
    definitions: {
      categories: [
        { id: 'traffic', title: 'Traffic', topics: [{ id: 'timeouts', title: 'Timeouts' }] },
        { id: 'nginx_legacy', title: 'NGINX', topics: [{ id: 'nginx', title: 'NGINX ingress' }] },
      ],
      settings: SETTINGS,
    },
    context: { settings: [{ key: NGINX_CPU, default: 100, default_uncertain: true }, ...context] },
    values: values as ClusterAdvancedSettings,
    cluster: { cloud_provider: 'AWS', kubernetes: 'MANAGED' },
  })
}

function rowOf(categories: AdvancedSettingsPageCategory[], key: string) {
  const row = categories.flatMap(({ topics }) => topics.flatMap(({ rows }) => rows)).find((r) => r.key === key)
  if (!row) throw new Error(`no row ${key}`)
  return row
}

describe('customizedCount', () => {
  it("is 0 on a new cluster's values", () => {
    expect(customizedCount(page(DEFAULTS))).toBe(0)
    expect(customizedCount(page({}))).toBe(0)
  })

  it('is 1 after one saved difference', () => {
    expect(customizedCount(page({ ...DEFAULTS, [TIMEOUT]: 30 }))).toBe(1)
  })

  it('counts unsupported and locked rows, and a row of Other with a known default', () => {
    const categories = page({ ...DEFAULTS, [KARPENTER]: true, [MTLS]: true, 'unknown.key': 2 }, [
      { key: KARPENTER, editable: false, locked_reason: 'Set when the cluster was created.' },
      { key: MTLS, supported: false },
      { key: 'unknown.key', default: 1 },
    ])

    expect(rowOf(categories, MTLS).unsupported).toBe(true)
    expect(rowOf(categories, KARPENTER).editable).toBe(false)
    expect(customizedCount(categories)).toBe(3)
  })

  it('never counts a row whose default is uncertain', () => {
    expect(customizedCount(page({ ...DEFAULTS, [NGINX_CPU]: 200 }))).toBe(0)
  })

  it('counts each key once', () => {
    const categories = page({ ...DEFAULTS, [TIMEOUT]: 30 })

    expect(customizedCount([...categories, ...categories])).toBe(1)
  })
})

describe('isShownWhenCustomized', () => {
  it('shows a row with an unsaved change, which the count leaves out', () => {
    const categories = page(DEFAULTS)
    const row = rowOf(categories, RETRIES)
    const drafts = draftsReducer({}, { type: 'edit', row, input: { type: 'text', text: '5' } })

    expect(isShownWhenCustomized(drafts)(row)).toBe(true)
    expect(isShownWhenCustomized({})(row)).toBe(false)
    expect(customizedCount(categories)).toBe(0)
  })

  it('keeps showing and counting a customized row reset to its default', () => {
    const categories = page({ ...DEFAULTS, [TIMEOUT]: 30 })
    const row = rowOf(categories, TIMEOUT)
    const reset: DraftAction = { type: 'reset', row }
    const drafts = draftsReducer({}, reset)

    expect(drafts[TIMEOUT]?.parsed).toEqual({ ok: true, value: 60 })
    expect(isShownWhenCustomized(drafts)(row)).toBe(true)
    expect(customizedCount(categories)).toBe(1)
  })

  it('hides a row at its default with no draft', () => {
    const categories = page({ ...DEFAULTS, [TIMEOUT]: 30 })

    expect(isShownWhenCustomized({})(rowOf(categories, TIMEOUT))).toBe(true)
    expect(isShownWhenCustomized({})(rowOf(categories, RETRIES))).toBe(false)
  })
})

describe('uncertainDifferCount', () => {
  it(`counts ${NGINX_CPU} when it differs from the default for new clusters`, () => {
    expect(uncertainDifferCount(page({ ...DEFAULTS, [NGINX_CPU]: 200 }))).toBe(1)
  })

  it('is 0 when the uncertain row has the default for new clusters', () => {
    expect(uncertainDifferCount(page(DEFAULTS))).toBe(0)
  })

  it('leaves out rows whose default is certain', () => {
    expect(uncertainDifferCount(page({ ...DEFAULTS, [TIMEOUT]: 30 }))).toBe(0)
  })

  it('counts each key once', () => {
    const categories = page({ ...DEFAULTS, [NGINX_CPU]: 200 })

    expect(uncertainDifferCount([...categories, ...categories])).toBe(1)
  })
})

describe('noCustomizedDescription', () => {
  it.each([
    [0, 'Every setting has its default value.'],
    [1, "No setting differs from this cluster's default. 1 setting differs from the default for new clusters."],
    [4, "No setting differs from this cluster's default. 4 settings differ from the default for new clusters."],
  ])('reads for %i settings that differ from the default for new clusters', (count, text) => {
    expect(noCustomizedDescription(count)).toBe(text)
  })
})
