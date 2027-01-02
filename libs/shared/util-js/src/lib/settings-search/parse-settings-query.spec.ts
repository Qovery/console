import { parseSettingsQuery } from './parse-settings-query'

describe('parseSettingsQuery', () => {
  it.each([
    ['a bare key', 'envoy.gateway_api.http_request_timeout_seconds'],
    ['a quoted key with its value', '"envoy.gateway_api.http_request_timeout_seconds": true'],
    ['a key with an assigned value', 'envoy.gateway_api.http_request_timeout_seconds = 60'],
    ['a key in upper case with spaces around', '  ENVOY.Gateway_API.http_request_timeout_seconds  '],
    ['a key in backticks', '`envoy.gateway_api.http_request_timeout_seconds`'],
    ['a key in typographic quotes', '“envoy.gateway_api.http_request_timeout_seconds”: true'],
    ['a JSON line with its braces', '{"envoy.gateway_api.http_request_timeout_seconds":true}'],
    ['a JSON line with spaces and a trailing comma', '{ "envoy.gateway_api.http_request_timeout_seconds": 30 },'],
    ['a JSON entry with a trailing comma', '"envoy.gateway_api.http_request_timeout_seconds": true,'],
  ])('reads %s as the key token', (_, query) => {
    expect(parseSettingsQuery(query)).toEqual({
      keyToken: 'envoy.gateway_api.http_request_timeout_seconds',
      terms: ['envoy', 'gateway', 'api', 'http', 'request', 'timeout', 'seconds'],
    })
  })

  it('reads a docs anchor as a key token', () => {
    expect(parseSettingsQuery('aws-eks-enable_efs_addon').keyToken).toBe('aws-eks-enable_efs_addon')
  })

  it.each([
    ['a word', 'timeout'],
    ['several words', 'idle timeout'],
    ['an error with a reason', 'reason: upstream request timeout'],
    ['an error with a dashed word', '504 Gateway Time-out'],
    ['a number', '504'],
  ])('takes no key token from %s', (_, query) => {
    expect(parseSettingsQuery(query).keyToken).toBeUndefined()
  })

  it('splits on spaces and key separators, lower case and without accents', () => {
    expect(parseSettingsQuery('Réseau/IDLE_timeout, (proxy); "cdn"!').terms).toEqual([
      'reseau',
      'idle',
      'timeout',
      'proxy',
      'cdn',
    ])
  })

  it('splits words on "@", "#" and "&"', () => {
    expect(parseSettingsQuery('user@domain #504 tcp&udp').terms).toEqual(['user', 'domain', '504', 'tcp', 'udp'])
  })

  it('keeps an encoded slash as typed', () => {
    expect(parseSettingsQuery('redirect %2F').terms).toEqual(['redirect', '%2f'])
    expect(parseSettingsQuery('%252F').terms).toEqual(['%252f'])
  })

  it('drops stop words while another term remains', () => {
    expect(parseSettingsQuery('database exposed on the internet').terms).toEqual(['database', 'exposed', 'internet'])
  })

  it('keeps the stop words of a key token', () => {
    expect(parseSettingsQuery('retry_on')).toEqual({ keyToken: 'retry_on', terms: ['retry', 'on'] })
  })

  it('splits words on "="', () => {
    expect(parseSettingsQuery('timeout = 30 seconds').terms).toEqual(['timeout', '30', 'seconds'])
    expect(parseSettingsQuery('timeout=30s retries').terms).toEqual(['timeout', '30s', 'retries'])
  })

  it.each([
    ['= value', 'idle timeout = 30', ['idle', 'timeout']],
    ['=value', 'idle timeout=30', ['idle', 'timeout']],
    ['= quoted value', 'idle timeout = "30s"', ['idle', 'timeout']],
    ['= quoted value with spaces', 'timeout = "30 seconds"', ['timeout']],
    ['= quoted value with a colon', 'timeout = "a: b"', ['timeout']],
    ['= single-quoted value with spaces', "timeout = '30 seconds'", ['timeout']],
    ['= value in typographic quotes', 'timeout = “30 seconds”', ['timeout']],
    ['= value in typographic single quotes', 'timeout = ‘30 seconds’', ['timeout']],
  ])('drops a trailing %s from a query that is not a key', (_, query, terms) => {
    expect(parseSettingsQuery(query)).toEqual({ terms })
  })

  it.each([
    [
      'a colon in the middle of an error',
      'reason: upstream request timeout',
      ['reason', 'upstream', 'request', 'timeout'],
    ],
    ['several words after the colon', 'timeout = 30 seconds', ['timeout', '30', 'seconds']],
    ['a value alone', '= 30', ['30']],
    ['a trailing colon and value', 'idle timeout: true', ['idle', 'timeout', 'true']],
    ['an error ending in a colon and one word', 'reset reason: timeout', ['reset', 'reason', 'timeout']],
    ['an error ending in a colon and a status', 'status: 504', ['status', '504']],
    ['a colon and a quoted value', 'timeout: "30 seconds"', ['timeout', '30', 'seconds']],
  ])('keeps every word with %s', (_, query, terms) => {
    expect(parseSettingsQuery(query).terms).toEqual(terms)
  })

  it('keeps stop words when they are the whole query', () => {
    expect(parseSettingsQuery('on the').terms).toEqual(['on', 'the'])
  })

  it('keeps each term once', () => {
    expect(parseSettingsQuery('timeout Timeout').terms).toEqual(['timeout'])
  })

  it.each([
    ['an empty query', ''],
    ['spaces only', '  \t '],
    ['punctuation only', ' .:-_/=,;()"!? '],
    ['"@", "#" and "&" only', ' @ # & @#& '],
  ])('has no term and no key token for %s', (_, query) => {
    expect(parseSettingsQuery(query)).toEqual({ terms: [] })
  })
})
