import { SETTINGS_SEARCH_TIER, type SearchableSetting, buildSettingsIndex, searchSettings } from './search-settings'

function search(items: SearchableSetting[], query: string) {
  return searchSettings(buildSettingsIndex(items), query)
}

describe('searchSettings', () => {
  describe('tiers', () => {
    const TIERED: SearchableSetting[] = [
      { key: 'z.topic_words', topicSearchWords: ['gateway'] },
      { key: 'z.topic_title', topicTitle: 'Gateway capacity' },
      { key: 'z.use_case', useCase: 'Tune the gateway for uploads.' },
      { key: 'z.details', details: 'The gateway reads this value.' },
      { key: 'z.choices', choiceTexts: ['Gateway only', 'GATEWAY'] },
      { key: 'z.sentence', sentence: 'How long the gateway waits.' },
      { key: 'z.search_words', searchWords: ['gateway', 'proxy'] },
      { key: 'z.label', label: 'Gateway timeout' },
      { key: 'gateway.prefixed', label: 'Prefixed key' },
      { key: 'gateway', label: 'Not a key token' },
    ]

    it('ranks label, search words, sentence, the rest, then topic words', () => {
      const result = search(TIERED, 'gateway')

      expect(result.mode).toBe('all-words')
      expect(result.order).toEqual([
        'z.label',
        'gateway.prefixed',
        'gateway',
        'z.search_words',
        'z.sentence',
        'z.topic_title',
        'z.use_case',
        'z.details',
        'z.choices',
        'z.topic_words',
      ])
      expect(result.matches.get('z.label')?.tier).toBe(SETTINGS_SEARCH_TIER.label)
      expect(result.matches.get('z.search_words')?.tier).toBe(SETTINGS_SEARCH_TIER.searchWords)
      expect(result.matches.get('z.sentence')?.tier).toBe(SETTINGS_SEARCH_TIER.sentence)
      expect(result.matches.get('z.details')?.tier).toBe(SETTINGS_SEARCH_TIER.other)
      expect(result.matches.get('z.topic_words')?.tier).toBe(SETTINGS_SEARCH_TIER.topicSearchWords)
    })

    it('ranks key prefixes above every word match', () => {
      const result = search(
        [
          { key: 'aws.vpc_flow_logs', label: 'VPC flow logs' },
          { key: 'aws.eks.logs_retention', label: 'Log retention on aws eks' },
          { key: 'gcp.logs', sentence: 'Like aws.eks, for GCP.' },
          { key: 'aws.eks.enable_efs', label: 'EFS' },
        ],
        'aws.eks'
      )

      expect(result.order).toEqual(['aws.eks.logs_retention', 'aws.eks.enable_efs', 'gcp.logs'])
      expect(result.matches.get('aws.eks.enable_efs')).toEqual({
        tier: SETTINGS_SEARCH_TIER.keyPrefix,
        fields: ['key'],
        terms: ['aws', 'eks'],
      })
      expect(result.matches.get('gcp.logs')?.tier).toBe(SETTINGS_SEARCH_TIER.sentence)
    })

    it('shows an exact key alone, above its key prefixes', () => {
      const result = search(
        [
          { key: 'aws.eks.enable_efs_addon', label: 'EFS' },
          { key: 'aws.eks.enable_efs', label: 'EFS add-on', sentence: 'aws.eks.enable_efs_addon is next to it' },
          { key: 'aws.eks.enable_efs_addon_v2', label: 'EFS v2' },
        ],
        'aws.eks.enable_efs_addon'
      )

      expect(result.order).toEqual(['aws.eks.enable_efs_addon'])
      expect(result.matches.get('aws.eks.enable_efs_addon')?.tier).toBe(SETTINGS_SEARCH_TIER.exactKey)
    })

    it('compares keys with dots, underscores and dashes folded together', () => {
      const result = search([{ key: 'aws.eks.enable_efs_addon' }, { key: 'aws.eks' }], 'aws-eks-enable_efs-addon')

      expect(result.order).toEqual(['aws.eks.enable_efs_addon'])
    })

    it('ranks a key token equal to a search word as an exact key', () => {
      const result = search(
        [
          { key: 'envoy.gateway_api.compression', searchWords: ['envoy.controller.enable_compression'] },
          { key: 'envoy.controller.enable_compression_level' },
        ],
        '"envoy.controller.enable-compression": true'
      )

      expect(result.order).toEqual(['envoy.gateway_api.compression'])
      expect(result.matches.get('envoy.gateway_api.compression')).toMatchObject({
        tier: SETTINGS_SEARCH_TIER.exactKey,
        fields: ['searchWords'],
      })
    })

    it('falls back to the words of a key token that names no key', () => {
      const result = search(
        [{ key: 'envoy.request_timeout', label: 'Request timeout' }, { key: 'envoy.idle' }],
        'request_timeout'
      )

      expect(result.mode).toBe('all-words')
      expect(result.order).toEqual(['envoy.request_timeout'])
      expect(result.matches.get('envoy.request_timeout')?.tier).toBe(SETTINGS_SEARCH_TIER.label)
    })

    it('takes the weakest tier among the terms, each at its best', () => {
      const result = search(
        [
          { key: 'b.first', label: 'Idle', topicSearchWords: ['timeout'] },
          { key: 'b.second', label: 'Idle timeout' },
          { key: 'b.third', sentence: 'Idle timeout', label: 'Timeout' },
        ],
        'idle timeout'
      )

      expect(result.order).toEqual(['b.second', 'b.third', 'b.first'])
      expect(result.matches.get('b.third')?.tier).toBe(SETTINGS_SEARCH_TIER.sentence)
      expect(result.matches.get('b.first')?.tier).toBe(SETTINGS_SEARCH_TIER.topicSearchWords)
    })

    it('keeps catalogue order between rows of the same tier', () => {
      const result = search(
        [
          { key: 'c.one', label: 'Timeout one' },
          { key: 'c.two', label: 'Timeout two' },
          { key: 'c.three', label: 'Timeout three' },
        ],
        'timeout'
      )

      expect(result.order).toEqual(['c.one', 'c.two', 'c.three'])
    })
  })

  describe('words', () => {
    const ITEMS: SearchableSetting[] = [
      { key: 'net.allowed_ips', label: 'Allowed IP ranges' },
      { key: 'ci.pipeline', label: 'Pipeline concurrency' },
      { key: 'net.node_count', label: 'Node count', sentence: 'How many classes of node run.' },
      { key: 'net.timeout_value', label: 'Timeout' },
      { key: 'net.address_list', label: 'Address list' },
      { key: 'ui.box', label: 'Box size' },
      { key: 'ui.locale', label: 'Région préférée' },
    ]

    it('matches the start of a word, never inside it', () => {
      expect(search(ITEMS, 'ip').order).toEqual(['net.allowed_ips'])
      expect(search(ITEMS, 'line').mode).toBe('none')
    })

    it.each([
      ['an -s plural', 'timeouts', 'net.timeout_value'],
      ['an -es plural', 'boxes', 'ui.box'],
      ['an -es plural on a double s', 'addresses', 'net.address_list'],
      ['an -es plural on its -e singular', 'nodes', 'net.node_count'],
    ])('folds %s', (_, query, key) => {
      expect(search(ITEMS, query).order).toEqual([key])
    })

    it('ignores case and accents on both sides', () => {
      expect(search(ITEMS, 'REGION PREFEREE').order).toEqual(['ui.locale'])
      expect(search(ITEMS, 'régîon').order).toEqual(['ui.locale'])
    })

    it('requires every word', () => {
      expect(search(ITEMS, 'node count').order).toEqual(['net.node_count'])
      expect(search(ITEMS, 'allowed node').mode).toBe('none')
    })

    it('drops stop words while another term remains', () => {
      expect(search(ITEMS, 'the count of nodes').order).toEqual(['net.node_count'])
    })

    it('reports the fields and the terms each row matched', () => {
      expect(search(ITEMS, 'nodes').matches.get('net.node_count')).toEqual({
        tier: SETTINGS_SEARCH_TIER.label,
        fields: ['key', 'label', 'sentence'],
        terms: ['nodes'],
      })
    })

    it('never searches what is not given, such as values', () => {
      expect(search([{ key: 'a.b', label: 'Retention' }], '30').mode).toBe('none')
    })
  })

  describe('closest matches', () => {
    const ITEMS: SearchableSetting[] = [
      { key: 'g.one', label: 'Retry', sentence: 'Retries when the gateway answers 502.' },
      { key: 'g.two', label: 'Request timeout', sentence: 'Visitors get a 504 from the gateway.' },
      { key: 'g.three', label: 'Idle timeout' },
    ]

    it('keeps the rows with the most terms when they reach two terms and two thirds of them', () => {
      const result = search(ITEMS, '504 gateway timeout cancelled')

      expect(result.mode).toBe('closest')
      expect(result.order).toEqual(['g.two'])
      expect(result.matches.get('g.two')).toEqual({
        tier: SETTINGS_SEARCH_TIER.sentence,
        fields: ['label', 'sentence'],
        terms: ['504', 'gateway', 'timeout'],
      })
    })

    it('keeps every row tied on the most terms', () => {
      expect(search(ITEMS, 'gateway answers 504').order).toEqual(['g.one', 'g.two'])
    })

    it('finds nothing below two thirds of the terms', () => {
      expect(search(ITEMS, '504 gateway entity too large').mode).toBe('none')
    })

    it('finds nothing with a single matched term', () => {
      expect(search(ITEMS, 'idle cancelled').mode).toBe('none')
    })
  })

  it('finds nothing for a query no row matches', () => {
    const result = search([{ key: 'a.b', label: 'Retention' }], 'kubernetes')

    expect(result).toEqual({ mode: 'none', matches: new Map(), order: [] })
  })

  it.each([
    ['spaces only', '   '],
    ['punctuation only', ' .:-_/=,;()"!? '],
    ['"@", "#" and "&" only', ' @ # & '],
  ])('treats a query of %s as the empty query: every row, in catalogue order', (_, query) => {
    const items: SearchableSetting[] = [{ key: 'b.second' }, { key: 'a.first', label: 'First' }]

    expect(search(items, query)).toEqual(search(items, ''))
    expect(search(items, query).order).toEqual(['b.second', 'a.first'])
  })

  it('matches the words around "@", "#" and "&"', () => {
    const items: SearchableSetting[] = [{ key: 'a.b', label: 'TCP and UDP ports' }]

    expect(search(items, 'tcp&udp').order).toEqual(['a.b'])
    expect(search(items, '#ports').order).toEqual(['a.b'])
  })

  it('keeps every row in catalogue order for an empty query', () => {
    const result = search([{ key: 'b' }, { key: 'a' }], ' . ')

    expect(result.mode).toBe('all-words')
    expect(result.order).toEqual(['b', 'a'])
  })

  it('indexes a key once', () => {
    expect(
      search(
        [
          { key: 'a.b', label: 'One' },
          { key: 'a.b', label: 'Two' },
        ],
        'two'
      ).mode
    ).toBe('none')
  })
})
