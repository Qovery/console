import { highlightRanges } from './highlight-ranges'

function marked(text: string, terms: string[]): string[] {
  return highlightRanges(text, terms).map(([start, end]) => text.slice(start, end))
}

describe('highlightRanges', () => {
  it('marks the start of each word a term begins', () => {
    expect(highlightRanges('Idle connection timeout', ['time', 'idle'])).toEqual([
      [0, 4],
      [16, 20],
    ])
  })

  it('marks several terms in one text', () => {
    expect(marked('How long the gateway waits for your services to answer.', ['gateway', 'wait', 'service'])).toEqual([
      'gateway',
      'wait',
      'service',
    ])
  })

  it('marks accented text from an unaccented term, on the original characters', () => {
    const text = 'Délai d’inactivité réseau'

    expect(marked(text, ['delai', 'inactivite', 'res'])).toEqual(['Délai', 'inactivité', 'rés'])
  })

  it('keeps a decomposed accent with the letter it follows', () => {
    const text = 'Re\u0301seau'

    expect(marked(text, ['re'])).toEqual(['Re\u0301'])
  })

  it('marks text written without accents from an accented term', () => {
    expect(marked('Idle timeout', ['tîme'])).toEqual(['time'])
  })

  it('marks the whole word a plural fold matches', () => {
    expect(marked('Node count', ['nodes'])).toEqual(['Node'])
  })

  it('marks key words between separators', () => {
    expect(marked('envoy.gateway_api.http_request_timeout_seconds', ['request', 'timeout'])).toEqual([
      'request',
      'timeout',
    ])
  })

  it('keeps an encoded slash as one word', () => {
    expect(marked('Keep %2F in paths', ['%2f'])).toEqual(['%2F'])
  })

  it('never marks inside a word', () => {
    expect(highlightRanges('Pipeline concurrency', ['ip'])).toEqual([])
  })

  it('never marks stop words', () => {
    expect(marked('Exposed on the internet', ['on', 'the', 'internet'])).toEqual(['internet'])
  })

  it('marks nothing without terms', () => {
    expect(highlightRanges('Idle timeout', [])).toEqual([])
  })
})
