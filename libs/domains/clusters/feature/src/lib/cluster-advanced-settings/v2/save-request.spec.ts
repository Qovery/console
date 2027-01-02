import { type AdvancedSettingContext, type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import { type AdvancedSettingsPageRow } from './build-advanced-settings-page'
import { CPU_THRESHOLD, IMAGE_RETENTION, MAX_INSTANCES, MIN_INSTANCES, PROXY_CPU_REQUEST } from './number-fixtures'
import { buildSaveRequest } from './save-request'
import { type FieldInput, defaultOf } from './setting-codec'
import { type DraftAction, type Drafts, changedDraftCount, draftsReducer, pairErrors } from './setting-drafts'

function definition(
  key: string,
  stored_as: string,
  overrides: Partial<ClusterAdvancedSettingDefinition> = {}
): ClusterAdvancedSettingDefinition {
  return { key, stored_as, boolean_texts: null, can_be_unset: false, default: null, secret_fields: [], ...overrides }
}

function pageRow(
  settingDefinition: ClusterAdvancedSettingDefinition,
  saved: unknown,
  overrides: Partial<AdvancedSettingsPageRow> = {},
  context: Partial<AdvancedSettingContext> = {}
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
    ...overrides,
  }
}

const edit = (row: AdvancedSettingsPageRow, input: FieldInput): DraftAction => ({ type: 'edit', row, input })
const text = (value: string | null) => ({ type: 'text', text: value }) as const

function apply(actions: DraftAction[], drafts: Drafts = {}): Drafts {
  return actions.reduce(draftsReducer, drafts)
}

const TIMEOUT_DEFINITION = definition('envoy.timeout', 'NUMBER', { default: 60 })
const TIMEOUT = pageRow(TIMEOUT_DEFINITION, 30)
const RETRIES = pageRow(definition('envoy.retries', 'NUMBER', { default: 3 }), 3)
const MTLS = pageRow(definition('security.mtls', 'BOOLEAN', { default: false }), false)
const TAG = pageRow(definition('envoy.default_backend.tag', 'TEXT', { default: '1.10' }), '1.12')

describe('buildSaveRequest', () => {
  it('sends exactly the two edited keys, with the same two in expected, each at its draft base', () => {
    const drafts = apply([edit(TIMEOUT, text('90')), edit(MTLS, { type: 'toggle', on: true })])

    const request = buildSaveRequest(drafts, [TIMEOUT, RETRIES, MTLS, TAG])

    expect(request).toEqual({
      type: 'send',
      patchRequest: {
        changes: { 'envoy.timeout': 90, 'security.mtls': true },
        expected: { 'envoy.timeout': 30, 'security.mtls': false },
      },
      sent: drafts,
    })
    expect(request).not.toHaveProperty('patchRequest.reset')
  })

  it('keeps the base a draft started from when the rows now carry another saved value', () => {
    const drafts = apply([edit(TIMEOUT, text('90'))])
    const refetched = { ...TIMEOUT, saved: 45 }

    const request = buildSaveRequest(drafts, [refetched])

    expect(request).toMatchObject({
      patchRequest: { changes: { 'envoy.timeout': 90 }, expected: { 'envoy.timeout': 30 } },
    })
  })

  it('sends a reset in changes, with the default the page showed, never in reset', () => {
    const drafts = apply([{ type: 'reset', row: TAG }])

    const request = buildSaveRequest(drafts, [TAG])

    expect(request).toEqual({
      type: 'send',
      patchRequest: {
        changes: { 'envoy.default_backend.tag': '1.10' },
        expected: { 'envoy.default_backend.tag': '1.12' },
      },
      sent: drafts,
    })
  })

  it.each([
    ['read-only', { editable: false }],
    ['unsupported', { unsupported: true }],
    ['secret-field', { definition: { ...TIMEOUT_DEFINITION, secret_fields: ['tls_key'] } }],
    ['without a toggle or text field', { definition: { ...TIMEOUT_DEFINITION, stored_as: 'OBJECT' } }],
  ] as [string, Partial<AdvancedSettingsPageRow>][])('never sends a %s setting, even with a draft', (_, overrides) => {
    const drafts = apply([edit(TIMEOUT, text('90')), edit(RETRIES, text('5'))])

    const request = buildSaveRequest(drafts, [{ ...TIMEOUT, ...overrides }, RETRIES])

    expect(request).toMatchObject({
      patchRequest: { changes: { 'envoy.retries': 5 }, expected: { 'envoy.retries': 3 } },
      sent: { 'envoy.retries': drafts['envoy.retries'] },
    })
  })

  it("never sends a key that isn't among this cluster's rows", () => {
    const drafts = apply([edit(TIMEOUT, text('90')), edit(RETRIES, text('5'))])

    const request = buildSaveRequest(drafts, [RETRIES])

    expect(request).toMatchObject({ patchRequest: { changes: { 'envoy.retries': 5 } } })
    expect(request).not.toHaveProperty(['patchRequest', 'changes', 'envoy.timeout'])
    expect(request).not.toHaveProperty(['patchRequest', 'expected', 'envoy.timeout'])
  })

  it('sends nothing and names the invalid settings, in page order, while one has a local error', () => {
    const drafts = apply([edit(TAG, text('1.13')), edit(RETRIES, text('five')), edit(TIMEOUT, text('abc'))])

    expect(buildSaveRequest(drafts, [TIMEOUT, RETRIES, TAG])).toEqual({
      type: 'fix',
      keys: ['envoy.timeout', 'envoy.retries'],
    })
  })

  it('has nothing to send without a draft', () => {
    expect(buildSaveRequest({}, [TIMEOUT, RETRIES])).toEqual({ type: 'nothing' })
  })

  describe('with number fields', () => {
    const CPU = pageRow(CPU_THRESHOLD, 0.5)
    const RETENTION = pageRow(IMAGE_RETENTION, 31536000)
    const PROXY_CPU = pageRow(PROXY_CPU_REQUEST, 500)
    const number = (value: string) => ({ type: 'number', text: value }) as const

    it.each([
      ['a text that is no number', CPU, 'abc'],
      ['a value above the maximum', PROXY_CPU, '5000'],
      ['a value below the minimum', PROXY_CPU, '50'],
      ['a value that is not whole', PROXY_CPU, '150.5'],
    ])('sends nothing and names the field while it holds %s, even before its error shows', (_, row, typed) => {
      const drafts = apply([edit(RETENTION, number('30')), edit(row, number(typed))])

      expect(drafts[row.key].revealed).toBeUndefined()
      expect(buildSaveRequest(drafts, [CPU, RETENTION, PROXY_CPU])).toEqual({ type: 'fix', keys: [row.key] })
    })

    it('sends the stored value of what was typed in the unit shown: 80% as 0.8, 30 days as 2592000', () => {
      const drafts = apply([edit(CPU, number('80%')), edit(RETENTION, number('30 days'))])

      expect(buildSaveRequest(drafts, [CPU, RETENTION])).toEqual({
        type: 'send',
        patchRequest: {
          changes: { [CPU_THRESHOLD.key]: 0.8, [IMAGE_RETENTION.key]: 2592000 },
          expected: { [CPU_THRESHOLD.key]: 0.5, [IMAGE_RETENTION.key]: 31536000 },
        },
        sent: drafts,
      })
    })
  })

  describe('with a pair', () => {
    const number = (value: string) => ({ type: 'number', text: value }) as const
    const RETENTION = pageRow(IMAGE_RETENTION, 31536000)
    const storedViolation = () => [pageRow(MIN_INSTANCES, 30), pageRow(MAX_INSTANCES, 25), RETENTION]

    it('sends nothing and names both sides while a draft breaks the pair, even before its error shows', () => {
      const rows = [pageRow(MIN_INSTANCES, 3), pageRow(MAX_INSTANCES, 25), RETENTION]
      const drafts = apply([edit(rows[0], number('30')), edit(RETENTION, number('30'))])

      expect(pairErrors(drafts, rows)[MIN_INSTANCES.key].shown).toBe(false)
      expect(buildSaveRequest(drafts, rows)).toEqual({ type: 'fix', keys: [MIN_INSTANCES.key, MAX_INSTANCES.key] })
      expect(changedDraftCount(drafts, rows)).toBe(2)
    })

    it('sends nothing and names both sides of a stored violation shown on load, which the count leaves out', () => {
      const rows = storedViolation()
      const drafts = apply([edit(RETENTION, number('30'))])

      expect(pairErrors(drafts, rows)[MIN_INSTANCES.key].shown).toBe(true)
      expect(buildSaveRequest(drafts, rows)).toEqual({ type: 'fix', keys: [MIN_INSTANCES.key, MAX_INSTANCES.key] })
      expect(changedDraftCount(drafts, rows)).toBe(1)
    })

    it('sends the fixed side against its stored value once the stored violation is fixed, and not its partner', () => {
      const rows = storedViolation()
      const drafts = apply([edit(rows[1], number('40'))])

      expect(buildSaveRequest(drafts, rows)).toEqual({
        type: 'send',
        patchRequest: { changes: { [MAX_INSTANCES.key]: 40 }, expected: { [MAX_INSTANCES.key]: 25 } },
        sent: drafts,
      })
      expect(changedDraftCount(drafts, rows)).toBe(1)
    })

    it('has nothing to send for a stored violation without a draft', () => {
      expect(buildSaveRequest({}, storedViolation())).toEqual({ type: 'nothing' })
      expect(changedDraftCount({}, storedViolation())).toBe(0)
    })
  })
})

describe('clearing saved drafts', () => {
  const saved = (sent: Drafts, stored: Record<string, unknown> = {}): DraftAction => ({
    type: 'saved',
    clusterId: 'cluster-id',
    sent,
    stored,
  })

  it('clears exactly the drafts that were sent, matched by key and value', () => {
    const drafts = apply([edit(TIMEOUT, text('90')), edit(RETRIES, text('5')), edit(TAG, text('1.13'))])
    const sent = { 'envoy.timeout': { ...drafts['envoy.timeout'] }, 'envoy.retries': { ...drafts['envoy.retries'] } }

    expect(draftsReducer(drafts, saved(sent, { 'envoy.timeout': 90, 'envoy.retries': 5 }))).toEqual({
      'envoy.default_backend.tag': drafts['envoy.default_backend.tag'],
    })
  })

  it('clears a draft edited during the save and then back to the value sent', () => {
    const sentDrafts = apply([edit(TIMEOUT, text('90'))])
    const current = apply([edit(TIMEOUT, text('95')), edit(TIMEOUT, text('90'))], sentDrafts)

    expect(draftsReducer(current, saved(sentDrafts, { 'envoy.timeout': 90 }))).toEqual({})
  })

  it('keeps a draft edited again while its save was in flight, based on the value that save stored', () => {
    const sentDrafts = apply([edit(TIMEOUT, text('90'))])
    const current = apply([edit(TIMEOUT, text('95')), edit(RETRIES, text('5'))], sentDrafts)

    const next = draftsReducer(current, saved(sentDrafts, { 'envoy.timeout': 90, 'envoy.retries': 3 }))

    expect(next).toEqual({
      'envoy.timeout': { ...current['envoy.timeout'], base: 90 },
      'envoy.retries': current['envoy.retries'],
    })
    expect(buildSaveRequest(next, [{ ...TIMEOUT, saved: 90 }, RETRIES])).toMatchObject({
      patchRequest: { expected: { 'envoy.timeout': 90, 'envoy.retries': 3 } },
    })
  })

  it('bases a draft edited during a reset on the default that reset sent, when the stored settings omit it', () => {
    const sentDrafts = apply([{ type: 'reset', row: TAG }])
    const current = apply([edit(TAG, text('1.14'))], sentDrafts)

    const next = draftsReducer(current, saved(sentDrafts))

    expect(next['envoy.default_backend.tag'].base).toBe('1.10')
  })

  it('discards every draft named', () => {
    const drafts = apply([edit(TIMEOUT, text('90')), edit(RETRIES, text('5'))])

    expect(draftsReducer(drafts, { type: 'discard', keys: Object.keys(drafts) })).toEqual({})
  })
})
