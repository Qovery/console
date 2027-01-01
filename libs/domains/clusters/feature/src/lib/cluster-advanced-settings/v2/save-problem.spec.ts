import { type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import {
  type ProblemRow,
  conflictText,
  openConflicts,
  openRowProblems,
  saveProblem,
  settingsToFix,
} from './save-problem'
import { type Drafts } from './setting-drafts'
import { type ValueTextDefinition, settingSummaryText } from './setting-value-text'

function definition(key: string, stored_as: string): ClusterAdvancedSettingDefinition {
  return { key, stored_as, boolean_texts: null, can_be_unset: false, default: null, secret_fields: [] }
}

function row(key: string, stored_as: string, overrides: Partial<ProblemRow> = {}): ProblemRow {
  return {
    key,
    label: `Label of ${key}`,
    saved: null,
    definition: definition(key, stored_as),
    editable: true,
    unsupported: false,
    ...overrides,
  }
}

const TIMEOUT = 'envoy.timeout'
const RETRIES = 'envoy.retries'
const NODE_SELECTOR = 'nginx.node_selector'
const LOCKED = 'karpenter.enabled'

const ROWS: ProblemRow[] = [
  row(TIMEOUT, 'NUMBER'),
  row(RETRIES, 'NUMBER'),
  row(NODE_SELECTOR, 'OBJECT'),
  row(LOCKED, 'BOOLEAN', { editable: false }),
]

const SENT: Drafts = {
  [TIMEOUT]: { base: 60, input: { type: 'text', text: '-1' }, parsed: { ok: true, value: -1 } },
  [RETRIES]: { base: 3, input: { type: 'text', text: '99' }, parsed: { ok: true, value: 99 } },
}

const refusal = (errors: unknown[], detail = 'Nothing was saved.') => ({
  response: { status: 400, data: { detail, errors } },
})

describe('saveProblem', () => {
  it.each([
    ['a network failure, without a response', { message: 'Network Error', name: 'AxiosError' }, { type: 'network' }],
    ['no error object at all', undefined, { type: 'network' }],
    ['a 403', { response: { status: 403, data: { detail: 'Forbidden' } } }, { type: 'forbidden' }],
    ['a 503', { response: { status: 503, data: { detail: 'Busy' } } }, { type: 'busy' }],
    ['a 500', { response: { status: 500, data: { detail: 'Internal error' } } }, { type: 'server' }],
  ])('maps %s', (_, error, expected) => {
    expect(saveProblem(error, ROWS, SENT)).toEqual(expected)
  })

  describe('a 409', () => {
    const conflict = (conflicts: unknown) => ({
      response: { status: 409, data: { detail: 'Someone else changed these settings.', conflicts } },
    })

    it.each([
      [
        'with a date',
        { key: TIMEOUT, current_value: 75, changed_at: '2027-01-01T11:58:00Z', origin: 'TERRAFORM_PROVIDER' },
        { currentValue: 75, changedAt: '2027-01-01T11:58:00Z', origin: 'TERRAFORM_PROVIDER' },
      ],
      [
        'without a date',
        { key: TIMEOUT, current_value: 75, changed_at: null, origin: 'CLI' },
        { currentValue: 75, changedAt: null, origin: 'CLI' },
      ],
      [
        'with an unknown origin and a value set back to nothing',
        { key: TIMEOUT, current_value: null, changed_at: null, origin: 'UNKNOWN' },
        { currentValue: null, changedAt: null, origin: 'UNKNOWN' },
      ],
      [
        'with an origin added after this page, a date that is not one and no value',
        { key: TIMEOUT, changed_at: 'yesterday', origin: 'MCP' },
        { currentValue: null, changedAt: null, origin: 'MCP' },
      ],
      [
        'without an origin',
        { key: TIMEOUT, current_value: 75, changed_at: null },
        { currentValue: 75, changedAt: null, origin: 'UNKNOWN' },
      ],
    ])('maps a conflict %s, with the value that was sent', (_, found, expected) => {
      expect(saveProblem(conflict([found]), ROWS, SENT)).toEqual({
        type: 'conflict',
        conflicts: { [TIMEOUT]: { ...expected, input: SENT[TIMEOUT].input } },
      })
    })

    it('ignores a conflict on a key that was not sent, or without a key', () => {
      const problem = saveProblem(
        conflict([
          { key: NODE_SELECTOR, current_value: { zone: 'a' }, changed_at: null, origin: 'API' },
          { key: 'constructor', current_value: 1, changed_at: null, origin: 'API' },
          { current_value: 1, origin: 'API' },
          null,
          { key: RETRIES, current_value: 5, changed_at: null, origin: 'GIT' },
        ]),
        ROWS,
        SENT
      )

      expect(problem).toEqual({
        type: 'conflict',
        conflicts: { [RETRIES]: { currentValue: 5, changedAt: null, origin: 'GIT', input: SENT[RETRIES].input } },
      })
    })

    it('maps a conflict on a sent setting named __proto__, and none on toString, which was not sent', () => {
      const sent: Drafts = { [RETRIES]: SENT[RETRIES], ['__proto__']: SENT[TIMEOUT] }

      const problem = saveProblem(
        conflict([
          { key: 'toString', current_value: 1, changed_at: null, origin: 'API' },
          { key: '__proto__', current_value: 75, changed_at: null, origin: 'API' },
        ]),
        [...ROWS, row('toString', 'NUMBER'), row('__proto__', 'NUMBER')],
        sent
      )

      expect(problem.type === 'conflict' && Object.entries(problem.conflicts)).toEqual([
        ['__proto__', { currentValue: 75, changedAt: null, origin: 'API', input: SENT[TIMEOUT].input }],
      ])
    })

    it.each([
      ['no conflict the request sent', [{ key: NODE_SELECTOR, current_value: 1, origin: 'API' }]],
      ['an empty list', []],
      ['a list that is not one', 'oops'],
    ])('falls back to the generic failure for %s', (_, conflicts) => {
      expect(saveProblem(conflict(conflicts), ROWS, SENT)).toEqual({ type: 'server' })
    })
  })

  it('puts each REQUEST error under its own setting, in the API words, with the value that was sent', () => {
    const problem = saveProblem(
      refusal([
        { key: RETRIES, code: 'INVALID_VALUE', message: 'Must be at most 10.', source: 'REQUEST' },
        { key: TIMEOUT, code: 'INVALID_VALUE', message: 'Must be positive.', source: 'request' },
      ]),
      ROWS,
      SENT
    )

    expect(problem).toEqual({
      type: 'refused',
      rows: {
        [RETRIES]: { message: 'Must be at most 10.', blocksSave: true, input: SENT[RETRIES].input },
        [TIMEOUT]: { message: 'Must be positive.', blocksSave: true, input: SENT[TIMEOUT].input },
      },
      page: [],
    })
  })

  it('shows a REQUEST error on a setting that was not sent under its row, without blocking Save', () => {
    const problem = saveProblem(
      refusal([{ key: RETRIES, code: 'INVALID_VALUE', message: 'Must be below the timeout.', source: 'REQUEST' }]),
      ROWS,
      { [TIMEOUT]: SENT[TIMEOUT] }
    )

    expect(problem).toEqual({
      type: 'refused',
      rows: { [RETRIES]: { message: 'Must be below the timeout.', blocksSave: false } },
      page: [],
    })
  })

  it('reads keys named like Object.prototype members as their own settings', () => {
    const rows = [...ROWS, row('toString', 'NUMBER'), row('__proto__', 'NUMBER')]
    const problem = saveProblem(
      refusal([
        { key: 'toString', message: 'Must be below the timeout.', source: 'REQUEST' },
        { key: '__proto__', message: 'Must be positive.', source: 'REQUEST' },
        { key: 'constructor', message: 'Unknown key.', source: 'REQUEST' },
      ]),
      rows,
      SENT
    )

    expect(problem.type === 'refused' && Object.entries(problem.rows)).toEqual([
      ['toString', { message: 'Must be below the timeout.', blocksSave: false, input: undefined }],
      ['__proto__', { message: 'Must be positive.', blocksSave: false, input: undefined }],
    ])
    expect(problem).toMatchObject({ page: [{ key: 'constructor', message: 'constructor: Unknown key.' }] })
  })

  it('shows a STORED error on a row with a field as the saved value, without blocking Save', () => {
    const problem = saveProblem(
      refusal([{ key: RETRIES, code: 'INVALID_VALUE', message: 'Must be at most 10.', source: 'STORED' }]),
      ROWS,
      {}
    )

    expect(problem).toEqual({
      type: 'refused',
      rows: { [RETRIES]: { message: 'The saved value is invalid: Must be at most 10.', blocksSave: false } },
      page: [],
    })
  })

  it('joins two errors on one setting, and blocks Save when one comes from the request', () => {
    const problem = saveProblem(
      refusal([
        { key: TIMEOUT, message: 'Must be positive.', source: 'STORED' },
        { key: TIMEOUT, message: 'Must be at most 600.', source: 'REQUEST' },
      ]),
      ROWS,
      SENT
    )

    expect(problem).toMatchObject({
      rows: {
        [TIMEOUT]: { message: 'The saved value is invalid: Must be positive. Must be at most 600.', blocksSave: true },
      },
    })
  })

  it('puts a STORED error on a setting with no field above the bar, says it is not the change and where to fix it', () => {
    const problem = saveProblem(
      refusal([{ key: NODE_SELECTOR, code: 'INVALID_VALUE', message: 'Unknown label "x".', source: 'STORED' }]),
      ROWS,
      SENT
    )

    expect(problem).toEqual({
      type: 'refused',
      rows: {},
      page: [
        {
          key: NODE_SELECTOR,
          message: `Label of ${NODE_SELECTOR}: the saved value is invalid and blocks every save: Unknown label "x". It isn't your change; change it with the Qovery API, CLI or Terraform.`,
        },
      ],
    })
  })

  it('puts a keyless error above the bar as the API wrote it', () => {
    const problem = saveProblem(
      refusal([{ key: '', code: 'INVALID_BODY', message: 'The body is not JSON.' }]),
      ROWS,
      SENT
    )

    expect(problem).toEqual({ type: 'refused', rows: {}, page: [{ key: '', message: 'The body is not JSON.' }] })
  })

  it('puts an error on a key not on the page above the bar, named by its key, never dropped', () => {
    const problem = saveProblem(
      refusal([{ key: 'gone.setting', code: 'UNKNOWN_KEY', message: 'Unknown key.', source: 'REQUEST' }]),
      ROWS,
      SENT
    )

    expect(problem).toEqual({
      type: 'refused',
      rows: {},
      page: [{ key: 'gone.setting', message: 'gone.setting: Unknown key.' }],
    })
  })

  it('puts an error on a read-only setting above the bar, named by its label', () => {
    const problem = saveProblem(refusal([{ key: LOCKED, code: 'NOT_EDITABLE', message: 'Read-only.' }]), ROWS, SENT)

    expect(problem).toMatchObject({ page: [{ key: LOCKED, message: `Label of ${LOCKED}: Read-only.` }] })
  })

  it('shows the detail above the bar for a refusal that lists no error', () => {
    expect(saveProblem(refusal([], 'Refused by a policy.'), ROWS, SENT)).toEqual({
      type: 'refused',
      rows: {},
      page: [{ key: '', message: 'Refused by a policy.' }],
    })
  })

  it('falls back to fixed text when the API gives no message, or one that is not text', () => {
    const problem = saveProblem(
      refusal([
        { key: TIMEOUT, source: 42 },
        { key: '', message: { html: '<b>' } },
      ]),
      ROWS,
      SENT
    )

    expect(problem).toMatchObject({
      rows: { [TIMEOUT]: { message: 'The API refused this value.' } },
      page: [{ key: '', message: 'The API refused this value.' }],
    })
  })

  it('ignores errors without a key and a list that is not one', () => {
    expect(saveProblem(refusal([null, { message: 'no key' }]), ROWS, SENT)).toMatchObject({
      page: [{ key: '', message: 'Nothing was saved.' }],
    })
    expect(saveProblem({ response: { status: 400, data: { errors: 'oops' } } }, ROWS, SENT)).toMatchObject({
      page: [{ key: '', message: 'The API refused this value.' }],
    })
  })

  it('reads nothing but the status, the errors and the detail', () => {
    const reads: string[] = []
    const watched = <T extends object>(name: string, target: T): T =>
      new Proxy(target, {
        get(object, property, receiver) {
          reads.push(`${name}.${String(property)}`)
          return Reflect.get(object, property, receiver)
        },
      })
    const data = watched('data', { detail: 'Nothing was saved.', errors: [], title: 'Bad Request' })
    const response = watched('response', { status: 400, data, headers: {}, config: {} })
    const error = watched('error', { message: 'Request failed', name: 'AxiosError', response })

    saveProblem(error, ROWS, SENT)

    expect(new Set(reads)).toEqual(
      new Set(['error.response', 'response.status', 'response.data', 'data.errors', 'data.detail'])
    )
  })

  it('reads nothing of a conflict answer but the status and the conflicts', () => {
    const reads: string[] = []
    const watched = <T extends object>(name: string, target: T): T =>
      new Proxy(target, {
        get(object, property, receiver) {
          reads.push(`${name}.${String(property)}`)
          return Reflect.get(object, property, receiver)
        },
      })
    const data = watched('data', { detail: 'Conflict.', conflicts: [], title: 'Conflict' })
    const response = watched('response', { status: 409, data, headers: {}, config: {} })
    const error = watched('error', { message: 'Request failed', name: 'AxiosError', response })

    saveProblem(error, ROWS, SENT)

    expect(new Set(reads)).toEqual(new Set(['error.response', 'response.status', 'response.data', 'data.conflicts']))
  })
})

describe('openConflicts', () => {
  const conflicts = {
    [TIMEOUT]: { currentValue: 75, changedAt: null, origin: 'CLI', input: SENT[TIMEOUT].input },
    [RETRIES]: { currentValue: 5, changedAt: null, origin: 'GIT', input: SENT[RETRIES].input },
  }

  it('keeps each conflict while its value is the one that was sent', () => {
    expect(openConflicts(conflicts, SENT)).toEqual(conflicts)
  })

  it('answers a conflict with Keep mine, which moves the base to the value found', () => {
    const drafts: Drafts = { ...SENT, [TIMEOUT]: { ...SENT[TIMEOUT], base: 75 } }
    expect(openConflicts(conflicts, drafts)).toEqual({ [RETRIES]: conflicts[RETRIES] })
  })

  it('answers a conflict with Use theirs, which drops the draft, or with a new edit', () => {
    const drafts: Drafts = { [TIMEOUT]: { ...SENT[TIMEOUT], input: { type: 'text', text: '120' } } }
    expect(openConflicts(conflicts, drafts)).toEqual({})
  })

  it('reads only own drafts: a conflict on toString or constructor without a draft is not open', () => {
    const found = { toString: conflicts[TIMEOUT], constructor: conflicts[RETRIES] }
    expect(openConflicts(found, {})).toEqual({})
  })
})

describe('conflictText', () => {
  const NUMBER = definition(TIMEOUT, 'NUMBER')
  const textOf = (valueDefinition: ValueTextDefinition) => (value: unknown) =>
    settingSummaryText(value, valueDefinition)

  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(new Date('2027-01-01T12:00:00Z'))
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it.each([
    ['TERRAFORM_PROVIDER', 'Terraform'],
    ['CLI', 'the Qovery CLI'],
    ['CONSOLE', 'someone in the Console'],
    ['API', 'the API'],
    ['GIT', 'Git'],
    ['SKILL', 'a Qovery skill'],
    ['QOVERY_INTERNAL', 'Qovery'],
    ['UNKNOWN', 'someone else'],
    ['MCP', 'someone else'],
    ['constructor', 'someone else'],
  ])('names the client for %s', (origin, by) => {
    expect(conflictText({ currentValue: 75, changedAt: null, origin }, textOf({ ...NUMBER, unit: 'seconds' }))).toBe(
      `Changed to 75 seconds by ${by}.`
    )
  })

  it('says when, with a date', () => {
    expect(
      conflictText(
        { currentValue: 75, changedAt: '2027-01-01T11:58:00Z', origin: 'TERRAFORM_PROVIDER' },
        textOf(NUMBER)
      )
    ).toBe('Changed to 75 by Terraform, 2 minutes ago.')
  })

  it('shows the value as the page does, secret fields masked', () => {
    const secret = { ...definition(NODE_SELECTOR, 'OBJECT'), secret_fields: ['token'] }
    expect(conflictText({ currentValue: null, changedAt: null, origin: 'API' }, textOf(NUMBER))).toBe(
      'Changed to Not set by the API.'
    )
    expect(
      conflictText({ currentValue: { token: 'fake-token', zone: 'a' }, changedAt: null, origin: 'API' }, textOf(secret))
    ).toBe('Changed to {"token":"••••••••","zone":"a"} by the API.')
  })
})

describe('openRowProblems', () => {
  const problems = {
    [TIMEOUT]: { message: 'Must be positive.', blocksSave: true, input: SENT[TIMEOUT].input },
    [RETRIES]: { message: 'The saved value is invalid: Must be at most 10.', blocksSave: false },
  }

  it('keeps a problem while its value is the one that was refused', () => {
    expect(openRowProblems(problems, { [TIMEOUT]: SENT[TIMEOUT] })).toEqual(problems)
  })

  it('drops a problem once its value is edited, undone or discarded', () => {
    const edited: Drafts = {
      [TIMEOUT]: { ...SENT[TIMEOUT], input: { type: 'text', text: '5' } },
      [RETRIES]: { ...SENT[RETRIES] },
    }
    expect(openRowProblems(problems, edited)).toEqual({})
    expect(openRowProblems(problems, {})).toEqual({ [RETRIES]: problems[RETRIES] })
  })
})

describe('settingsToFix', () => {
  it('counts each setting once, rows and keyed errors above the bar, not keyless ones', () => {
    const rows = { [TIMEOUT]: { message: 'Must be positive.', blocksSave: true } }
    expect(
      settingsToFix(rows, [
        { key: TIMEOUT, message: 'again' },
        { key: NODE_SELECTOR, message: 'stored' },
        { key: '', message: 'keyless' },
      ])
    ).toBe(2)
    expect(settingsToFix({}, [{ key: '', message: 'keyless' }])).toBe(0)
  })
})
