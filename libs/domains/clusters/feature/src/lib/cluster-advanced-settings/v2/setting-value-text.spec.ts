import { MASKED_SECRET, NOT_SET, maskSecretFields, settingValueText } from './setting-value-text'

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

  it.each([null, undefined, '', [], {}])('reads %p as Not set', (value) => {
    expect(settingValueText(value)).toBe(NOT_SET)
  })

  it('masks every secret field before turning the value into text', () => {
    const fakeKey = 'fake-private-key-value'
    const text = settingValueText(
      { tls_crt: 'fake-certificate-value', tls_key: fakeKey },
      { secretFields: ['tls_key'] }
    )

    expect(text).not.toContain(fakeKey)
    expect(text).toBe(`{"tls_crt":"fake-certificate-value","tls_key":"${MASKED_SECRET}"}`)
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
