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
  POPULAR_CATEGORY_HASH,
  buildAdvancedSettingsPage,
  categoryHashes,
  filterRows,
  popularRows,
} from './build-advanced-settings-page'
import { CPU_THRESHOLD, IMAGE_RETENTION, LOG_RETENTION } from './number-fixtures'
import { CLUSTER_PROFILE, KAPSULE_ONLY_REASON, MIRRORING_MODE, ZONES_COUNT } from './setting-choices.fixtures'
import { TERRAFORM_PROVIDER } from './setting-notes'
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

  it('shows Not set with the locked reason, never the default, for a key with no value that cannot be edited', () => {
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

    expect(row(page, 'loki.log_retention_in_week')).toMatchObject({
      valueText: NOT_SET,
      lockedReason: 'Managed outside Qovery on this cluster',
    })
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

  it('formats a number field, locked or not, with its shown unit and plain time', () => {
    const page = build({
      settings: [
        { ...LOG_RETENTION, category: 'traffic', topic: 'timeouts_and_retries' },
        { ...CPU_THRESHOLD, category: 'traffic', topic: 'timeouts_and_retries', position: 2 },
        { ...IMAGE_RETENTION, category: 'traffic', topic: 'timeouts_and_retries', position: 3 },
      ],
      context: [{ key: LOG_RETENTION.key, editable: false, locked_reason: 'Set at creation' }],
      values: { [LOG_RETENTION.key]: 12, [CPU_THRESHOLD.key]: 0.8, [IMAGE_RETENTION.key]: 2592000 },
    })

    expect(row(page, LOG_RETENTION.key)).toMatchObject({
      valueText: '12 weeks (about 3 months)',
      editable: false,
      lockedReason: 'Set at creation',
    })
    expect(row(page, CPU_THRESHOLD.key)).toMatchObject({ valueText: '80%', editable: true })
    expect(row(page, IMAGE_RETENTION.key)?.valueText).toBe('30 days (about 1 month)')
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

  it('reads an empty text as a value, and only a missing one as Not set', () => {
    const page = build({
      settings: [definition('envoy.default_backend.tag'), definition('envoy.default_backend.image', { position: 2 })],
      values: { 'envoy.default_backend.tag': '' },
    })

    expect(row(page, 'envoy.default_backend.tag')?.valueText).toBe('""')
    expect(row(page, 'envoy.default_backend.image')?.valueText).toBe(NOT_SET)
  })

  it('reads a BOOLEAN_TEXT value as On or Off', () => {
    const page = build({
      settings: [
        definition('aws.eks.vpc_cni.enable_policy_event_logs', {
          kind: 'TOGGLE',
          stored_as: 'BOOLEAN_TEXT',
          boolean_texts: { on: 'true', off: 'false' },
        }),
      ],
      values: { 'aws.eks.vpc_cni.enable_policy_event_logs': 'true' },
    })

    expect(row(page, 'aws.eks.vpc_cni.enable_policy_event_logs')?.valueText).toBe('On')
  })

  describe('typed row model', () => {
    const toggle = definition('nginx.default_backend.enabled', {
      kind: 'TOGGLE',
      stored_as: 'BOOLEAN',
      can_be_unset: true,
      default: null,
      details: 'First paragraph.\n\nSecond paragraph.',
      use_case: 'When the default backend is needed.',
    })

    it('carries the saved value, the default, the definition, the details and the use case', () => {
      const page = build({ settings: [toggle], values: { 'nginx.default_backend.enabled': true } })

      expect(row(page, 'nginx.default_backend.enabled')).toMatchObject({
        saved: true,
        default: { known: true, value: null, uncertain: false },
        definition: toggle,
        editable: true,
        lockedReason: undefined,
        details: 'First paragraph.\n\nSecond paragraph.',
        useCase: 'When the default backend is needed.',
      })
    })

    it('reads an empty details or use case as absent', () => {
      const page = build({ settings: [definition('envoy.timeout', { details: '', use_case: '' })] })

      expect(row(page, 'envoy.timeout')).toMatchObject({ details: undefined, useCase: undefined })
    })

    it('takes the saved value from the default while the key has none', () => {
      const page = build({
        settings: [definition('envoy.timeout', { stored_as: 'NUMBER', default: 60 })],
        context: [{ key: 'envoy.timeout', default: 120, default_uncertain: true }],
      })

      expect(row(page, 'envoy.timeout')).toMatchObject({
        saved: 120,
        default: { known: true, value: 120, uncertain: true },
      })
    })

    it('reads a null default on a key that cannot be unset as unknown', () => {
      const page = build({ settings: [definition('envoy.replicas', { stored_as: 'NUMBER', can_be_unset: false })] })

      expect(row(page, 'envoy.replicas')).toMatchObject({ saved: null, default: { known: false } })
    })

    it('makes a row read only when the context locks it, with its reason', () => {
      const page = build({
        settings: [toggle],
        context: [{ key: 'nginx.default_backend.enabled', editable: false, locked_reason: 'Set at creation' }],
        values: { 'nginx.default_backend.enabled': true },
      })

      expect(row(page, 'nginx.default_backend.enabled')).toMatchObject({
        editable: false,
        lockedReason: 'Set at creation',
      })
    })

    it('carries the unmet requirements, the last change and both sides of a conflict', () => {
      const unmet = { key: 'karpenter.enabled', label: 'Karpenter', needed_value: true, scope: 'CLUSTER' }
      const lastChange = { changed_at: '2026-01-01T00:00:00Z', origin: TERRAFORM_PROVIDER }
      const page = build({
        settings: [
          definition('aws.vpc.enable_static_ip', { conflicts_with: ['aws.vpc.custom_vpc_subnets'] }),
          definition('aws.vpc.custom_vpc_subnets', { position: 2 }),
        ],
        context: [{ key: 'aws.vpc.enable_static_ip', unmet_requirements: [unmet], last_change: lastChange }],
      })

      expect(row(page, 'aws.vpc.enable_static_ip')).toMatchObject({
        unmetRequirements: [unmet],
        lastChange,
        conflictsWith: ['aws.vpc.custom_vpc_subnets'],
      })
      expect(row(page, 'aws.vpc.custom_vpc_subnets')).toMatchObject({
        unmetRequirements: [],
        lastChange: undefined,
        conflictsWith: ['aws.vpc.enable_static_ip'],
      })
    })

    it('makes unsupported, undescribed, list and object rows read only', () => {
      const page = build({
        settings: [
          { ...toggle, default: false },
          definition('aws.cloudwatch.eks_logs_types', { stored_as: 'TEXT_LIST', position: 2 }),
          definition('nginx.controller.resources', { stored_as: 'OBJECT', position: 3 }),
          definition('envoy.timeout', { stored_as: 'NUMBER', position: 4 }),
        ],
        context: [{ key: 'nginx.default_backend.enabled', supported: false }],
        values: { 'nginx.default_backend.enabled': true, 'unknown.key': 'on' },
      })

      expect(row(page, 'nginx.default_backend.enabled')?.editable).toBe(false)
      expect(row(page, 'aws.cloudwatch.eks_logs_types')?.editable).toBe(false)
      expect(row(page, 'nginx.controller.resources')?.editable).toBe(false)
      expect(row(page, 'unknown.key')).toMatchObject({ editable: false, definition: undefined })
      expect(row(page, 'envoy.timeout')?.editable).toBe(true)
    })

    describe('choice rows', () => {
      const profile = { ...CLUSTER_PROFILE, category: 'traffic', topic: 'timeouts_and_retries' }
      const zones = { ...ZONES_COUNT, category: 'traffic', topic: 'timeouts_and_retries', position: 2 }

      it('makes a CHOICE row editable, and reads its value as the choice title', () => {
        const page = build({ settings: [profile, zones], values: { 'cluster.profile': 'ExtraLarge' } })

        expect(row(page, 'cluster.profile')).toMatchObject({
          editable: true,
          saved: 'ExtraLarge',
          valueText: 'Extra large',
        })
        expect(row(page, 'cluster.zones_count')).toMatchObject({ saved: 3, valueText: '3' })
      })

      it('reads a locked choice as its title, an unknown value as it is', () => {
        const page = build({
          settings: [profile, zones],
          context: [
            { key: 'cluster.zones_count', editable: false, locked_reason: 'Set before the first deployment.' },
            { key: 'cluster.profile', editable: false },
          ],
          values: { 'cluster.zones_count': 2, 'cluster.profile': 'Forbidden' },
        })

        expect(row(page, 'cluster.zones_count')).toMatchObject({ editable: false, valueText: '2' })
        expect(row(page, 'cluster.profile')).toMatchObject({ editable: false, valueText: 'Forbidden' })
      })

      it('passes the refused choices of the context onto the row', () => {
        const page = build({
          settings: [{ ...MIRRORING_MODE, category: 'traffic', topic: 'timeouts_and_retries' }, profile],
          context: [
            {
              key: 'registry.mirroring_mode',
              unsupported_choices: [{ value: 'Disabled', unsupported_reason: KAPSULE_ONLY_REASON }],
            },
          ],
        })

        expect(row(page, 'registry.mirroring_mode')?.unsupportedChoices).toEqual([
          { value: 'Disabled', reason: KAPSULE_ONLY_REASON },
        ])
        expect(row(page, 'cluster.profile')?.unsupportedChoices).toEqual([])
      })
    })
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
    expect(row(page, 'envoy.custom_certificate')?.saved).toEqual({ tls_crt: 'fake-tls-crt', tls_key: MASKED_SECRET })
  })
})

describe('categoryHashes', () => {
  it('replaces underscores with dashes', () => {
    expect(categoryHashes(['security_and_access', 'traffic'])).toEqual(['security-and-access', 'traffic'])
  })

  it('gives Other the other hash', () => {
    const page = build({ values: { 'unknown.key': 1 } })

    expect(page[0].hash).toBe('other')
  })

  it.each(['popular', 'all', 'other'])('numbers a category id that would take the reserved %s hash', (id) => {
    expect(categoryHashes([id])).toEqual([`${id}-2`])
  })

  it('leaves an id that only starts with a reserved hash alone', () => {
    expect(categoryHashes(['popular_settings'])).toEqual(['popular-settings'])
  })

  it.each([
    [
      ['popular', 'popular_category', 'popular_2'],
      ['popular-2', 'popular-category', 'popular-2-2'],
    ],
    [
      ['popular_2', 'popular'],
      ['popular-2', 'popular-3'],
    ],
    [
      ['nginx_legacy', 'nginx-legacy', 'nginx_legacy'],
      ['nginx-legacy', 'nginx-legacy-2', 'nginx-legacy-3'],
    ],
  ])('never gives two categories the same hash: %j', (ids, hashes) => {
    expect(categoryHashes(ids)).toEqual(hashes)
  })

  it('keeps the Popular, Other and category sections apart on the page', () => {
    const page = buildAdvancedSettingsPage({
      definitions: {
        categories: [
          { id: 'popular', title: 'Popular things', topics: [] },
          { id: 'popular_category', title: 'Popular category', topics: [] },
          { id: 'other', title: 'Other things', topics: [] },
        ],
        settings: [
          definition('a.setting', { category: 'popular', popular_rank: 1 }),
          definition('b.setting', { category: 'popular_category', popular_rank: 2 }),
          definition('c.setting', { category: 'other', popular_rank: 3 }),
          definition('d.setting', { category: 'unknown' }),
        ],
      },
      context: { settings: [] },
      values: {} as ClusterAdvancedSettings,
      cluster: EKS_CLUSTER,
    })

    expect([POPULAR_CATEGORY_HASH, ...page.map(({ hash }) => hash)]).toEqual([
      'popular',
      'popular-2',
      'popular-category',
      'other-2',
      'other',
    ])
    expect(popularRows(page)).toHaveLength(3)
  })

  it('reads a category without an id', () => {
    const page = buildAdvancedSettingsPage({
      definitions: { categories: [{ title: 'No id', topics: [] }] },
      context: { settings: [] },
      values: { 'unknown.key': 1 } as ClusterAdvancedSettings,
      cluster: EKS_CLUSTER,
    })

    expect(page.map(({ hash }) => hash)).toEqual(['other'])
  })

  it('keeps the hash of a category when an earlier one has no rows', () => {
    const page = buildAdvancedSettingsPage({
      definitions: {
        categories: [
          { id: 'popular', title: 'Empty', topics: [] },
          { id: 'popular_2', title: 'Second', topics: [] },
        ],
        settings: [definition('b.setting', { category: 'popular_2', topic: undefined })],
      },
      context: { settings: [] },
      values: {} as ClusterAdvancedSettings,
      cluster: EKS_CLUSTER,
    })

    expect(page.map(({ hash }) => hash)).toEqual(['popular-2-2'])
  })
})

describe('popularRows', () => {
  const ranked = (
    key: string,
    popular_rank: number | null,
    overrides: Partial<ClusterAdvancedSettingDefinition> = {}
  ) => definition(key, { popular_rank, ...overrides })

  it('lists the ranked rows of every category in rank order, with their topic title', () => {
    const page = build({
      settings: [
        ranked('envoy.timeout', 3),
        ranked('network.isolation.enabled', 1, { category: 'security_and_access', topic: 'network_isolation' }),
        ranked('envoy.certificate', 2, { topic: 'certificates' }),
        ranked('envoy.retries', null),
        definition('envoy.buffering'),
      ],
    })

    expect(popularRows(page).map(({ key, topicTitle }) => [key, topicTitle])).toEqual([
      ['network.isolation.enabled', 'Network isolation'],
      ['envoy.certificate', 'Certificates'],
      ['envoy.timeout', 'Timeouts and retries'],
    ])
  })

  it('takes the category title for a row with no known topic', () => {
    const page = build({
      settings: [ranked('envoy.a', 1), ranked('envoy.b', 2), ranked('envoy.untitled', 3, { topic: 'future_topic' })],
    })

    expect(popularRows(page).find(({ key }) => key === 'envoy.untitled')?.topicTitle).toBe('Traffic')
  })

  it('keeps the first ten by rank', () => {
    const page = build({
      settings: Array.from({ length: 12 }, (_, index) => ranked(`envoy.setting_${index}`, 12 - index)),
    })

    const rows = popularRows(page)
    expect(rows).toHaveLength(10)
    expect(rows.map(({ popularRank }) => popularRank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(row(page, 'envoy.setting_0')).toMatchObject({ popularRank: undefined })
  })

  it('leaves out an unsupported ranked row whose value differs from the default, and nothing takes its place', () => {
    const page = build({
      settings: [
        ...[1, 2, 3, 4, 5, 6, 7, 8, 10, 11].map((rank) => ranked(`envoy.setting_${rank}`, rank)),
        ranked('envoy.unsupported', 9, { default: false }),
      ],
      context: [{ key: 'envoy.unsupported', supported: false }],
      values: { 'envoy.unsupported': true },
    })

    expect(row(page, 'envoy.unsupported')).toMatchObject({ unsupported: true, popularRank: 9 })
    const rows = popularRows(page)
    expect(rows.map(({ key }) => key)).not.toContain('envoy.unsupported')
    expect(rows.map(({ key }) => key)).not.toContain('envoy.setting_11')
    expect(rows.map(({ popularRank }) => popularRank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 10])
  })

  it('leaves the place of a ranked key for another provider, at its default, empty', () => {
    const page = build({
      settings: [
        ...[1, 2, 3, 5, 6, 7, 8, 9, 10, 11].map((rank) => ranked(`envoy.setting_${rank}`, rank)),
        ranked('gke.only', 4, { default: false, cluster_kinds: ['GKE'] }),
      ],
      values: { 'gke.only': false },
    })

    expect(row(page, 'gke.only')).toBeUndefined()
    const rows = popularRows(page)
    expect(rows.map(({ key }) => key)).not.toContain('envoy.setting_11')
    expect(rows.map(({ popularRank }) => popularRank)).toEqual([1, 2, 3, 5, 6, 7, 8, 9, 10])
  })

  it('leaves out a ranked key that lands in Other', () => {
    const page = build({
      settings: [
        ranked('envoy.a', 1),
        ranked('envoy.b', 2),
        ranked('envoy.c', 3),
        ranked('future.key', 4, { category: 'future_category' }),
      ],
    })

    expect(page.find(({ isOther }) => isOther)?.topics[0].rows.map(({ key }) => key)).toEqual(['future.key'])
    expect(popularRows(page).map(({ key }) => key)).toEqual(['envoy.a', 'envoy.b', 'envoy.c'])
  })

  describe('a ranked row for another cloud provider', () => {
    const settings = [
      ranked('envoy.a', 1),
      ranked('envoy.b', 2),
      ranked('envoy.c', 3),
      ranked('gke.only', 4, { default: false, cluster_kinds: ['GKE'] }),
    ]

    it('is left out while its value is the default', () => {
      const page = build({ settings, values: { 'gke.only': false } })

      expect(row(page, 'gke.only')).toBeUndefined()
      expect(popularRows(page).map(({ key }) => key)).toEqual(['envoy.a', 'envoy.b', 'envoy.c'])
    })

    it('is left out when its value differs from the default', () => {
      const page = build({ settings, values: { 'gke.only': true } })

      expect(row(page, 'gke.only')).toMatchObject({ unsupported: true })
      expect(popularRows(page).map(({ key }) => key)).toEqual(['envoy.a', 'envoy.b', 'envoy.c'])
    })
  })

  it('gives nothing when fewer than three ranked rows are left', () => {
    const page = build({
      settings: [ranked('envoy.a', 1), ranked('envoy.b', 2), ranked('envoy.unsupported', 3)],
      context: [{ key: 'envoy.unsupported', supported: false }],
      values: { 'envoy.unsupported': 'on' },
    })

    expect(popularRows(page)).toEqual([])
  })

  it('gives three ranked rows', () => {
    const page = build({ settings: [ranked('envoy.a', 1), ranked('envoy.b', 2), ranked('envoy.c', 3)] })

    expect(popularRows(page)).toHaveLength(3)
  })
})

describe('filterRows', () => {
  const page = () =>
    build({
      settings: [
        definition('traffic.timeout', { position: 1 }),
        definition('traffic.retries', { position: 2 }),
        definition('traffic.tls', { topic: 'certificates' }),
        definition('security.isolation', { category: 'security_and_access', topic: 'network_isolation' }),
      ],
      values: { 'unknown.key': 1 },
    })

  it('keeps the matching rows in their topics and recounts each category', () => {
    const filtered = filterRows(page(), ({ key }) => key === 'traffic.retries' || key === 'unknown.key')

    expect(filtered.map(({ hash, count }) => [hash, count])).toEqual([
      ['traffic', 1],
      ['other', 1],
    ])
    expect(filtered[0].topics.map(({ id, rows }) => [id, rows.map(({ key }) => key)])).toEqual([
      ['timeouts_and_retries', ['traffic.retries']],
    ])
  })

  it('drops the topics and the categories left empty', () => {
    const filtered = filterRows(page(), ({ key }) => key === 'traffic.tls')

    expect(filtered.map(({ hash }) => hash)).toEqual(['traffic'])
    expect(filtered[0].topics.map(({ id }) => id)).toEqual(['certificates'])
  })

  it('gives no category when nothing matches', () => {
    expect(filterRows(page(), () => false)).toEqual([])
  })

  it('keeps every category as it is when everything matches', () => {
    const categories = page()

    expect(filterRows(categories, () => true)).toEqual(categories)
  })
})
