import { type Environment } from 'qovery-typescript-axios'
import {
  EMPTY_SOURCES_DRAFT,
  type NetworkIsolationFormValues,
  addAllowedTrafficSource,
  buildAllowedTrafficSourcesPayload,
  buildNetworkIsolationEditPayload,
  hasNetworkIsolationEditChanges,
  isDuplicateOpenPort,
  isSourcesDraftDirty,
  isValidPort,
  removeAllowedTrafficSource,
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
  sources: EMPTY_SOURCES_DRAFT,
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
    expect(toNetworkIsolationFormValues({ id: 'env-1' } as Environment)).toEqual({
      isolated: false,
      openPorts: [],
      sources: { added: [], removed: [] },
    })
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

describe('hasNetworkIsolationEditChanges', () => {
  it('needs an environment edit only for the toggle or the open ports of an isolated draft', () => {
    expect(hasNetworkIsolationEditChanges(values(true), values(true))).toBe(false)
    expect(hasNetworkIsolationEditChanges(values(false), values(true))).toBe(true)
    expect(hasNetworkIsolationEditChanges(values(true), values(true, []))).toBe(true)
    expect(hasNetworkIsolationEditChanges(values(false), values(false, []))).toBe(false)
  })
})

describe('allowed traffic sources draft', () => {
  const kept = { kind: 'ENVIRONMENT' as const, id: 'env-2' }
  const hiddenKept = { kind: 'PROJECT' as const, id: 'proj-hidden' }
  const added = { kind: 'PROJECT' as const, id: 'proj-2' }

  it("keeps an entry the caller can't view, since only the person's removes leave the list", () => {
    const draft = removeAllowedTrafficSource(EMPTY_SOURCES_DRAFT, kept, [kept])

    expect(buildAllowedTrafficSourcesPayload({ current: [hiddenKept, kept], draft })).toEqual({
      sources: [hiddenKept],
    })
  })

  it('applies the adds and removes on the fresh list, not on the one loaded with the page', () => {
    const savedMeanwhile = { kind: 'ENVIRONMENT' as const, id: 'env-3' }
    const draft = addAllowedTrafficSource(removeAllowedTrafficSource(EMPTY_SOURCES_DRAFT, kept, [kept]), added, [kept])

    expect(buildAllowedTrafficSourcesPayload({ current: [kept, savedMeanwhile], draft })).toEqual({
      sources: [savedMeanwhile, added],
    })
  })

  it('sends each entry once, since the API counts its limit before it removes duplicates', () => {
    const draft = addAllowedTrafficSource(EMPTY_SOURCES_DRAFT, added, [kept])

    expect(buildAllowedTrafficSourcesPayload({ current: [kept, added], draft })).toEqual({ sources: [kept, added] })
  })

  it('adds again an entry picked after its removal, once a refetch dropped it from the list', () => {
    const removed = removeAllowedTrafficSource(EMPTY_SOURCES_DRAFT, kept, [kept])
    const draft = addAllowedTrafficSource(removed, kept, [])

    expect(draft).toEqual({ added: [kept], removed: [] })
    expect(buildAllowedTrafficSourcesPayload({ current: [], draft })).toEqual({ sources: [kept] })
  })

  it('sends only kind and id, whatever the fresh read holds', () => {
    const current = [{ ...kept, name: 'api', visible: true, state: 'APPLIED' }]

    expect(buildAllowedTrafficSourcesPayload({ current, draft: EMPTY_SOURCES_DRAFT })).toEqual({ sources: [kept] })
  })

  it('brings back a saved entry picked again after its removal, and drops an unsaved add on removal', () => {
    const removed = removeAllowedTrafficSource(EMPTY_SOURCES_DRAFT, kept, [kept])
    expect(addAllowedTrafficSource(removed, kept, [kept])).toEqual(EMPTY_SOURCES_DRAFT)

    const withAdd = addAllowedTrafficSource(EMPTY_SOURCES_DRAFT, added, [kept])
    expect(isSourcesDraftDirty(withAdd)).toBe(true)
    expect(removeAllowedTrafficSource(withAdd, added, [kept])).toEqual(EMPTY_SOURCES_DRAFT)
    expect(isSourcesDraftDirty(EMPTY_SOURCES_DRAFT)).toBe(false)
  })

  it('removes, in one go, an added entry that a refetch brought into the list', () => {
    const withAdd = addAllowedTrafficSource(EMPTY_SOURCES_DRAFT, added, [kept])
    const draft = removeAllowedTrafficSource(withAdd, added, [kept, added])

    expect(draft).toEqual({ added: [], removed: [added] })
    expect(buildAllowedTrafficSourcesPayload({ current: [kept, added], draft })).toEqual({ sources: [kept] })
  })
})
