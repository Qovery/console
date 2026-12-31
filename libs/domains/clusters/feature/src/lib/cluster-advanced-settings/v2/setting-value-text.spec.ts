import {
  MASKED_SECRET,
  NOT_SET,
  maskSecretFields,
  settingSummaryText,
  settingValueText,
  textLines,
} from './setting-value-text'

describe('settingValueText', () => {
  it('shows a string as it comes, never truncated', () => {
    const longText = 'x'.repeat(2_000)

    expect(settingValueText('single_binary')).toBe('single_binary')
    expect(settingValueText(longText)).toBe(longText)
  })

  it('shows JSON booleans as On and Off', () => {
    expect(settingValueText(true)).toBe('On')
    expect(settingValueText(false)).toBe('Off')
  })

  it('shows a number with the API unit, and alone without one', () => {
    expect(settingValueText(12, { unit: 'weeks' })).toBe('12 weeks')
    expect(settingValueText(0, { unit: 'seconds' })).toBe('0 seconds')
    expect(settingValueText(3)).toBe('3')
  })

  it('joins a list of plain values with commas', () => {
    expect(settingValueText(['api', 'audit'])).toBe('api, audit')
    expect(settingValueText([30, 60], { unit: 'seconds' })).toBe('30 seconds, 60 seconds')
  })

  it('shows an object and a list of objects as compact JSON', () => {
    expect(settingValueText({ team: 'platform', env: 'prod' })).toBe('{"team":"platform","env":"prod"}')
    expect(settingValueText([{ name: 'a' }, { name: 'b' }])).toBe('[{"name":"a"},{"name":"b"}]')
  })

  it.each([null, undefined])('reads %p as Not set', (value) => {
    expect(settingValueText(value)).toBe(NOT_SET)
  })

  it.each([
    ['', '""'],
    [[], '[]'],
    [{}, '{}'],
    [0, '0'],
  ])('reads %p as a value, never Not set', (value, text) => {
    expect(settingValueText(value)).toBe(text)
  })

  describe('BOOLEAN_TEXT', () => {
    const trueFalse = { stored_as: 'BOOLEAN_TEXT', boolean_texts: { on: 'true', off: 'false' } }
    const onOff = { stored_as: 'BOOLEAN_TEXT', boolean_texts: { on: 'on', off: 'off' } }

    it('reads the definition texts as On and Off', () => {
      expect(settingValueText('true', trueFalse)).toBe('On')
      expect(settingValueText('false', trueFalse)).toBe('Off')
      expect(settingValueText('on', onOff)).toBe('On')
      expect(settingValueText('off', onOff)).toBe('Off')
    })

    it('shows any other text as it is', () => {
      expect(settingValueText('yes', trueFalse)).toBe('yes')
      expect(settingValueText('on', trueFalse)).toBe('on')
      expect(settingValueText('', trueFalse)).toBe('""')
    })

    it('leaves the same texts alone on another storage', () => {
      expect(settingValueText('true', { stored_as: 'TEXT', boolean_texts: null })).toBe('true')
      expect(settingValueText('on')).toBe('on')
    })
  })

  it('masks every secret field before turning the value into text', () => {
    const fakeKey = 'fake-private-key-value'
    const text = settingValueText(
      { tls_crt: 'fake-certificate-value', tls_key: fakeKey },
      { secret_fields: ['tls_key'] }
    )

    expect(text).not.toContain(fakeKey)
    expect(text).toBe(`{"tls_crt":"fake-certificate-value","tls_key":"${MASKED_SECRET}"}`)
  })

  it('leaves an empty secret field unmasked, so it reads as empty', () => {
    expect(settingValueText({ tls_crt: '', tls_key: '' }, { secret_fields: ['tls_key'] })).toBe(
      '{"tls_crt":"","tls_key":""}'
    )
  })
})

describe('textLines', () => {
  it('splits a text on \\n and \\r\\n', () => {
    expect(textLines('a\nb\r\nc')).toEqual(['a', 'b', 'c'])
    expect(textLines('a\n')).toEqual(['a', ''])
  })

  it('leaves a one-line text and any other value alone', () => {
    expect(textLines('one line')).toBeUndefined()
    expect(textLines('')).toBeUndefined()
    expect(textLines(['a\nb'])).toBeUndefined()
    expect(textLines(null)).toBeUndefined()
  })
})

describe('settingSummaryText', () => {
  it('says how many lines a multi-line text has, never the text itself', () => {
    expect(settingSummaryText('a\nb\nc')).toBe('3 lines')
    expect(settingSummaryText('a\r\nb')).toBe('2 lines')
  })

  it('reads anything else as settingValueText does', () => {
    expect(settingSummaryText('one line')).toBe('one line')
    expect(settingSummaryText('')).toBe('""')
    expect(settingSummaryText(null)).toBe(NOT_SET)
    expect(settingSummaryText(12, { unit: 'weeks' })).toBe('12 weeks')
  })
})

describe('maskSecretFields', () => {
  it('masks any field the definition names, in objects and lists of objects', () => {
    expect(
      maskSecretFields([{ token: 'fake-token', name: 'first' }, { nested: { token: 'fake-token-2' } }], ['token'])
    ).toEqual([{ token: MASKED_SECRET, name: 'first' }, { nested: { token: MASKED_SECRET } }])
  })

  it('leaves an empty secret field and values without secret fields as they are', () => {
    expect(maskSecretFields({ tls_key: null }, ['tls_key'])).toEqual({ tls_key: null })
    expect(maskSecretFields({ tls_key: 'fake' }, [])).toEqual({ tls_key: 'fake' })
  })
})
