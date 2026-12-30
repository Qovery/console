import {
  type AdvancedSettingCategory,
  type AdvancedSettingContext,
  type Cluster,
  type ClusterAdvancedSettingDefinition,
  type ClusterAdvancedSettings,
} from 'qovery-typescript-axios'
import {
  type AdvancedSettingsPageCategory,
  type BuildAdvancedSettingsPageInput,
  buildAdvancedSettingsPage,
  categoryHash,
} from './build-advanced-settings-page'
import { MASKED_SECRET, NOT_SET } from './setting-value-text'

const CATEGORIES: AdvancedSettingCategory[] = [
  {
    id: 'traffic',
    title: 'Traffic',
    topics: [
      { id: 'timeouts_and_retries', title: 'Timeouts and retries', description: 'How long requests wait.' },
      { id: 'certificates', title: 'Certificates', description: 'What HTTPS serves.' },
    ],
  },
  {
    id: 'security_and_access',
    title: 'Security and access',
    topics: [{ id: 'network_isolation', title: 'Network isolation', description: 'Who reaches what.' }],
  },
  {
    id: 'nginx_legacy',
    title: 'NGINX',
    topics: [{ id: 'nginx', title: 'NGINX ingress', description: 'The legacy ingress.' }],
  },
]

const EKS_CLUSTER: Pick<Cluster, 'cloud_provider' | 'kubernetes'> = { cloud_provider: 'AWS', kubernetes: 'MANAGED' }

function definition(
  key: string,
  overrides: Partial<ClusterAdvancedSettingDefinition> = {}
): ClusterAdvancedSettingDefinition {
  return {
    key,
    label: `Label of ${key}`,
    summary: `Summary of ${key}`,
    category: 'traffic',
    topic: 'timeouts_and_retries',
    position: 1,
    default: null,
    cluster_kinds: [],
    secret_fields: [],
    docs_url: null,
    ...overrides,
  }
}

function build({
  settings = [],
  context = [],
  values = {},
  cluster = EKS_CLUSTER,
}: {
  settings?: ClusterAdvancedSettingDefinition[]
  context?: AdvancedSettingContext[]
  values?: Record<string, unknown>
  cluster?: BuildAdvancedSettingsPageInput['cluster']
}) {
  return buildAdvancedSettingsPage({
    definitions: { categories: CATEGORIES, settings },
    context: { settings: context },
    values: values as ClusterAdvancedSettings,
    cluster,
  })
}

function rowKeys(categories: AdvancedSettingsPageCategory[]) {
  return categories.flatMap(({ topics }) => topics.flatMap(({ rows }) => rows.map(({ key }) => key)))
}

function row(categories: AdvancedSettingsPageCategory[], key: string) {
  return categories.flatMap(({ topics }) => topics.flatMap(({ rows }) => rows)).find((r) => r.key === key)
}

describe('buildAdvancedSettingsPage', () => {
  it('keeps the API order of categories and topics, and sorts rows by position', () => {
    const page = build({
      settings: [
        definition('nginx.timeout', { category: 'nginx_legacy', topic: 'nginx', position: 1 }),
        definition('envoy.certificate', { topic: 'certificates', position: 2 }),
        definition('envoy.retries', { position: 5 }),
        definition('network.isolation.enabled', {
          category: 'security_and_access',
          topic: 'network_isolation',
          position: 4,
        }),
        definition('envoy.timeout', { position: 3 }),
      ],
    })

    expect(page.map(({ id }) => id)).toEqual(['traffic', 'security_and_access', 'nginx_legacy'])
    expect(page[0].topics.map(({ id }) => id)).toEqual(['timeouts_and_retries', 'certificates'])
    expect(page[0].topics[0].rows.map(({ key }) => key)).toEqual(['envoy.timeout', 'envoy.retries'])
    expect(page[0].topics[0]).toMatchObject({ title: 'Timeouts and retries', description: 'How long requests wait.' })
    expect(page[0]).toMatchObject({ title: 'Traffic', hash: 'traffic', isOther: false })
  })

  it('makes one row per key of the definitions and of the values', () => {
    const page = build({
      settings: [definition('envoy.timeout', { default: 60 })],
      values: { 'envoy.retries': 3 },
    })

    expect(rowKeys(page).sort()).toEqual(['envoy.retries', 'envoy.timeout'])
  })

  it('puts a value with no definition in Other, last, after NGINX, with the key as label', () => {
    const page = build({
      settings: [definition('nginx.timeout', { category: 'nginx_legacy', topic: 'nginx' })],
      values: { 'nginx.timeout': 30, 'unknown.key': 'on' },
    })

    expect(page.map(({ hash }) => hash)).toEqual(['nginx-legacy', 'other'])
    expect(page[1]).toMatchObject({ title: 'Other', isOther: true, count: 1 })
    expect(page[1].topics).toHaveLength(1)
    expect(page[1].topics[0].title).toBeUndefined()
    expect(page[1].topics[0].rows[0]).toMatchObject({ key: 'unknown.key', label: 'unknown.key', valueText: 'on' })
  })

  it('puts a definition with no category or an unknown category in Other, with the key as label', () => {
    const page = build({
      settings: [
        definition('no.category', { category: undefined, position: 2 }),
        definition('future.category', { category: 'future_category', position: 1 }),
      ],
    })

    expect(page).toHaveLength(1)
    expect(page[0].isOther).toBe(true)
    expect(page[0].topics[0].rows.map(({ key, label }) => [key, label])).toEqual([
      ['future.category', 'future.category'],
      ['no.category', 'no.category'],
    ])
  })

  it('keeps the rows of two categories that share a topic id in their own category', () => {
    const page = buildAdvancedSettingsPage({
      definitions: {
        categories: [
          { id: 'traffic', title: 'Traffic', topics: [{ id: 'general', title: 'General' }] },
          { id: 'observability', title: 'Observability', topics: [{ id: 'general', title: 'General' }] },
        ],
        settings: [
          definition('envoy.timeout', { category: 'traffic', topic: 'general', position: 1 }),
          definition('envoy.retries', { category: 'traffic', topic: 'general', position: 2 }),
          definition('loki.log_retention_in_week', { category: 'observability', topic: 'general' }),
        ],
      },
      context: { settings: [] },
      values: {} as ClusterAdvancedSettings,
      cluster: EKS_CLUSTER,
    })

    expect(page.map(({ id, count }) => [id, count])).toEqual([
      ['traffic', 2],
      ['observability', 1],
    ])
    expect(rowKeys([page[0]])).toEqual(['envoy.timeout', 'envoy.retries'])
    expect(rowKeys([page[1]])).toEqual(['loki.log_retention_in_week'])
  })

  it('puts a definition of a known category and an unknown topic in an untitled last group', () => {
    const page = build({
      settings: [
        definition('envoy.timeout'),
        definition('envoy.future', { topic: 'future_topic' }),
        definition('envoy.no_topic', { topic: undefined, position: 2 }),
      ],
    })

    expect(page).toHaveLength(1)
    const [titled, untitled] = page[0].topics
    expect(titled.rows.map(({ key }) => key)).toEqual(['envoy.timeout'])
    expect(untitled.id).toBeUndefined()
    expect(untitled.title).toBeUndefined()
    expect(untitled.rows.map(({ key }) => key)).toEqual(['envoy.future', 'envoy.no_topic'])
    expect(untitled.rows[0].label).toBe('Label of envoy.future')
  })

  it("shows the context's default for a key with no value, else the definition's", () => {
    const page = build({
      settings: [
        definition('envoy.timeout', { default: 60, unit: 'seconds' }),
        definition('envoy.retries', { default: 2, position: 2 }),
      ],
      context: [{ key: 'envoy.timeout', default: 120 }],
    })

    expect(row(page, 'envoy.timeout')?.valueText).toBe('120 seconds')
    expect(row(page, 'envoy.retries')?.valueText).toBe('2')
  })

  it('shows the locked reason, never the default, for a key with no value that cannot be edited', () => {
    const page = build({
      settings: [definition('loki.log_retention_in_week', { default: 12, unit: 'weeks' })],
      context: [
        {
          key: 'loki.log_retention_in_week',
          editable: false,
          locked_reason: 'Managed outside Qovery on this cluster',
        },
      ],
    })

    expect(row(page, 'loki.log_retention_in_week')?.valueText).toBe('Managed outside Qovery on this cluster')
    expect(JSON.stringify(page)).not.toContain('12 weeks')
  })

  it('shows Not set, never the default, for a key with no value that cannot be edited and has no locked reason', () => {
    const page = build({
      settings: [definition('loki.log_retention_in_week', { default: 12, unit: 'weeks' })],
      context: [{ key: 'loki.log_retention_in_week', editable: false, locked_reason: null }],
    })

    expect(row(page, 'loki.log_retention_in_week')?.valueText).toBe(NOT_SET)
    expect(JSON.stringify(page)).not.toContain('12 weeks')
  })

  it('shows the value of a locked key that has one', () => {
    const page = build({
      settings: [definition('loki.log_retention_in_week', { default: 12, unit: 'weeks' })],
      context: [{ key: 'loki.log_retention_in_week', editable: false, locked_reason: 'Set at creation' }],
      values: { 'loki.log_retention_in_week': 4 },
    })

    expect(row(page, 'loki.log_retention_in_week')?.valueText).toBe('4 weeks')
  })

  describe('unsupported keys', () => {
    const settings = [definition('karpenter.enabled', { default: false })]

    it('hides a key the context says is unsupported while its value is the default', () => {
      const page = build({
        settings,
        context: [{ key: 'karpenter.enabled', supported: false, unsupported_reason: 'Only with Karpenter.' }],
        values: { 'karpenter.enabled': false },
      })

      expect(page).toEqual([])
    })

    it('hides an unsupported key with no value', () => {
      const page = build({ settings, context: [{ key: 'karpenter.enabled', supported: false }] })

      expect(page).toEqual([])
    })

    it("shows an unsupported key whose value differs from the default, with the API's reason", () => {
      const page = build({
        settings,
        context: [{ key: 'karpenter.enabled', supported: false, unsupported_reason: 'Only with Karpenter.' }],
        values: { 'karpenter.enabled': true },
      })

      expect(row(page, 'karpenter.enabled')).toMatchObject({
        valueText: 'On',
        unsupported: true,
        unsupportedReason: 'Only with Karpenter.',
      })
    })

    it('compares lists and objects to the default by content', () => {
      const listSettings = [definition('aws.cloudwatch.eks_logs_types', { default: ['api', 'audit'] })]
      const context = [{ key: 'aws.cloudwatch.eks_logs_types', supported: false }]

      expect(
        build({ settings: listSettings, context, values: { 'aws.cloudwatch.eks_logs_types': ['api', 'audit'] } })
      ).toEqual([])
      expect(
        rowKeys(build({ settings: listSettings, context, values: { 'aws.cloudwatch.eks_logs_types': ['api'] } }))
      ).toEqual(['aws.cloudwatch.eks_logs_types'])

      const objectSettings = [
        definition('nginx.controller.resources', { default: { cpu: '100m', limits: { memory: '256Mi' } } }),
      ]
      const objectContext = [{ key: 'nginx.controller.resources', supported: false }]

      expect(
        build({
          settings: objectSettings,
          context: objectContext,
          values: { 'nginx.controller.resources': { cpu: '100m', limits: { memory: '256Mi' } } },
        })
      ).toEqual([])
      expect(
        rowKeys(
          build({
            settings: objectSettings,
            context: objectContext,
            values: { 'nginx.controller.resources': { cpu: '100m', limits: { memory: '512Mi' } } },
          })
        )
      ).toEqual(['nginx.controller.resources'])
    })

    it('writes no reason of its own when the API gives none', () => {
      const page = build({
        settings,
        context: [{ key: 'karpenter.enabled', supported: false, unsupported_reason: null }],
        values: { 'karpenter.enabled': true },
      })

      expect(row(page, 'karpenter.enabled')).toMatchObject({ unsupported: true, unsupportedReason: undefined })
    })

    it('leaves a supported key alone', () => {
      const page = build({ settings, values: { 'karpenter.enabled': false } })

      expect(row(page, 'karpenter.enabled')).toMatchObject({ unsupported: false, unsupportedReason: undefined })
    })
  })

  describe('cluster_kinds rule', () => {
    const settings = [
      definition('network.isolation.enabled', {
        category: 'security_and_access',
        topic: 'network_isolation',
        default: false,
        cluster_kinds: ['EKS', 'GKE'],
      }),
    ]

    it('hides a key whose kinds leave the cluster out while its value is the default', () => {
      const page = build({
        settings,
        values: { 'network.isolation.enabled': false },
        cluster: { cloud_provider: 'SCW', kubernetes: 'MANAGED' },
      })

      expect(page).toEqual([])
    })

    it('shows it as unsupported, with no reason, when its value differs from the default', () => {
      const page = build({
        settings,
        values: { 'network.isolation.enabled': true },
        cluster: { cloud_provider: 'SCW', kubernetes: 'MANAGED' },
      })

      expect(row(page, 'network.isolation.enabled')).toMatchObject({ unsupported: true, unsupportedReason: undefined })
    })

    it('shows the key on a kind it lists', () => {
      const page = build({ settings, values: { 'network.isolation.enabled': false }, cluster: EKS_CLUSTER })

      expect(row(page, 'network.isolation.enabled')).toMatchObject({ unsupported: false })
    })

    it('leaves the context alone to decide on a cluster whose kind is unknown', () => {
      const page = build({
        settings,
        values: { 'network.isolation.enabled': false },
        cluster: { cloud_provider: 'HETZNER', kubernetes: 'SELF_MANAGED' },
      })

      expect(row(page, 'network.isolation.enabled')).toMatchObject({ unsupported: false })
    })

    it('applies to every kind when the definition lists none', () => {
      const page = build({
        settings: [definition('envoy.timeout', { cluster_kinds: [] })],
        cluster: { cloud_provider: 'SCW', kubernetes: 'MANAGED' },
      })

      expect(row(page, 'envoy.timeout')?.unsupported).toBe(false)
    })
  })

  it('drops topics and categories with no row, and counts the rows shown', () => {
    const page = build({
      settings: [
        definition('envoy.timeout', { position: 1 }),
        definition('envoy.retries', { position: 2 }),
        definition('envoy.certificate', { topic: 'certificates', position: 3 }),
        definition('karpenter.enabled', { topic: 'certificates', default: false, position: 4 }),
        definition('network.isolation.enabled', { category: 'security_and_access', topic: 'network_isolation' }),
      ],
      context: [
        { key: 'karpenter.enabled', supported: false },
        { key: 'network.isolation.enabled', supported: false },
      ],
    })

    expect(page.map(({ id }) => id)).toEqual(['traffic'])
    expect(page[0].topics.map(({ id }) => id)).toEqual(['timeouts_and_retries', 'certificates'])
    expect(page[0].count).toBe(3)
  })

  it('carries the definition summary and docs link', () => {
    const page = build({
      settings: [definition('envoy.timeout', { docs_url: 'https://example.com/docs/envoy-timeout' })],
    })

    expect(row(page, 'envoy.timeout')).toMatchObject({
      label: 'Label of envoy.timeout',
      description: 'Summary of envoy.timeout',
      docsUrl: 'https://example.com/docs/envoy-timeout',
    })
  })

  it('reads an empty value as Not set', () => {
    const page = build({
      settings: [definition('envoy.default_backend.tag')],
      values: { 'envoy.default_backend.tag': '' },
    })

    expect(row(page, 'envoy.default_backend.tag')?.valueText).toBe(NOT_SET)
  })

  it('never puts a tls_key value in its output', () => {
    const fakeKey = 'fake-tls-key-not-a-real-secret'
    const page = build({
      settings: [definition('envoy.custom_certificate', { topic: 'certificates', secret_fields: ['tls_key'] })],
      values: { 'envoy.custom_certificate': { tls_crt: 'fake-tls-crt', tls_key: fakeKey } },
    })

    expect(JSON.stringify(page)).not.toContain(fakeKey)
    expect(row(page, 'envoy.custom_certificate')?.valueText).toBe(
      `{"tls_crt":"fake-tls-crt","tls_key":"${MASKED_SECRET}"}`
    )
  })
})

describe('categoryHash', () => {
  it('replaces underscores with dashes', () => {
    expect(categoryHash('security_and_access')).toBe('security-and-access')
    expect(categoryHash('traffic')).toBe('traffic')
  })

  it('gives Other the other hash', () => {
    const page = build({ values: { 'unknown.key': 1 } })

    expect(page[0].hash).toBe('other')
  })
})
