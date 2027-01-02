import {
  type AdvancedSettingContext,
  type ClusterAdvancedSettingDefinition,
  type ClusterAdvancedSettings,
} from 'qovery-typescript-axios'
import { act, renderHook } from '@qovery/shared/util-tests'
import { type AdvancedSettingsPageRow, buildAdvancedSettingsPage } from './build-advanced-settings-page'
import {
  ALB_CPU_MAX,
  ALB_CPU_MIN,
  ALB_MEMORY_MAX,
  ALB_MEMORY_MIN,
  CPU_THRESHOLD,
  GATEWAY_CPU_LIMIT,
  GATEWAY_CPU_REQUEST,
  GATEWAY_MEMORY_LIMIT,
  GATEWAY_MEMORY_REQUEST,
  IMAGE_RETENTION,
  LOG_RETENTION,
  MAX_INSTANCES,
  MIN_INSTANCES,
  PROXY_MEMORY_LIMIT,
  PROXY_MEMORY_REQUEST,
  REQUEST_TIMEOUT,
  RETRY_TIMEOUT,
} from './number-fixtures'
import {
  CLUSTER_PROFILE,
  LOAD_BALANCER_SIZE,
  NODE_AMI,
  TRANSITION_TO_IA,
  ZONES_COUNT,
} from './setting-choices.fixtures'
import { ENTER_A_NUMBER, ENTER_A_VALUE, type FieldInput, decode, defaultOf } from './setting-codec'
import {
  type DraftAction,
  type Drafts,
  type HiddenDraft,
  type PairRows,
  discardedDraftMessage,
  draftsReducer,
  hasChange,
  isCustomized,
  ownValue,
  pairErrors,
  pendingChanges,
  rowState,
  useAdvancedSettingsDrafts,
} from './setting-drafts'

function definition(
  key: string,
  stored_as: string,
  overrides: Partial<ClusterAdvancedSettingDefinition> = {}
): ClusterAdvancedSettingDefinition {
  return { key, stored_as, boolean_texts: null, can_be_unset: false, default: null, ...overrides }
}

function pageRow(
  settingDefinition: ClusterAdvancedSettingDefinition,
  saved: unknown,
  context: Partial<AdvancedSettingContext> = {},
  overrides: Partial<AdvancedSettingsPageRow> = {}
): AdvancedSettingsPageRow {
  return {
    key: settingDefinition.key,
    label: settingDefinition.key,
    valueText: '',
    unsupported: false,
    saved,
    default: defaultOf(settingDefinition, context),
    definition: settingDefinition,
    editable: true,
    unsupportedChoices: [],
    ...overrides,
  }
}

function apply(actions: DraftAction[], drafts: Drafts = {}): Drafts {
  return actions.reduce(draftsReducer, drafts)
}

const edit = (row: AdvancedSettingsPageRow, input: FieldInput): DraftAction => ({ type: 'edit', row, input })
const on = { type: 'toggle', on: true } as const
const off = { type: 'toggle', on: false } as const
const text = (value: string | null) => ({ type: 'text', text: value }) as const

const BOOLEAN = definition('karpenter.enabled', 'BOOLEAN', { default: false })
const POLICY_EVENT_LOGS = definition('aws.eks.vpc_cni.enable_policy_event_logs', 'BOOLEAN_TEXT', {
  kind: 'TOGGLE',
  boolean_texts: { on: 'true', off: 'false' },
  default: 'false',
})
const PROXY_BUFFERING = definition('network.ingress.proxy_buffering', 'BOOLEAN_TEXT', {
  boolean_texts: { on: 'on', off: 'off' },
  default: 'off',
})
const DEFAULT_BACKEND_ENABLED = definition('nginx.default_backend.enabled', 'BOOLEAN', {
  kind: 'TOGGLE',
  can_be_unset: true,
  default: null,
})
const TIMEOUT = definition('envoy.timeout', 'NUMBER', { default: 60 })
const NULLABLE_TIMEOUT = definition('envoy.idle_timeout', 'NUMBER', { can_be_unset: true })
const TAG = definition('envoy.default_backend.tag', 'TEXT', { default: '1.10' })
const NULLABLE_TAG = definition('envoy.default_backend.image', 'TEXT', { can_be_unset: true })

describe('storage table, from an edit to the pending change', () => {
  it('BOOLEAN sends true and false', () => {
    const offRow = pageRow(BOOLEAN, false)
    const onRow = pageRow(BOOLEAN, true)

    expect(pendingChanges(apply([edit(offRow, on)]), [offRow]).values).toEqual({ 'karpenter.enabled': true })
    expect(pendingChanges(apply([edit(onRow, off)]), [onRow]).values).toEqual({ 'karpenter.enabled': false })
  })

  it('BOOLEAN_TEXT sends "true" and "false" for aws.eks.vpc_cni.enable_policy_event_logs', () => {
    const offRow = pageRow(POLICY_EVENT_LOGS, 'false')
    const onRow = pageRow(POLICY_EVENT_LOGS, 'true')

    expect(pendingChanges(apply([edit(offRow, on)]), [offRow]).values).toEqual({
      'aws.eks.vpc_cni.enable_policy_event_logs': 'true',
    })
    expect(pendingChanges(apply([edit(onRow, off)]), [onRow]).values).toEqual({
      'aws.eks.vpc_cni.enable_policy_event_logs': 'false',
    })
  })

  it('BOOLEAN_TEXT sends "on" and "off" for an on/off setting', () => {
    const offRow = pageRow(PROXY_BUFFERING, 'off')
    const onRow = pageRow(PROXY_BUFFERING, 'on')

    expect(pendingChanges(apply([edit(offRow, on)]), [offRow]).values).toEqual({
      'network.ingress.proxy_buffering': 'on',
    })
    expect(pendingChanges(apply([edit(onRow, off)]), [onRow]).values).toEqual({
      'network.ingress.proxy_buffering': 'off',
    })
  })

  describe('nullable BOOLEAN nginx.default_backend.enabled', () => {
    const nullRow = pageRow(DEFAULT_BACKEND_ENABLED, null)

    it('is off while null, with no pending change until changed', () => {
      expect(rowState(nullRow)).toEqual({ badge: null, line: null, canReset: false })
      expect(pendingChanges({}, [nullRow])).toEqual({ values: {}, invalid: [], stale: [] })
      expect(apply([edit(nullRow, off)])).toEqual({})
    })

    it('sends true once turned on, and nothing once turned off again', () => {
      expect(pendingChanges(apply([edit(nullRow, on)]), [nullRow]).values).toEqual({
        'nginx.default_backend.enabled': true,
      })
      expect(apply([edit(nullRow, on), edit(nullRow, off)])).toEqual({})
    })

    it('sends null after Reset, shown off', () => {
      const onRow = pageRow(DEFAULT_BACKEND_ENABLED, true)
      const drafts = apply([{ type: 'reset', row: onRow }])

      expect(drafts['nginx.default_backend.enabled']).toEqual({
        base: true,
        input: off,
        parsed: { ok: true, value: null },
      })
      expect(pendingChanges(drafts, [onRow]).values).toEqual({ 'nginx.default_backend.enabled': null })
    })
  })
})

describe('edits that come back to the saved value', () => {
  it('on then off leaves no draft', () => {
    const row = pageRow(BOOLEAN, false)

    expect(apply([edit(row, on), edit(row, off)])).toEqual({})
  })

  it('typing then retyping the saved value leaves no draft', () => {
    const timeout = pageRow(TIMEOUT, 60)
    const tag = pageRow(TAG, '1.10')

    expect(apply([edit(timeout, text('90')), edit(timeout, text('60'))])).toEqual({})
    expect(apply([edit(timeout, text('90')), edit(timeout, text(' 60 '))])).toEqual({})
    expect(apply([edit(tag, text('1.11')), edit(tag, text('1.10'))])).toEqual({})
  })

  it('keeps a text still being typed that parses back to the saved value', () => {
    const timeout = pageRow(TIMEOUT, 60)
    const comma = pageRow(definition('nginx.hsts_include_subdomains', 'COMMA_TEXT'), 'a,b')

    for (const typed of ['60.', '60.0', '060']) {
      expect(apply([edit(timeout, text(typed))])['envoy.timeout']).toEqual({
        base: 60,
        input: text(typed),
        parsed: { ok: true, value: 60 },
      })
    }
    expect(apply([edit(comma, text('a, b'))])['nginx.hsts_include_subdomains'].input).toEqual(text('a, b'))
  })

  it('keeps a space typed after a saved text', () => {
    const tag = pageRow(NULLABLE_TAG, 'nginx')
    const drafts = apply([edit(tag, text('nginx '))])

    expect(drafts['envoy.default_backend.image']).toEqual({
      base: 'nginx',
      input: text('nginx '),
      parsed: { ok: true, value: 'nginx ' },
    })
  })

  it('leaves no draft for a blank nullable number saved as null', () => {
    const timeout = pageRow(NULLABLE_TIMEOUT, null)

    expect(apply([edit(timeout, text(''))])).toEqual({})
    expect(apply([edit(timeout, text('90')), edit(timeout, text('  '))])).toEqual({})
  })

  it('ignores an edit on a setting with no definition', () => {
    const otherRow = pageRow(TAG, 'x', {}, { key: 'custom.setting', definition: undefined })

    expect(apply([edit(otherRow, text('x'))])).toEqual({})
  })

  it('keeps "1.1" as a change from "1.10" on a text', () => {
    const tag = pageRow(TAG, '1.10')

    expect(pendingChanges(apply([edit(tag, text('1.1'))]), [tag]).values).toEqual({
      'envoy.default_backend.tag': '1.1',
    })
  })

  it('keeps on then off as a change from an unknown stored toggle value', () => {
    const row = pageRow(POLICY_EVENT_LOGS, 'yes')
    const drafts = apply([edit(row, on), edit(row, off)])

    expect(drafts['aws.eks.vpc_cni.enable_policy_event_logs']).toEqual({
      base: 'yes',
      input: off,
      parsed: { ok: true, value: 'false' },
    })
    expect(rowState(row, drafts['aws.eks.vpc_cni.enable_policy_event_logs']).error).toBeUndefined()
  })

  it('leaves an unknown stored toggle value alone until edited', () => {
    const row = pageRow(POLICY_EVENT_LOGS, 'yes')

    expect(pendingChanges({}, [row]).values).toEqual({})
  })
})

describe('clearing and invalid text', () => {
  it('sends null when a nullable field is cleared', () => {
    const tag = pageRow(NULLABLE_TAG, 'nginx')
    const timeout = pageRow(NULLABLE_TIMEOUT, 30)

    expect(pendingChanges(apply([edit(tag, text(null)), edit(timeout, text(''))]), [tag, timeout]).values).toEqual({
      'envoy.default_backend.image': null,
      'envoy.idle_timeout': null,
    })
  })

  it('sends an empty text, not null, for "" on a text', () => {
    const tag = pageRow(NULLABLE_TAG, 'nginx')

    expect(pendingChanges(apply([edit(tag, text(''))]), [tag]).values).toEqual({ 'envoy.default_backend.image': '' })
  })

  it('keeps a cleared field that cannot be unset with "Enter a value", and lists it as invalid', () => {
    const tag = pageRow(TAG, '1.10')
    const drafts = apply([edit(tag, text(null))])

    expect(drafts['envoy.default_backend.tag'].input).toEqual(text(null))
    expect(rowState(tag, drafts['envoy.default_backend.tag']).error).toBe(ENTER_A_VALUE)
    expect(pendingChanges(drafts, [tag])).toEqual({ values: {}, invalid: ['envoy.default_backend.tag'], stale: [] })
  })

  it('lists a toggle whose BOOLEAN_TEXT definition lacks its texts as invalid, never as a value', () => {
    const row = pageRow(definition('aws.eks.vpc_cni.enable_policy_event_logs', 'BOOLEAN_TEXT'), 'false')
    const drafts = apply([edit(row, on)])

    expect(pendingChanges(drafts, [row])).toEqual({
      values: {},
      invalid: ['aws.eks.vpc_cni.enable_policy_event_logs'],
      stale: [],
    })
  })

  it('keeps invalid number text as typed, with "Enter a number", and lists it as invalid', () => {
    const timeout = pageRow(TIMEOUT, 60)
    const drafts = apply([edit(timeout, text('6o'))])

    expect(drafts['envoy.timeout'].input).toEqual(text('6o'))
    expect(rowState(timeout, drafts['envoy.timeout'])).toEqual({
      badge: 'unsaved',
      line: 'was',
      canReset: false,
      error: ENTER_A_NUMBER,
    })
    expect(pendingChanges(drafts, [timeout])).toEqual({ values: {}, invalid: ['envoy.timeout'], stale: [] })
  })
})

describe('a text setting whose default is ""', () => {
  const EXTRA_CONFIG = definition('dns.coredns.extra_config', 'TEXT', { default: '' })
  const NULLABLE_EXTRA_CONFIG = definition('dns.coredns.extra_config', 'TEXT', { default: '', can_be_unset: true })

  it('keeps the Reset as it was after typing then deleting, with no "Enter a value"', () => {
    const row = pageRow(EXTRA_CONFIG, 'forward . 10.0.0.10')
    const reset: DraftAction = { type: 'reset', row }
    const drafts = apply([reset, edit(row, text('a')), edit(row, text(null))])

    expect(drafts).toEqual(apply([reset]))
    expect(rowState(row, drafts['dns.coredns.extra_config']).error).toBeUndefined()
    expect(pendingChanges(drafts, [row])).toEqual({
      values: { 'dns.coredns.extra_config': '' },
      invalid: [],
      stale: [],
    })
  })

  it('leaves no draft when a field saved as "" is typed into then emptied', () => {
    const row = pageRow(EXTRA_CONFIG, '')

    expect(apply([edit(row, text('a')), edit(row, text(null))])).toEqual({})
  })

  it('still sends null for an emptied field that can be unset', () => {
    const row = pageRow(NULLABLE_EXTRA_CONFIG, 'forward . 10.0.0.10')

    expect(pendingChanges(apply([edit(row, text(null))]), [row]).values).toEqual({ 'dns.coredns.extra_config': null })
  })
})

describe('Undo and Reset', () => {
  it('Undo goes back to the saved value', () => {
    const row = pageRow(TIMEOUT, 90)
    const drafts = apply([edit(row, text('120')), { type: 'undo', key: 'envoy.timeout' }])

    expect(drafts).toEqual({})
    expect(rowState(row, drafts['envoy.timeout'])).toEqual({ badge: 'customized', line: 'default', canReset: true })
  })

  it('Reset sets the default as an unsaved change, which then offers only Undo', () => {
    const row = pageRow(TIMEOUT, 90)
    const drafts = apply([{ type: 'reset', row }])

    expect(drafts['envoy.timeout']).toEqual({ base: 90, input: text('60'), parsed: { ok: true, value: 60 } })
    expect(rowState(row, drafts['envoy.timeout'])).toEqual({ badge: 'unsaved', line: 'was', canReset: false })
    expect(pendingChanges(drafts, [row]).values).toEqual({ 'envoy.timeout': 60 })
  })

  it('Reset sets the default text of a BOOLEAN_TEXT', () => {
    const row = pageRow(POLICY_EVENT_LOGS, 'true')

    expect(pendingChanges(apply([{ type: 'reset', row }]), [row]).values).toEqual({
      'aws.eks.vpc_cni.enable_policy_event_logs': 'false',
    })
  })

  it('Reset does nothing with an unknown or uncertain default', () => {
    const unknown = pageRow(definition('envoy.replicas', 'NUMBER'), 3)
    const uncertain = pageRow(BOOLEAN, true, { default: false, default_uncertain: true })

    expect(apply([{ type: 'reset', row: unknown }])).toEqual({})
    expect(apply([{ type: 'reset', row: uncertain }])).toEqual({})
  })

  it('shows only Undo for an unsaved change on a customized setting', () => {
    const row = pageRow(TIMEOUT, 90)
    const drafts = apply([edit(row, text('120'))])

    expect(isCustomized(row)).toBe(true)
    expect(rowState(row, drafts['envoy.timeout'])).toEqual({ badge: 'unsaved', line: 'was', canReset: false })
  })

  it('keeps the first saved value as the base across edits', () => {
    const row = pageRow(TIMEOUT, 60)
    const drafts = apply([edit(row, text('90')), edit({ ...row, saved: 75 }, text('120'))])

    expect(drafts['envoy.timeout'].base).toBe(60)
  })

  it('keeps a saved null as the base across edits', () => {
    const nullRow = pageRow(DEFAULT_BACKEND_ENABLED, null)
    const trueRow = { ...nullRow, saved: true }
    const drafts = apply([edit(nullRow, on), edit(trueRow, off)])

    expect(drafts['nginx.default_backend.enabled'].base).toBeNull()
    expect(pendingChanges(drafts, [trueRow]).stale).toEqual(['nginx.default_backend.enabled'])
  })

  it('keeps a saved null as the base when Reset follows an edit', () => {
    const nullRow = pageRow(DEFAULT_BACKEND_ENABLED, null)
    const trueRow = { ...nullRow, saved: true }
    const drafts = apply([edit(nullRow, on), { type: 'reset', row: trueRow }])

    expect(drafts['nginx.default_backend.enabled'].base).toBeNull()
    expect(pendingChanges(drafts, [trueRow]).stale).toEqual(['nginx.default_backend.enabled'])
  })
})

describe('Keep mine', () => {
  it("moves the draft's base to the value someone else saved, and keeps the change", () => {
    const row = pageRow(TIMEOUT, 60)
    const drafts = apply([edit(row, text('90')), { type: 'keep-mine', key: 'envoy.timeout', base: 75 }])

    expect(drafts['envoy.timeout']).toEqual({ base: 75, input: text('90'), parsed: { ok: true, value: 90 } })
  })

  it('does nothing once the draft is gone', () => {
    const drafts = apply([{ type: 'keep-mine', key: 'envoy.timeout', base: 75 }])

    expect(drafts).toEqual({})
  })

  it.each(['toString', 'constructor'])('does nothing on a setting named %s without a draft', (key) => {
    const drafts = apply([{ type: 'keep-mine', key, base: 75 }])

    expect(Object.keys(drafts)).toEqual([])
  })
})

describe('Customized', () => {
  it("compares to the context's default before the definition's", () => {
    expect(isCustomized(pageRow(TIMEOUT, 120, { default: 120 }))).toBe(false)
    expect(isCustomized(pageRow(TIMEOUT, 60, { default: 120 }))).toBe(true)
    expect(rowState(pageRow(TIMEOUT, 60, { default: 120 }))).toEqual({
      badge: 'customized',
      line: 'default',
      canReset: true,
    })
  })

  it('tells null, an empty text and 0 apart', () => {
    expect(isCustomized(pageRow(NULLABLE_TAG, ''))).toBe(true)
    expect(isCustomized(pageRow(NULLABLE_TAG, null))).toBe(false)
    expect(isCustomized(pageRow(NULLABLE_TIMEOUT, 0))).toBe(true)
  })

  it('compares lists item by item, objects without key order and comma text without spaces', () => {
    const list = definition('aws.cloudwatch.eks_logs_types', 'TEXT_LIST', { default: ['api', 'audit'] })
    const object = definition('nginx.controller.resources', 'OBJECT', { default: { cpu: '100m', memory: '256Mi' } })
    const comma = definition('nginx.hsts_include_subdomains', 'COMMA_TEXT', { default: 'a,b' })

    expect(isCustomized(pageRow(list, ['audit', 'api']))).toBe(true)
    expect(isCustomized(pageRow(list, ['api', 'audit']))).toBe(false)
    expect(isCustomized(pageRow(object, { memory: '256Mi', cpu: '100m' }))).toBe(false)
    expect(isCustomized(pageRow(comma, 'a, b'))).toBe(false)
  })

  it('shows "Default for new clusters" without Customized or Reset when the default is uncertain', () => {
    const differs = pageRow(BOOLEAN, false, { default: true, default_uncertain: true })
    const same = pageRow(BOOLEAN, true, { default: true, default_uncertain: true })

    expect(isCustomized(differs)).toBe(false)
    expect(rowState(differs)).toEqual({ badge: null, line: 'new-clusters', canReset: false })
    expect(rowState(same)).toEqual({ badge: null, line: null, canReset: false })
  })

  it('shows nothing when Qovery sets the default per cluster', () => {
    const row = pageRow(definition('envoy.replicas', 'NUMBER'), 3)

    expect(isCustomized(row)).toBe(false)
    expect(rowState(row)).toEqual({ badge: null, line: null, canReset: false })
  })

  it('leaves "Not supported" as the only badge of an unsupported row', () => {
    const row = pageRow(TIMEOUT, 90, { supported: false }, { unsupported: true, editable: false })
    const draft = { base: 90, input: text('120'), parsed: { ok: true, value: 120 } } as const

    expect(isCustomized(row)).toBe(true)
    expect(rowState(row)).toEqual({ badge: null, line: null, canReset: false })
    expect(rowState(row, draft)).toEqual({ badge: null, line: null, canReset: false })
  })

  it('keeps Customized but no line, Reset or Unsaved on a read-only row', () => {
    const row = pageRow(TIMEOUT, 90, { editable: false }, { editable: false })
    const draft = { base: 90, input: text('120'), parsed: { ok: true, value: 120 } } as const

    expect(rowState(row)).toEqual({ badge: 'customized', line: null, canReset: false })
    expect(rowState(row, draft)).toEqual({ badge: 'customized', line: null, canReset: false })
    expect(rowState({ ...row, saved: 60 })).toEqual({ badge: null, line: null, canReset: false })
  })

  it('shows no "Default for new clusters" line on a read-only row', () => {
    const row = pageRow(BOOLEAN, false, { default: true, default_uncertain: true }, { editable: false })

    expect(rowState(row)).toEqual({ badge: null, line: null, canReset: false })
  })

  it('reads a new cluster, with no value and no context default, as not customized', () => {
    const page = buildAdvancedSettingsPage({
      definitions: {
        categories: [{ id: 'traffic', title: 'Traffic', topics: [] }],
        settings: [
          { ...TIMEOUT, category: 'traffic' },
          { ...definition('envoy.replicas', 'NUMBER'), category: 'traffic' },
          { ...DEFAULT_BACKEND_ENABLED, category: 'traffic' },
        ],
      },
      context: { settings: [] },
      values: {} as ClusterAdvancedSettings,
      cluster: { cloud_provider: 'AWS', kubernetes: 'MANAGED' },
    })
    const rows = page.flatMap(({ topics }) => topics.flatMap((topic) => topic.rows))

    expect(rows).toHaveLength(3)
    rows.forEach((row) => expect(rowState(row)).toEqual({ badge: null, line: null, canReset: false }))
  })
})

describe('pendingChanges', () => {
  it('only reads keys that still have an editable row, and never drops a draft', () => {
    const timeout = pageRow(TIMEOUT, 60)
    const tag = pageRow(TAG, '1.10')
    const drafts = apply([edit(timeout, text('90')), edit(tag, text('1.11'))])

    expect(pendingChanges(drafts, [timeout, { ...tag, editable: false }]).values).toEqual({ 'envoy.timeout': 90 })
    expect(pendingChanges(drafts, [tag]).values).toEqual({ 'envoy.default_backend.tag': '1.11' })
    expect(Object.keys(drafts)).toEqual(['envoy.timeout', 'envoy.default_backend.tag'])
  })

  it('reads a key shown twice once', () => {
    const timeout = pageRow(TIMEOUT, 60)

    expect(pendingChanges(apply([edit(timeout, text('90'))]), [timeout, timeout])).toEqual({
      values: { 'envoy.timeout': 90 },
      invalid: [],
      stale: [],
    })
  })

  it('lists as stale the keys whose saved value moved since the first edit', () => {
    const timeout = pageRow(TIMEOUT, 60)
    const comma = pageRow(definition('nginx.hsts_include_subdomains', 'COMMA_TEXT'), 'a,b')
    const drafts = apply([edit(timeout, text('90')), edit(comma, text('c'))])

    expect(
      pendingChanges(drafts, [
        { ...timeout, saved: 75 },
        { ...comma, saved: 'a, b' },
      ])
    ).toEqual({
      values: { 'envoy.timeout': 90, 'nginx.hsts_include_subdomains': 'c' },
      invalid: [],
      stale: ['envoy.timeout'],
    })
  })

  it('starts settings named __proto__ or toString from their saved value, and reads them as their own keys', () => {
    const rows = ['__proto__', 'toString'].map((key) => pageRow(definition(key, 'NUMBER', { default: 60 }), 60))
    const drafts = apply(rows.map((row) => edit(row, text('90'))))

    expect(rows.map(({ key }) => ownValue(drafts, key)?.base)).toEqual([60, 60])
    expect(Object.entries(pendingChanges(drafts, rows).values)).toEqual([
      ['__proto__', 90],
      ['toString', 90],
    ])
  })
})

describe('the Envoy log format, compared as the object it parses to', () => {
  const LOG_FORMAT = definition('envoy.log_format', 'TEXT', { kind: 'LONG_TEXT', can_be_unset: true })
  const SNIPPET = definition('nginx.controller.log_format_upstream', 'TEXT', { kind: 'LONG_TEXT', can_be_unset: true })
  const saved = '{"path": "%REQ(:PATH)%", "code": "%RESPONSE_CODE%"}'
  const reordered = '{\n  "code": "%RESPONSE_CODE%",\n  "path": "%REQ(:PATH)%"\n}'

  it('leaves no draft for a reformatted or reordered object, and keeps one on any other key', () => {
    expect(apply([edit(pageRow(LOG_FORMAT, saved), text(reordered))])).toEqual({})
    expect(Object.keys(apply([edit(pageRow(LOG_FORMAT, saved), text('{"path": "%REQ(:PATH)%"}'))]))).toEqual([
      'envoy.log_format',
    ])
    expect(Object.keys(apply([edit(pageRow(SNIPPET, saved), text(reordered))]))).toEqual([
      'nginx.controller.log_format_upstream',
    ])
  })

  it('is not customized when it only reformats its default', () => {
    expect(isCustomized(pageRow({ ...LOG_FORMAT, default: saved }, reordered))).toBe(false)
    expect(isCustomized(pageRow({ ...SNIPPET, default: saved }, reordered))).toBe(true)
  })

  it('is not stale when the saved value only got reformatted since the first edit', () => {
    const logFormat = pageRow(LOG_FORMAT, saved)
    const snippet = pageRow(SNIPPET, saved)
    const drafts = apply([edit(logFormat, text('{}')), edit(snippet, text('{}'))])

    expect(
      pendingChanges(drafts, [
        { ...logFormat, saved: reordered },
        { ...snippet, saved: reordered },
      ]).stale
    ).toEqual(['nginx.controller.log_format_upstream'])
  })
})

describe('choice settings', () => {
  const choice = (value: unknown) => ({ type: 'choice', value }) as const
  const zones = pageRow(ZONES_COUNT, 3)
  const sizes = pageRow(LOAD_BALANCER_SIZE, 'LB-S')
  const profile = pageRow(CLUSTER_PROFILE, 'Forbidden')
  const transition = pageRow(TRANSITION_TO_IA, 'AFTER_7_DAYS')

  it('sends a picked number as a number and "" as ""', () => {
    const drafts = apply([edit(zones, choice(2)), edit(transition, choice(''))])

    expect(pendingChanges(drafts, [zones, transition]).values).toEqual({
      'cluster.zones_count': 2,
      'aws.eks.efs.transition_to_ia': '',
    })
  })

  it('makes no draft when the saved line is picked, and drops one when it is picked back', () => {
    expect(apply([edit(zones, choice(3))])).toEqual({})
    expect(apply([edit(zones, choice(1)), edit(zones, choice(3))])).toEqual({})
  })

  it('keeps a folded spelling: picking its own line makes no draft, another line does', () => {
    expect(apply([edit(sizes, choice('lb-s'))])).toEqual({})
    expect(isCustomized(sizes)).toBe(false)
    expect(apply([{ type: 'reset', row: sizes }])).toEqual({})
    expect(pendingChanges(apply([edit(sizes, choice('lb-gp-m'))]), [sizes]).values).toEqual({
      'load_balancer.size': 'lb-gp-m',
    })
  })

  it('leaves an unknown stored value out of the changes when another setting is edited', () => {
    const drafts = apply([edit(zones, choice(2))])

    expect(pendingChanges(drafts, [profile, zones]).values).toEqual({ 'cluster.zones_count': 2 })
  })

  it('drops the draft when the unknown stored value is picked back', () => {
    expect(apply([edit(profile, choice('Small')), edit(profile, choice('Forbidden'))])).toEqual({})
  })

  it('sends a typed other value exactly as typed, and makes no draft for the saved one', () => {
    const ami = pageRow(NODE_AMI, 'ami-0abc')

    expect(pendingChanges(apply([edit(ami, choice(' ami-0DEF '))]), [ami]).values).toEqual({
      'aws.eks.ec2.ami': ' ami-0DEF ',
    })
    expect(pendingChanges(apply([edit(ami, choice('Bottlerocket'))]), [ami]).values).toEqual({
      'aws.eks.ec2.ami': 'Bottlerocket',
    })
    expect(apply([edit(ami, choice('ami-0abc'))])).toEqual({})
    expect(apply([edit(ami, choice('ami-0def')), edit(ami, choice('ami-0abc'))])).toEqual({})
    expect(apply([edit(ami, choice('AMI-0ABC'))])).toHaveProperty(['aws.eks.ec2.ami'])
  })

  it('shows Was for a picked choice', () => {
    const drafts = apply([edit(profile, choice('Small'))])

    expect(rowState(profile, drafts[profile.key])).toEqual({ badge: 'unsaved', line: 'was', canReset: false })
  })
})

describe('number fields', () => {
  const number = (value: string | null) => ({ type: 'number', text: value }) as const
  const valuesOf = (drafts: Drafts, rows: AdvancedSettingsPageRow[]) => pendingChanges(drafts, rows).values

  function pageRowsOf(settings: ClusterAdvancedSettingDefinition[], values: Record<string, unknown>) {
    const page = buildAdvancedSettingsPage({
      definitions: {
        categories: [{ id: 'traffic', title: 'Traffic', topics: [] }],
        settings: settings.map((setting) => ({ ...setting, category: 'traffic' })),
      },
      context: { settings: [] },
      values: values as ClusterAdvancedSettings,
      cluster: { cloud_provider: 'AWS', kubernetes: 'MANAGED' },
    })
    return page.flatMap(({ topics }) => topics.flatMap((topic) => topic.rows))
  }

  it('makes 0.8 the pending change when 80 is typed in "Scale on CPU above", and 0.29 for 29', () => {
    const [row] = pageRowsOf([CPU_THRESHOLD], { [CPU_THRESHOLD.key]: 0.6 })

    expect(valuesOf(apply([edit(row, number('80'))]), [row])).toEqual({ [CPU_THRESHOLD.key]: 0.8 })
    expect(valuesOf(apply([edit(row, number('29'))]), [row])).toEqual({ [CPU_THRESHOLD.key]: 0.29 })
  })

  it.each([
    ['a stored 30.5 days', IMAGE_RETENTION, 2635200, '30.5'],
    ['a noisy fraction', CPU_THRESHOLD, 0.800000011920929, '80'],
    ['a fraction shown rounded', CPU_THRESHOLD, 0.333, '33.3'],
    ['a number stored as text', REQUEST_TIMEOUT, '300', '300'],
  ])('sends nothing for %s typed back as shown', (_, settingDefinition, saved, shown) => {
    const [row] = pageRowsOf([settingDefinition], { [settingDefinition.key]: saved })

    expect(decode(row.saved, settingDefinition)).toEqual(number(shown))
    expect(apply([edit(row, number('1')), edit(row, number(shown))])).toEqual({})
    expect(apply([edit(row, number(` ${shown} `))])).toEqual({})
  })

  it('sends a number stored as text as a number once edited', () => {
    const row = pageRow(REQUEST_TIMEOUT, '300')

    expect(valuesOf(apply([edit(row, number('301'))]), [row])).toEqual({ [REQUEST_TIMEOUT.key]: 301 })
  })

  it('keeps "1 000" for a saved 1000 as typed, unchanged, and drops it on blur', () => {
    const row = pageRow(REQUEST_TIMEOUT, 1000)
    const drafts = apply([edit(row, number('1 000'))])

    expect(drafts[row.key].input).toEqual(number('1 000'))
    expect(hasChange(row, drafts[row.key])).toBe(false)
    expect(rowState(row, drafts[row.key])).toEqual(rowState(row))
    expect(pendingChanges(drafts, [row])).toEqual({ values: {}, invalid: [], stale: [] })
    expect(apply([{ type: 'blur', row }], drafts)).toEqual({})
  })

  it.each([
    ['5m over a saved "300"', REQUEST_TIMEOUT, '300', '5m'],
    ['80% over a saved 0.800000011920929', CPU_THRESHOLD, 0.800000011920929, '80%'],
    ['300 s over a saved 300', REQUEST_TIMEOUT, 300, '300 s'],
  ])('reads %s as unchanged, like the shown text, and drops it on blur', (_, settingDefinition, saved, typed) => {
    const row = pageRow(settingDefinition, saved)
    const drafts = apply([edit(row, number(typed))])

    expect(hasChange(row, drafts[row.key])).toBe(false)
    expect(rowState(row, drafts[row.key]).badge).not.toBe('unsaved')
    expect(pendingChanges(drafts, [row])).toEqual({ values: {}, invalid: [], stale: [] })
    expect(apply([{ type: 'blur', row }], drafts)).toEqual({})
  })

  it('keeps a real change on blur', () => {
    const row = pageRow(REQUEST_TIMEOUT, 1000)
    const drafts = apply([edit(row, number('2 000')), { type: 'blur', row }])

    expect(valuesOf(drafts, [row])).toEqual({ [REQUEST_TIMEOUT.key]: 2000 })
  })

  describe('error visibility', () => {
    const row = pageRow(MIN_INSTANCES, 2)

    it('hides the error until it is revealed, while listing the draft as invalid', () => {
      const drafts = apply([edit(row, number('0'))])

      expect(rowState(row, drafts[row.key])).toEqual({ badge: 'unsaved', line: 'was', canReset: false })
      expect(pendingChanges(drafts, [row]).invalid).toEqual([row.key])

      const revealed = apply([{ type: 'reveal', key: row.key }], drafts)
      expect(rowState(row, revealed[row.key]).error).toBe('Must be 1 or more.')
    })

    it('reveals on blur too', () => {
      const drafts = apply([edit(row, number('2.5')), { type: 'blur', row }])

      expect(rowState(row, drafts[row.key]).error).toBe('Enter a whole number.')
    })

    it('keeps a shown error shown while the text stays invalid, and clears it at once when valid', () => {
      const shown = apply([edit(row, number('0')), { type: 'reveal', key: row.key }, edit(row, number('0x'))])
      expect(rowState(row, shown[row.key]).error).toBe('Enter a number.')

      const valid = apply([edit(row, number('3'))], shown)
      expect(rowState(row, valid[row.key]).error).toBeUndefined()

      const invalidAgain = apply([edit(row, number('0'))], valid)
      expect(rowState(row, invalidAgain[row.key]).error).toBeUndefined()
    })

    it('waits for the next reveal when a revealed valid draft turns invalid', () => {
      const typed = apply([edit(row, number('3')), { type: 'reveal', key: row.key }, edit(row, number('3.'))])
      expect(rowState(row, typed[row.key]).error).toBeUndefined()

      const revealed = apply([{ type: 'reveal', key: row.key }], typed)
      expect(rowState(row, revealed[row.key]).error).toBe('Enter a whole number.')
    })

    it('reveals nothing on a valid draft or a row without a draft', () => {
      const drafts = apply([edit(row, number('3'))])

      expect(apply([{ type: 'reveal', key: row.key }], drafts)).toBe(drafts)
      expect(apply([{ type: 'reveal', key: 'other.key' }], drafts)).toBe(drafts)
      expect(apply([{ type: 'blur', row: pageRow(RETRY_TIMEOUT, 15) }], drafts)).toBe(drafts)
    })

    it('keeps the error of a text field immediate', () => {
      const tag = pageRow(TAG, '1.10')

      expect(rowState(tag, apply([edit(tag, text(null))])[tag.key]).error).toBe(ENTER_A_VALUE)
    })
  })

  describe('clearing', () => {
    it('sends null when a setting that can be unset is cleared', () => {
      const row = pageRow(REQUEST_TIMEOUT, 60)

      expect(valuesOf(apply([edit(row, number(null))]), [row])).toEqual({ [REQUEST_TIMEOUT.key]: null })
    })

    it('asks for a value when a setting that cannot be unset is cleared, offering Reset without applying it', () => {
      const row = pageRow(LOG_RETENTION, 4)
      const drafts = apply([edit(row, number(null)), { type: 'blur', row }])

      expect(rowState(row, drafts[row.key])).toEqual({
        badge: 'unsaved',
        line: 'was',
        canReset: true,
        error: 'Enter a value.',
      })
      expect(pendingChanges(drafts, [row]).values).toEqual({})

      const reset = apply([{ type: 'reset', row }], drafts)
      expect(reset[row.key]).toEqual({ base: 4, input: number('12'), parsed: { ok: true, value: 12 } })
    })

    it('offers no Reset for a cleared setting whose default is not known', () => {
      const row = pageRow(MIN_INSTANCES, 2)

      expect(rowState(row, apply([edit(row, number(null))])[row.key]).canReset).toBe(false)
    })
  })
})

describe('pairs', () => {
  const number = (value: string | null) => ({ type: 'number', text: value }) as const
  const blur = (row: AdvancedSettingsPageRow): DraftAction => ({ type: 'blur', row })
  const reveal = (row: AdvancedSettingsPageRow): DraftAction => ({ type: 'reveal', key: row.key })
  // The page gives each action of a pair row both rows of its pair.
  const applyInPair = (pair: PairRows, actions: DraftAction[], drafts: Drafts = {}) =>
    apply(
      actions.map((action) => ({ ...action, pair })),
      drafts
    )
  const shownErrors = (drafts: Drafts, rows: AdvancedSettingsPageRow[]) =>
    rows.map((row) => {
      const state = rowState(row, drafts[row.key], pairErrors(drafts, rows)[row.key])
      return state.error ?? state.pairError
    })

  // One line per cluster pair of the error table: low and high in violation, then the text on each row.
  const PAIR_LINES = [
    {
      lowDefinition: MIN_INSTANCES,
      highDefinition: MAX_INSTANCES,
      lowValue: 30,
      highValue: 25,
      lowText: 'Must not be above the maximum (25).',
      highText: 'Must not be below the minimum (30).',
    },
    {
      lowDefinition: GATEWAY_CPU_REQUEST,
      highDefinition: GATEWAY_CPU_LIMIT,
      lowValue: 500,
      highValue: 250,
      lowText: 'Must not be above the limit (250 mCPU).',
      highText: 'Must not be below the request (500 mCPU).',
    },
    {
      lowDefinition: GATEWAY_MEMORY_REQUEST,
      highDefinition: GATEWAY_MEMORY_LIMIT,
      lowValue: 1024,
      highValue: 768,
      lowText: 'Must not be above the limit (768 MiB).',
      highText: 'Must not be below the request (1024 MiB).',
    },
    {
      lowDefinition: PROXY_MEMORY_REQUEST,
      highDefinition: PROXY_MEMORY_LIMIT,
      lowValue: 1024,
      highValue: 512,
      lowText: 'Must not be above the limit (512 MiB).',
      highText: 'Must not be below the request (1024 MiB).',
    },
    {
      lowDefinition: ALB_CPU_MIN,
      highDefinition: ALB_CPU_MAX,
      lowValue: 200,
      highValue: 100,
      lowText: 'Must not be above the maximum (100 mCPU).',
      highText: 'Must not be below the minimum (200 mCPU).',
    },
    {
      lowDefinition: ALB_MEMORY_MIN,
      highDefinition: ALB_MEMORY_MAX,
      lowValue: 512,
      highValue: 256,
      lowText: 'Must not be above the maximum (256 MiB).',
      highText: 'Must not be below the minimum (512 MiB).',
    },
  ]

  describe.each(PAIR_LINES)(
    '$lowDefinition.key and $highDefinition.key',
    ({ lowDefinition, highDefinition, lowValue, highValue, lowText, highText }) => {
      it('shows the error on both rows once the edited side is left, and blocks the edited key', () => {
        const low = pageRow(lowDefinition, lowValue)
        const high = pageRow(highDefinition, lowValue)
        const drafts = applyInPair({ low, high }, [edit(high, number(String(highValue)))])

        expect(pairErrors(drafts, [low, high])).toEqual({
          [low.key]: { text: lowText, shown: false },
          [high.key]: { text: highText, shown: false },
        })
        expect(shownErrors(drafts, [low, high])).toEqual([undefined, undefined])

        const left = applyInPair({ low, high }, [blur(high)], drafts)
        expect(shownErrors(left, [low, high])).toEqual([lowText, highText])
        expect(pendingChanges(left, [low, high])).toEqual({ values: {}, invalid: [high.key], stale: [] })
      })

      it('shows a stored violation on both rows on load, without listing it as invalid', () => {
        const low = pageRow(lowDefinition, lowValue)
        const high = pageRow(highDefinition, highValue)

        expect(shownErrors({}, [low, high])).toEqual([lowText, highText])
        expect(pendingChanges({}, [low, high])).toEqual({ values: {}, invalid: [], stale: [] })
      })
    }
  )

  it('lets the low side equal the high side', () => {
    const low = pageRow(MIN_INSTANCES, 25)
    const high = pageRow(MAX_INSTANCES, 25)

    expect(pairErrors({}, [low, high])).toEqual({})
  })

  it("reads the other side's valid draft before its saved value, in its unit", () => {
    const low = pageRow(GATEWAY_CPU_REQUEST, 500)
    const high = pageRow(GATEWAY_CPU_LIMIT, 250)
    const drafts = applyInPair({ low, high }, [edit(low, number('1 CPU')), edit(high, number('750')), blur(high)])

    expect(shownErrors(drafts, [low, high])).toEqual([
      'Must not be above the limit (750 mCPU).',
      'Must not be below the request (1000 mCPU).',
    ])
    expect(pendingChanges(drafts, [low, high]).invalid).toEqual([low.key, high.key])
  })

  it('skips the check while either side is invalid, showing only its own error', () => {
    const low = pageRow(MIN_INSTANCES, 30)
    const high = pageRow(MAX_INSTANCES, 25)
    const drafts = applyInPair({ low, high }, [edit(high, number('2x')), blur(high)])

    expect(pairErrors(drafts, [low, high])).toEqual({})
    expect(shownErrors(drafts, [low, high])).toEqual([undefined, 'Enter a number.'])
  })

  it('checks the proxy memory only when both sides are set', () => {
    const request = pageRow(PROXY_MEMORY_REQUEST, 1024)
    const limit = pageRow(PROXY_MEMORY_LIMIT, null)

    expect(pairErrors({}, [request, limit])).toEqual({})
    expect(
      pairErrors({}, [
        { ...request, saved: null },
        { ...limit, saved: 512 },
      ])
    ).toEqual({})

    const cleared = apply([edit(request, number(null))], {})
    expect(pairErrors(cleared, [request, { ...limit, saved: 512 }])).toEqual({})
    expect(pendingChanges(cleared, [request, limit]).values).toEqual({ [request.key]: null })
  })

  it('shows the error on both rows after a reveal of either draft', () => {
    const low = pageRow(MIN_INSTANCES, 3)
    const high = pageRow(MAX_INSTANCES, 25)
    const drafts = applyInPair({ low, high }, [edit(low, number('30')), edit(high, number('20'))])

    expect(shownErrors(drafts, [low, high])).toEqual([undefined, undefined])
    expect(shownErrors(applyInPair({ low, high }, [reveal(low)], drafts), [low, high])).toEqual([
      'Must not be above the maximum (20).',
      'Must not be below the minimum (30).',
    ])
    expect(shownErrors(applyInPair({ low, high }, [reveal(high)], drafts), [low, high])).toEqual([
      'Must not be above the maximum (20).',
      'Must not be below the minimum (30).',
    ])
  })

  it('clears the error on both rows when either side is fixed', () => {
    const low = pageRow(MIN_INSTANCES, 30)
    const high = pageRow(MAX_INSTANCES, 25)

    const highFixed = applyInPair({ low, high }, [edit(high, number('40')), blur(high)])
    expect(shownErrors(highFixed, [low, high])).toEqual([undefined, undefined])
    expect(pendingChanges(highFixed, [low, high]).values).toEqual({ [high.key]: 40 })

    const lowFixed = applyInPair({ low, high }, [edit(low, number('20')), blur(low)])
    expect(shownErrors(lowFixed, [low, high])).toEqual([undefined, undefined])
    expect(pendingChanges(lowFixed, [low, high]).values).toEqual({ [low.key]: 20 })
  })

  it('keeps a shown error on both rows through a keystroke that keeps the pair violated', () => {
    const low = pageRow(MIN_INSTANCES, 3)
    const high = pageRow(MAX_INSTANCES, 25)
    const revealed = applyInPair({ low, high }, [edit(high, number('2')), blur(high)])

    expect(shownErrors(applyInPair({ low, high }, [edit(high, number('1'))], revealed), [low, high])).toEqual([
      'Must not be above the maximum (1).',
      'Must not be below the minimum (3).',
    ])
  })

  it('waits for a reveal when a revealed draft that kept the pair valid turns it violated', () => {
    const low = pageRow(MIN_INSTANCES, 3)
    const high = pageRow(MAX_INSTANCES, 25)
    const left = applyInPair({ low, high }, [edit(high, number('30')), blur(high)])

    const violated = applyInPair({ low, high }, [edit(high, number('2'))], left)
    expect(shownErrors(violated, [low, high])).toEqual([undefined, undefined])
    expect(shownErrors(applyInPair({ low, high }, [reveal(high)], violated), [low, high])).toEqual([
      'Must not be above the maximum (2).',
      'Must not be below the minimum (3).',
    ])
  })

  it('waits for a reveal when an edit on the partner of a revealed valid draft makes the pair violated', () => {
    const low = pageRow(MIN_INSTANCES, 3)
    const high = pageRow(MAX_INSTANCES, 25)
    const left = applyInPair({ low, high }, [edit(low, number('10')), blur(low)])

    const violated = applyInPair({ low, high }, [edit(high, number('5'))], left)
    expect(shownErrors(violated, [low, high])).toEqual([undefined, undefined])
    expect(shownErrors(applyInPair({ low, high }, [reveal(high)], violated), [low, high])).toEqual([
      'Must not be above the maximum (5).',
      'Must not be below the minimum (10).',
    ])
  })

  it('waits for a new reveal when a shown error is fixed and the pair turns violated again', () => {
    const low = pageRow(MIN_INSTANCES, 3)
    const high = pageRow(MAX_INSTANCES, 25)
    const shown = applyInPair({ low, high }, [edit(high, number('2')), blur(high), edit(low, number('1'))])
    expect(shownErrors(shown, [low, high])).toEqual([undefined, undefined])

    const violatedAgain = applyInPair({ low, high }, [edit(low, number('4'))], shown)
    expect(shownErrors(violatedAgain, [low, high])).toEqual([undefined, undefined])
  })

  it('keeps a stored violation shown on both rows through a keystroke that keeps it violated', () => {
    const low = pageRow(MIN_INSTANCES, 30)
    const high = pageRow(MAX_INSTANCES, 25)

    expect(shownErrors(apply([edit(high, number('2'))]), [low, high])).toEqual([
      'Must not be above the maximum (2).',
      'Must not be below the minimum (30).',
    ])
    expect(shownErrors(apply([edit(low, number('305'))]), [low, high])).toEqual([
      'Must not be above the maximum (25).',
      'Must not be below the minimum (305).',
    ])
  })

  it('waits for a reveal when a fixed stored violation turns violated again', () => {
    const low = pageRow(MIN_INSTANCES, 30)
    const high = pageRow(MAX_INSTANCES, 25)
    const fixed = applyInPair({ low, high }, [edit(high, number('40')), blur(high)])

    const violatedAgain = applyInPair({ low, high }, [edit(high, number('4'))], fixed)
    expect(shownErrors(violatedAgain, [low, high])).toEqual([undefined, undefined])
    expect(shownErrors(applyInPair({ low, high }, [reveal(high)], violatedAgain), [low, high])).toEqual([
      'Must not be above the maximum (4).',
      'Must not be below the minimum (30).',
    ])
  })

  it('keeps a stored violation shown while the edited side is cleared, as clearing fixes nothing', () => {
    const low = pageRow(MIN_INSTANCES, 30)
    const high = pageRow(MAX_INSTANCES, 25)
    const cleared = applyInPair({ low, high }, [edit(high, number(null))])

    expect(shownErrors(applyInPair({ low, high }, [edit(high, number('4'))], cleared), [low, high])).toEqual([
      'Must not be above the maximum (4).',
      'Must not be below the minimum (30).',
    ])
  })

  it('waits for a reveal when a stored violation cleared on a side that can be unset turns violated again', () => {
    const request = pageRow(PROXY_MEMORY_REQUEST, 1024)
    const limit = pageRow(PROXY_MEMORY_LIMIT, 512)
    const pair = { low: request, high: limit }
    const cleared = applyInPair(pair, [edit(request, number(null))])
    expect(shownErrors(cleared, [request, limit])).toEqual([undefined, undefined])

    const violatedAgain = applyInPair(pair, [edit(request, number('900'))], cleared)
    expect(shownErrors(violatedAgain, [request, limit])).toEqual([undefined, undefined])
    expect(shownErrors(applyInPair(pair, [reveal(request)], violatedAgain), [request, limit])).toEqual([
      'Must not be above the limit (512 MiB).',
      'Must not be below the request (900 MiB).',
    ])
  })

  it('shows a stored violation saved as text on load', () => {
    const low = pageRow(MIN_INSTANCES, '30')
    const high = pageRow(MAX_INSTANCES, '25')

    expect(shownErrors({}, [low, high])).toEqual([
      'Must not be above the maximum (25).',
      'Must not be below the minimum (30).',
    ])
  })

  it('reads the saved value of a locked side, and shows no error on it', () => {
    const low = pageRow(MIN_INSTANCES, 30, {}, { editable: false })
    const high = pageRow(MAX_INSTANCES, 25)

    expect(shownErrors({}, [low, high])).toEqual([undefined, 'Must not be below the minimum (30).'])
  })
})

describe('useAdvancedSettingsDrafts', () => {
  it('keeps one entry per key, and resets on another cluster', () => {
    const row = pageRow(BOOLEAN, false)
    const { result, rerender } = renderHook(({ clusterId }) => useAdvancedSettingsDrafts(clusterId), {
      initialProps: { clusterId: 'cluster-1' },
    })

    act(() => result.current[1](edit(row, on)))
    act(() => result.current[1](edit(row, on)))
    expect(Object.keys(result.current[0])).toEqual(['karpenter.enabled'])

    rerender({ clusterId: 'cluster-2' })
    expect(result.current[0]).toEqual({})

    act(() => result.current[1](edit(pageRow(TIMEOUT, 60), text('90'))))
    expect(Object.keys(result.current[0])).toEqual(['envoy.timeout'])
  })

  it("doesn't bring back a cluster's drafts after visiting another one", () => {
    const row = pageRow(BOOLEAN, false)
    const { result, rerender } = renderHook(({ clusterId }) => useAdvancedSettingsDrafts(clusterId), {
      initialProps: { clusterId: 'cluster-1' },
    })

    act(() => result.current[1](edit(row, on)))
    rerender({ clusterId: 'cluster-2' })
    rerender({ clusterId: 'cluster-1' })

    expect(result.current[0]).toEqual({})
  })

  it("clears a cluster's saved drafts, and never those of the cluster shown once the save ends", () => {
    const row = pageRow(TIMEOUT, 60)
    const { result, rerender } = renderHook(({ clusterId }) => useAdvancedSettingsDrafts(clusterId), {
      initialProps: { clusterId: 'cluster-1' },
    })
    act(() => result.current[1](edit(row, text('90'))))
    const sent = result.current[0]

    rerender({ clusterId: 'cluster-2' })
    act(() => result.current[1](edit(row, text('90'))))
    act(() => result.current[1]({ type: 'saved', clusterId: 'cluster-1', sent, stored: { 'envoy.timeout': 90 } }))
    expect(Object.keys(result.current[0])).toEqual(['envoy.timeout'])

    act(() => result.current[1]({ type: 'saved', clusterId: 'cluster-2', sent, stored: { 'envoy.timeout': 90 } }))
    expect(result.current[0]).toEqual({})
  })

  describe('a draft whose row no longer takes a change', () => {
    const timeout = pageRow(TIMEOUT, 60)
    const tag = pageRow(TAG, '1.10')
    const messages = (discarded: readonly HiddenDraft[]) => discarded.map(discardedDraftMessage)

    function renderWithTwoDrafts(clusterId = 'cluster-1') {
      const renders: Drafts[] = []
      const rendered = renderHook(
        ({ rows, clusterId }: { rows?: AdvancedSettingsPageRow[]; clusterId: string }) => {
          const result = useAdvancedSettingsDrafts(clusterId, rows)
          renders.push(result[0])
          return result
        },
        { initialProps: { rows: [timeout, tag], clusterId } }
      )
      act(() => rendered.result.current[1](edit(timeout, text('90'))))
      act(() => rendered.result.current[1](edit(tag, text('1.11'))))
      renders.length = 0
      return { ...rendered, renders }
    }

    it('drops it once read-only, says so, and sends nothing for it once editable again', () => {
      const { result, rerender } = renderWithTwoDrafts()

      rerender({ rows: [{ ...timeout, editable: false }, tag], clusterId: 'cluster-1' })

      expect(Object.keys(result.current[0])).toEqual(['envoy.default_backend.tag'])
      expect(messages(result.current[2])).toEqual(['envoy.timeout: change discarded, the setting is now read-only'])

      rerender({ rows: [timeout, tag], clusterId: 'cluster-1' })

      expect(result.current[0]['envoy.timeout']).toBeUndefined()
      expect(rowState(timeout, result.current[0]['envoy.timeout'])).toEqual({
        badge: null,
        line: null,
        canReset: false,
      })
      expect(pendingChanges(result.current[0], [timeout, tag]).values).toEqual({ 'envoy.default_backend.tag': '1.11' })
    })

    it('never returns the hidden draft, not even from the render that hides it', () => {
      const { rerender, renders } = renderWithTwoDrafts()

      rerender({ rows: [{ ...timeout, editable: false }, tag], clusterId: 'cluster-1' })

      expect(renders.length).toBeGreaterThan(0)
      renders.forEach((drafts) => expect(Object.keys(drafts)).toEqual(['envoy.default_backend.tag']))
    })

    it('drops it once unsupported or gone, and says each one', () => {
      const { result, rerender } = renderWithTwoDrafts()

      rerender({ rows: [{ ...timeout, unsupported: true, editable: false }], clusterId: 'cluster-1' })

      expect(result.current[0]).toEqual({})
      expect(messages(result.current[2])).toEqual([
        'envoy.timeout: change discarded, the setting is no longer supported',
        'envoy.default_backend.tag: change discarded, the setting is no longer supported',
      ])
    })

    it('names a row that is gone by the label it was last shown with, across unknown rows', () => {
      const labelledTag = { ...tag, label: 'Default backend tag' }
      const { result, rerender } = renderWithTwoDrafts()
      rerender({ rows: [timeout, labelledTag], clusterId: 'cluster-1' })

      rerender({ rows: undefined, clusterId: 'cluster-1' })
      expect(Object.keys(result.current[0])).toEqual(['envoy.timeout', 'envoy.default_backend.tag'])

      rerender({ rows: [timeout], clusterId: 'cluster-1' })

      expect(Object.keys(result.current[0])).toEqual(['envoy.timeout'])
      expect(messages(result.current[2])).toEqual([
        'Default backend tag: change discarded, the setting is no longer supported',
      ])
    })

    it('takes new rows with the same content on every render', () => {
      const { result } = renderHook(() => useAdvancedSettingsDrafts('cluster-1', [{ ...timeout }, { ...tag }]))

      act(() => result.current[1](edit(timeout, text('90'))))

      expect(Object.keys(result.current[0])).toEqual(['envoy.timeout'])
      expect(result.current[2]).toEqual([])
    })

    it('keeps every draft while the rows are unknown', () => {
      const { result, rerender } = renderWithTwoDrafts()

      rerender({ rows: undefined, clusterId: 'cluster-1' })

      expect(Object.keys(result.current[0])).toEqual(['envoy.timeout', 'envoy.default_backend.tag'])
      expect(result.current[2]).toEqual([])
    })

    it('keeps the same discard until the next one, and forgets it on another cluster', () => {
      const { result, rerender } = renderWithTwoDrafts()
      rerender({ rows: [{ ...timeout, editable: false }, tag], clusterId: 'cluster-1' })
      const discarded = result.current[2]

      rerender({ rows: [{ ...timeout, editable: false }, { ...tag }], clusterId: 'cluster-1' })
      expect(result.current[2]).toBe(discarded)

      rerender({ rows: [timeout, tag], clusterId: 'cluster-2' })
      expect(result.current[2]).toEqual([])
      expect(result.current[0]).toEqual({})
    })
  })
})
