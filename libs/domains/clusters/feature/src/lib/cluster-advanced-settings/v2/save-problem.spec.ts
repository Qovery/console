import { type ClusterAdvancedSettingDefinition } from 'qovery-typescript-axios'
import { type ProblemRow, openRowProblems, saveProblem, settingsToFix } from './save-problem'
import { type Drafts } from './setting-drafts'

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
    [
      'a 409, until conflicts have their own case',
      { response: { status: 409, data: { conflicts: [] } } },
      { type: 'server' },
    ],
  ])('maps %s', (_, error, expected) => {
    expect(saveProblem(error, ROWS, SENT)).toEqual(expected)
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
