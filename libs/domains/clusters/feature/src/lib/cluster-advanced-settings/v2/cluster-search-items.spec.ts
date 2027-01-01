import { buildSettingsIndex, highlightRanges, searchSettings } from '@qovery/shared/util-js'
import { type AdvancedSettingsPageCategory, buildAdvancedSettingsPage } from './build-advanced-settings-page'
import { clusterSearchItems, matchesSettingsSearch } from './cluster-search-items'
import { CLUSTER_ADVANCED_SETTINGS_DEFINITIONS as DEFINITIONS } from './test-fixtures/cluster-advanced-settings-definitions'

const REQUEST_TIMEOUT = 'envoy.gateway_api.http_request_timeout_seconds'
const IDLE_TIMEOUTS = [
  'envoy.gateway_api.http_connection_idle_timeout_seconds',
  'envoy.gateway_api.http_stream_idle_timeout_seconds',
]
const PATH_SETTINGS = ['envoy.gateway_api.path.escaped_slashes_action', 'envoy.gateway_api.path.disable_merge_slashes']
const REDIS_SETTINGS = ['database.redis.deny_any_access', 'database.redis.allowed_cidrs']

// A cluster of no known kind, so every definition gets a row.
const CATEGORIES = buildAdvancedSettingsPage({
  definitions: DEFINITIONS,
  context: { settings: [] },
  values: {},
  cluster: { cloud_provider: 'AWS' },
})
const ITEMS = clusterSearchItems(CATEGORIES, DEFINITIONS)
const INDEX = buildSettingsIndex(ITEMS)
const PAGE_ORDER = ITEMS.map(({ key }) => key)

function search(query: string) {
  return searchSettings(INDEX, query)
}

function inPageOrder(keys: Iterable<string>): string[] {
  const matched = new Set(keys)
  return PAGE_ORDER.filter((key) => matched.has(key))
}

describe('clusterSearchItems', () => {
  it('maps every row of the page, in page order', () => {
    expect(ITEMS).toHaveLength(139)
    expect(PAGE_ORDER).toEqual(
      CATEGORIES.flatMap(({ topics }) => topics.flatMap(({ rows }) => rows.map(({ key }) => key)))
    )
  })

  it('carries the label, the sentence, the search words and the topic of a row', () => {
    expect(ITEMS.find(({ key }) => key === REQUEST_TIMEOUT)).toMatchObject({
      label: 'Request timeout',
      sentence: expect.stringContaining('504 error'),
      details: expect.stringContaining('BackendTrafficPolicy'),
      useCase: expect.stringContaining('cluster-wide timeout'),
      searchWords: expect.arrayContaining(['timeout', 'upload']),
      topicTitle: 'Timeouts and retries',
      topicSearchWords: ['504', 'gateway', 'timeout', 'slow', 'request', 'upload', 'websocket', 'streaming'],
    })
  })

  it('carries the title and the value of each choice', () => {
    expect(ITEMS.find(({ key }) => key === 'envoy.gateway_api.retry.retry_on')?.choiceTexts).toEqual(
      expect.arrayContaining(['5xx', 'gateway-error', 'reset-before-request'])
    )
  })

  it('reads choices, search words and topic words as missing when the API leaves them out', () => {
    const categories: AdvancedSettingsPageCategory[] = [
      {
        id: 'traffic',
        title: 'Traffic',
        hash: 'traffic',
        isOther: false,
        count: 2,
        topics: [
          {
            id: 'tls',
            title: 'TLS',
            rows: [
              {
                key: 'a.choice',
                label: 'A choice',
                valueText: '',
                unsupported: false,
                saved: null,
                default: { known: false },
                editable: true,
                definition: {
                  key: 'a.choice',
                  choices: [{ title: 'On', value: true }, { title: 'Level', value: 3 }, { value: { mode: 'x' } }, {}],
                },
              },
              {
                key: 'b.bare',
                label: 'b.bare',
                valueText: '',
                unsupported: false,
                saved: null,
                default: { known: false },
                editable: false,
              },
            ],
          },
        ],
      },
    ]

    expect(clusterSearchItems(categories, { categories: [{ id: 'traffic', topics: [{ id: 'tls' }] }] })).toEqual([
      expect.objectContaining({
        key: 'a.choice',
        choiceTexts: ['On', 'true', 'Level', '3'],
        searchWords: [],
        topicTitle: 'TLS',
        topicSearchWords: [],
      }),
      expect.objectContaining({ key: 'b.bare', choiceTexts: [], searchWords: [], topicSearchWords: [] }),
    ])
  })
})

describe('matchesSettingsSearch', () => {
  it('keeps the rows the search matched', () => {
    const matches = matchesSettingsSearch(search('idle timeout'))
    const rows = CATEGORIES.flatMap(({ topics }) => topics.flatMap(({ rows }) => rows))

    expect(rows.filter(matches).map(({ key }) => key)).toEqual(IDLE_TIMEOUTS)
  })
})

describe('the settings search on the real definitions', () => {
  it('puts the request timeout first for "504", by rank and not by page order', () => {
    const result = search('504')

    expect(result.mode).toBe('all-words')
    expect(result.order[0]).toBe(REQUEST_TIMEOUT)
    expect(inPageOrder(result.order)[0]).not.toBe(REQUEST_TIMEOUT)
  })

  it.each(DEFINITIONS.settings?.map(({ key }) => key) ?? [])('shows %s alone, pasted bare or with a value', (key) => {
    expect(search(key).order).toEqual([key])
    expect(search(`"${key}": true`).order).toEqual([key])
  })

  it('finds a setting from its docs anchor', () => {
    expect(search('envoy-gateway-api-http-request-timeout-seconds').order).toEqual([REQUEST_TIMEOUT])
    expect(search('aws-eks-enable_efs_addon').order).toEqual(['aws.eks.enable_efs_addon'])
  })

  it.each(['idle timeout', 'idle_timeout', 'IDLE Timeout', 'idle timeouts', 'ïdle tîmeout'])(
    'finds both idle timeouts for "%s"',
    (query) => {
      expect(search(query).order).toEqual(IDLE_TIMEOUTS)
    }
  )

  it('finds a label from an accented query', () => {
    expect(search('Réquest timéout').order[0]).toBe(REQUEST_TIMEOUT)
  })

  it('finds the path settings for an encoded slash, as typed', () => {
    expect(search('redirect %2F').order).toEqual(PATH_SETTINGS)
    expect(search('%2F').order.slice(0, 1)).toEqual(PATH_SETTINGS.slice(0, 1))
    expect(search('%2F').order).toEqual(expect.arrayContaining(PATH_SETTINGS))
  })

  it.each(DEFINITIONS.common_needs ?? [])('finds a setting for the common need "$text"', ({ search: query }) => {
    expect(query).toBeTruthy()
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- asserted just above
    expect(search(query!).order.length).toBeGreaterThan(0)
  })

  it('marks "ip" in static_ip_mode, never inside pipelines', () => {
    const details = ITEMS.find(({ key }) => key === 'k8s.api.allowed_public_access_cidrs')?.details ?? ''
    const marked = highlightRanges(details, ['ip']).map(([start, end]) => details.slice(start, end))

    expect(details).toContain('pipelines')
    expect(marked).toEqual(['ip'])
  })

  it('finds the Redis settings for "redis", and no redirect setting', () => {
    const result = search('redis')

    expect(result.order).toEqual(expect.arrayContaining(REDIS_SETTINGS))
    expect(result.order).not.toContain(PATH_SETTINGS[0])
    expect(result.order).not.toContain(PATH_SETTINGS[1])
  })

  it('puts the request timeout first among the closest matches for "504 Gateway Time-out"', () => {
    const result = search('504 Gateway Time-out')

    expect(result.mode).toBe('closest')
    expect(result.order[0]).toBe(REQUEST_TIMEOUT)
  })

  it('finds nothing for "413 Request Entity Too Large"', () => {
    expect(search('413 Request Entity Too Large')).toEqual({ mode: 'none', matches: new Map(), order: [] })
  })

  it('finds nothing for words no setting has', () => {
    expect(search('wordpress plugin').mode).toBe('none')
  })

  it('ignores stop words', () => {
    expect(search('database exposed on the internet').order).toEqual(search('database exposed internet').order)
    expect(search('database exposed on the internet').order.length).toBeGreaterThan(0)
  })

  it('puts the setting named by a partial key first, its stop word kept, for "retry_on"', () => {
    const result = search('retry_on')

    expect(result.order[0]).toBe('envoy.gateway_api.retry.retry_on')
  })

  it('finds the setting of a JSON line pasted with its braces', () => {
    expect(search('{"envoy.gateway_api.http_request_timeout_seconds":true}').order).toEqual([REQUEST_TIMEOUT])
    expect(search('{ "envoy.gateway_api.http_request_timeout_seconds": 30 },').order).toEqual([REQUEST_TIMEOUT])
  })

  it('searches "timeout = 30" as "timeout": the timeout settings, every word matched', () => {
    const result = search('timeout = 30')

    expect(result.mode).toBe('all-words')
    expect(result.order).toEqual(search('timeout').order)
    expect(result.order).toEqual(expect.arrayContaining([REQUEST_TIMEOUT, ...IDLE_TIMEOUTS]))
  })

  it('still puts the request timeout first for "request timeout = 30"', () => {
    const result = search('request timeout = 30')

    expect(result.mode).toBe('all-words')
    expect(result.order[0]).toBe(REQUEST_TIMEOUT)
  })

  it.each(['status: 504', 'reset reason: timeout'])('keeps the word after the colon of "%s"', (query) => {
    expect(search(query)).toEqual(search(query.replace(':', ' ')))
  })

  it('still searches "504" in "status: 504": the retry status codes, matched on both words', () => {
    const result = search('status: 504')

    expect(result.mode).toBe('all-words')
    expect(result.order[0]).toBe('envoy.gateway_api.retry.http_status_codes')
    expect(result.order.every((key) => search('504').order.includes(key))).toBe(true)
  })

  it('keeps every word of an error line with a colon in the middle', () => {
    const error = 'upstream connect error or disconnect/reset before headers. reset reason: connection timeout'

    expect(search(error)).toEqual(searchSettings(INDEX, error.replace(':', ' ')))
  })

  it('ranks the label above the topic words for "request timeout"', () => {
    const result = search('request timeout')

    expect(result.order[0]).toBe(REQUEST_TIMEOUT)
    expect(result.matches.get(REQUEST_TIMEOUT)?.fields).toEqual(expect.arrayContaining(['label', 'topicSearchWords']))
  })
})
