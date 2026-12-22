import { type Environment } from 'qovery-typescript-axios'
import {
  type NetworkIsolationFormValues,
  buildNetworkIsolationEditPayload,
  isDuplicateOpenPort,
  isValidPort,
  toNetworkIsolationFormValues,
} from './network-isolation-form-values'

const current = { id: 'env-1', name: 'fresh-name', mode: 'PREVIEW' } as Environment
const port = (service_id: string, value: string, protocol: 'TCP' | 'UDP' = 'TCP') => ({
  service_id,
  port: value,
  protocol,
})
const values = (isolated: boolean, openPorts = [port('service-1', '8443')]): NetworkIsolationFormValues => ({
  isolated,
  openPorts,
})

describe('buildNetworkIsolationEditPayload', () => {
  it('sends only the fresh name and mode when nothing changed', () => {
    expect(buildNetworkIsolationEditPayload({ current, loaded: values(true), draft: values(true) })).toEqual({
      name: 'fresh-name',
      mode: 'PREVIEW',
    })
  })

  it.each([true, false])('sends isolated %s when the draft changed it', (isolated) => {
    const payload = buildNetworkIsolationEditPayload({
      current,
      loaded: values(!isolated),
      draft: values(isolated),
    })

    expect(payload.isolated).toBe(isolated)
    expect(payload).not.toHaveProperty('isolation_open_ports')
  })

  it('sends no open ports while the draft is off, even when the list changed', () => {
    const payload = buildNetworkIsolationEditPayload({ current, loaded: values(true), draft: values(false, []) })

    expect(payload).not.toHaveProperty('isolation_open_ports')
  })

  it('sends the changed list as numbers', () => {
    const payload = buildNetworkIsolationEditPayload({
      current,
      loaded: values(true),
      draft: values(true, [port('service-1', '8443'), port('service-2', '53', 'UDP')]),
    })

    expect(payload.isolation_open_ports).toEqual([
      { service_id: 'service-1', port: 8443, protocol: 'TCP' },
      { service_id: 'service-2', port: 53, protocol: 'UDP' },
    ])
  })

  it('sends an empty list when every port was removed', () => {
    const payload = buildNetworkIsolationEditPayload({ current, loaded: values(true), draft: values(true, []) })

    expect(payload.isolation_open_ports).toEqual([])
  })

  it('sends no list when the same ports were written differently', () => {
    const payload = buildNetworkIsolationEditPayload({
      current,
      loaded: values(true),
      draft: values(true, [port('service-1', '08443')]),
    })

    expect(payload).not.toHaveProperty('isolation_open_ports')
  })
})

describe('toNetworkIsolationFormValues', () => {
  it('reads a missing flag and list as off and empty', () => {
    expect(toNetworkIsolationFormValues({ id: 'env-1' } as Environment)).toEqual({ isolated: false, openPorts: [] })
  })
})

describe('isValidPort', () => {
  it.each(['1', '80', '65535'])('accepts %s', (value) => expect(isValidPort(value)).toBe(true))
  it.each(['', '0', '65536', '-1', '80.5', 'http'])('refuses "%s"', (value) => expect(isValidPort(value)).toBe(false))
})

describe('isDuplicateOpenPort', () => {
  const openPorts = [port('service-1', '8443'), port('service-1', '8443'), port('service-1', '8443', 'UDP')]

  it('flags a later row with the same service, port and protocol', () => {
    expect(isDuplicateOpenPort(openPorts, 0)).toBe(false)
    expect(isDuplicateOpenPort(openPorts, 1)).toBe(true)
  })

  it('does not flag the same port with another protocol', () => {
    expect(isDuplicateOpenPort(openPorts, 2)).toBe(false)
  })
})
