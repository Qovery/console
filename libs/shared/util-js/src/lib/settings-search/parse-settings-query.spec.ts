import { parseSettingsQuery } from './parse-settings-query'

describe('parseSettingsQuery', () => {
  it.each([
    ['a bare key', 'envoy.gateway_api.http_request_timeout_seconds'],
    ['a quoted key with its value', '"envoy.gateway_api.http_request_timeout_seconds": true'],
    ['a key with an assigned value', 'envoy.gateway_api.http_request_timeout_seconds = 60'],
    ['a key in upper case with spaces around', '  ENVOY.Gateway_API.http_request_timeout_seconds  '],
    ['a key in backticks', '`envoy.gateway_api.http_request_timeout_seconds`'],
    ['a key in typographic quotes', '“envoy.gateway_api.http_request_timeout_seconds”: true'],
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

  it('keeps an encoded slash as typed', () => {
    expect(parseSettingsQuery('redirect %2F').terms).toEqual(['redirect', '%2f'])
    expect(parseSettingsQuery('%252F').terms).toEqual(['%252f'])
  })

  it('drops stop words while another term remains', () => {
    expect(parseSettingsQuery('database exposed on the internet').terms).toEqual(['database', 'exposed', 'internet'])
  })

  it('keeps stop words when they are the whole query', () => {
    expect(parseSettingsQuery('on the').terms).toEqual(['on', 'the'])
  })

  it('keeps each term once', () => {
    expect(parseSettingsQuery('timeout Timeout').terms).toEqual(['timeout'])
  })

  it('has no term for an empty query', () => {
    expect(parseSettingsQuery('  ').terms).toEqual([])
  })
})
