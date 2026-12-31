import {
  OrganizationEventOrigin,
  type OrganizationEventResponse,
  OrganizationEventSubTargetType,
  OrganizationEventTargetType,
  OrganizationEventType,
} from 'qovery-typescript-axios'
import {
  type AuditEventRow,
  GROUP_MAX_GAP_MS,
  getAuditEventGroupKey,
  groupAuditEvents,
  toUngroupedAuditEventRows,
} from './group-audit-events'

const START = Date.parse('2026-12-28T13:54:00Z')
const SECOND = 1000

// Newest first, as the API sends them: event i is i seconds older than the first one.
const makeEvents = (count: number, overrides: (index: number) => Partial<OrganizationEventResponse> = () => ({})) =>
  Array.from(
    { length: count },
    (_, index): OrganizationEventResponse => ({
      id: `event-${index}`,
      timestamp: new Date(START - index * SECOND).toISOString(),
      event_type: OrganizationEventType.DEPLOY_QUEUED,
      target_type: OrganizationEventTargetType.APPLICATION,
      target_id: `service-${index}`,
      target_name: `service-${index}`,
      triggered_by: 'Alice',
      origin: OrganizationEventOrigin.CONSOLE,
      project_name: 'Shop',
      environment_name: 'production',
      ...overrides(index),
    })
  )

// One letter per row: E for a single event, G<size> for a group.
const shape = (rows: AuditEventRow[]) => rows.map((row) => (row.kind === 'event' ? 'E' : `G${row.events.length}`))

const memberIds = (rows: AuditEventRow[]) =>
  rows.map((row) => (row.kind === 'event' ? row.event.id : row.events.map(({ id }) => id)))

describe('groupAuditEvents', () => {
  it('should return no row for an empty page', () => {
    expect(groupAuditEvents([])).toEqual([])
  })

  it('should keep 2 similar events as single rows', () => {
    expect(shape(groupAuditEvents(makeEvents(2)))).toEqual(['E', 'E'])
  })

  it('should fold 3 similar events into one group', () => {
    const rows = groupAuditEvents(makeEvents(3))

    expect(shape(rows)).toEqual(['G3'])
    expect(rows[0]).toMatchObject({ id: 'group-event-2', memberIds: ['event-0', 'event-1', 'event-2'] })
  })

  it('should fold events exactly 10 minutes apart', () => {
    const events = makeEvents(3, (index) => ({ timestamp: new Date(START - index * GROUP_MAX_GAP_MS).toISOString() }))

    expect(shape(groupAuditEvents(events))).toEqual(['G3'])
  })

  it('should not fold events 10 minutes and 1 second apart', () => {
    const events = makeEvents(3, (index) => ({
      timestamp: new Date(START - index * (GROUP_MAX_GAP_MS + SECOND)).toISOString(),
    }))

    expect(shape(groupAuditEvents(events))).toEqual(['E', 'E', 'E'])
  })

  it.each<[string, Partial<OrganizationEventResponse>]>([
    ['event type', { event_type: OrganizationEventType.DEPLOYED }],
    ['sub-target type', { sub_target_type: OrganizationEventSubTargetType.ADVANCED_SETTINGS }],
    ['target class', { target_type: OrganizationEventTargetType.ENVIRONMENT }],
  ])('should leave an event with a different %s out of the group', (_, change) => {
    const events = makeEvents(6, (index) => (index === 3 ? change : {}))

    const rows = groupAuditEvents(events)

    expect(shape(rows)).toEqual(['G5', 'E'])
    expect(memberIds(rows)).toEqual([['event-0', 'event-1', 'event-2', 'event-4', 'event-5'], 'event-3'])
  })

  it.each<[string, Partial<OrganizationEventResponse>]>([
    ['user', { triggered_by: 'Bob' }],
    ['source', { origin: OrganizationEventOrigin.API }],
  ])('should split a run of events at an event with a different %s', (_, change) => {
    const events = makeEvents(6, (index) => (index === 3 ? change : {}))

    expect(shape(groupAuditEvents(events))).toEqual(['G3', 'E', 'E', 'E'])
  })

  it('should put every kind of service in one target class', () => {
    const serviceTypes = [
      OrganizationEventTargetType.APPLICATION,
      OrganizationEventTargetType.CONTAINER,
      OrganizationEventTargetType.JOB,
      OrganizationEventTargetType.HELM,
      OrganizationEventTargetType.TERRAFORM,
      OrganizationEventTargetType.DATABASE,
    ]
    const events = makeEvents(serviceTypes.length, (index) => ({ target_type: serviceTypes[index] }))

    const [group] = groupAuditEvents(events)

    expect(shape([group])).toEqual(['G6'])
    expect(group.kind === 'group' && group.summary.targetTypeLabels).toEqual([
      'Application',
      'Container',
      'Job',
      'Helm',
      'Terraform',
      'Database',
    ])
  })

  it('should keep an agentic workflow outside a group of services', () => {
    const events = makeEvents(4, (index) =>
      index === 2 ? { target_type: OrganizationEventTargetType.AGENTIC_WORKFLOW } : {}
    )

    const rows = groupAuditEvents(events)

    expect(shape(rows)).toEqual(['G3', 'E'])
    expect(memberIds(rows)).toEqual([['event-0', 'event-1', 'event-3'], 'event-2'])
  })

  it('should leave target, project, environment and user agent out of the key', () => {
    const [first, second] = makeEvents(2, (index) => ({
      target_id: `target-${index}`,
      target_name: `name-${index}`,
      project_id: `project-${index}`,
      environment_id: `environment-${index}`,
      user_agent: `agent-${index}`,
    }))

    expect(getAuditEventGroupKey(first)).toBe(getAuditEventGroupKey(second))
  })

  it('should fold a Terraform apply that alternates service and deployment stage updates into 2 groups, in order', () => {
    const events = makeEvents(32, (index) =>
      index % 2 === 0
        ? {
            event_type: OrganizationEventType.UPDATE,
            target_type: OrganizationEventTargetType.TERRAFORM,
            target_id: `service-${index / 2}`,
            target_name: `service-${index / 2}`,
            origin: OrganizationEventOrigin.TERRAFORM_PROVIDER,
          }
        : {
            event_type: OrganizationEventType.UPDATE,
            target_type: OrganizationEventTargetType.ENVIRONMENT,
            sub_target_type: OrganizationEventSubTargetType.DEPLOYMENT_STAGE,
            target_id: 'environment-1',
            target_name: 'production',
            origin: OrganizationEventOrigin.TERRAFORM_PROVIDER,
          }
    )

    const rows = groupAuditEvents(events)

    expect(shape(rows)).toEqual(['G16', 'G16'])
    expect(rows[0].kind === 'group' && rows[0].events.every(({ sub_target_type }) => !sub_target_type)).toBe(true)
    expect(rows[1].kind === 'group' && rows[1].summary.targets.map(({ name }) => name)).toEqual(['production'])
  })

  it("should never fold across another user's event, nor move it", () => {
    const events = makeEvents(5, (index) => (index === 2 ? { triggered_by: 'Bob' } : {}))

    const rows = groupAuditEvents(events)

    expect(shape(rows)).toEqual(['E', 'E', 'E', 'E', 'E'])
    expect(memberIds(rows)).toEqual(['event-0', 'event-1', 'event-2', 'event-3', 'event-4'])
  })

  it('should fold the events around an unrelated event of the same user, keeping that event after the group', () => {
    const events = makeEvents(4, (index) => (index === 1 ? { event_type: OrganizationEventType.DEPLOYED } : {}))

    const rows = groupAuditEvents(events)

    expect(shape(rows)).toEqual(['G3', 'E'])
    expect(memberIds(rows)).toEqual([['event-0', 'event-2', 'event-3'], 'event-1'])
  })

  it('should end a run of successful events at a failed one', () => {
    const events = makeEvents(5, (index) => (index === 2 ? { event_type: OrganizationEventType.DEPLOY_FAILED } : {}))

    expect(shape(groupAuditEvents(events))).toEqual(['E', 'E', 'E', 'E', 'E'])
  })

  it('should end a run of failed events at a successful one', () => {
    const events = makeEvents(5, (index) => (index === 2 ? {} : { event_type: OrganizationEventType.DEPLOY_FAILED }))

    expect(shape(groupAuditEvents(events))).toEqual(['E', 'E', 'E', 'E', 'E'])
  })

  it('should fold failed events with each other', () => {
    const events = makeEvents(3, () => ({ event_type: OrganizationEventType.DEPLOY_FAILED }))

    expect(shape(groupAuditEvents(events))).toEqual(['G3'])
  })

  it.each([OrganizationEventType.IP_ALLOWLIST_REFUSED, OrganizationEventType.IP_ALLOWLIST_WOULD_REFUSE])(
    'should never fold %s events',
    (eventType) => {
      const events = makeEvents(3, () => ({
        event_type: eventType,
        target_type: OrganizationEventTargetType.ORGANIZATION,
      }))

      expect(shape(groupAuditEvents(events))).toEqual(['E', 'E', 'E'])
    }
  )

  it('should end a run at an IP allowlist event', () => {
    const events = makeEvents(5, (index) =>
      index === 2 ? { event_type: OrganizationEventType.IP_ALLOWLIST_WOULD_REFUSE } : {}
    )

    expect(shape(groupAuditEvents(events))).toEqual(['E', 'E', 'E', 'E', 'E'])
  })

  it('should keep a tail of 2 at the end of the page as single rows', () => {
    const events = makeEvents(5, (index) => (index >= 3 ? { event_type: OrganizationEventType.DEPLOYED } : {}))

    expect(shape(groupAuditEvents(events))).toEqual(['G3', 'E', 'E'])
  })

  it('should give the same groups for the page in reverse order', () => {
    const events = makeEvents(9, (index) => ({
      event_type: index % 3 === 0 ? OrganizationEventType.DEPLOYED : OrganizationEventType.DEPLOY_QUEUED,
    }))
    const groupsOf = (rows: AuditEventRow[]) =>
      rows.flatMap((row) => (row.kind === 'group' ? [row.events.map(({ id }) => id).sort()] : []))

    const forward = groupsOf(groupAuditEvents(events))
    const backward = groupsOf(groupAuditEvents([...events].reverse()))

    expect(forward).toHaveLength(2)
    expect(backward).toEqual(expect.arrayContaining(forward))
    expect(backward).toHaveLength(forward.length)
  })

  it('should key events without an id on their timestamp and position', () => {
    const rows = groupAuditEvents(makeEvents(3, () => ({ id: undefined })))

    expect(rows[0].kind === 'group' && rows[0].memberIds).toEqual([
      '2026-12-28T13:54:00.000Z-0',
      '2026-12-28T13:53:59.000Z-1',
      '2026-12-28T13:53:58.000Z-2',
    ])
  })

  it('should not fold events without a timestamp', () => {
    expect(shape(groupAuditEvents(makeEvents(3, () => ({ timestamp: undefined }))))).toEqual(['E', 'E', 'E'])
  })
})

describe('groupAuditEvents summary', () => {
  const summaryOf = (events: OrganizationEventResponse[]) => {
    const [row] = groupAuditEvents(events)
    if (row?.kind !== 'group') throw new Error('expected a group')
    return row.summary
  }

  it('should give the span from the oldest to the newest event and the count', () => {
    expect(summaryOf(makeEvents(4))).toMatchObject({
      count: 4,
      oldestTimestamp: '2026-12-28T13:53:57.000Z',
      newestTimestamp: '2026-12-28T13:54:00.000Z',
    })
  })

  it('should list distinct targets in order of first appearance, by id', () => {
    const names = ['web', 'worker', 'web', 'postgres']
    const events = makeEvents(4, (index) => ({ target_id: names[index], target_name: names[index] }))

    expect(summaryOf(events).targets.map(({ label }) => label)).toEqual(['web', 'worker', 'postgres'])
  })

  it('should tell targets apart by type and name when they have no id', () => {
    const names = ['web', 'worker', 'web']
    const events = makeEvents(3, (index) => ({
      target_id: undefined,
      target_name: names[index],
      target_type: index === 2 ? OrganizationEventTargetType.CONTAINER : OrganizationEventTargetType.APPLICATION,
    }))

    expect(summaryOf(events).targets.map(({ name }) => name)).toEqual(['web', 'worker', 'web'])
  })

  it('should add the environment to a name that two targets share', () => {
    const environments = ['production', 'staging', 'production']
    const events = makeEvents(3, (index) => ({
      target_name: index === 2 ? 'worker' : 'web',
      environment_name: environments[index],
    }))

    const summary = summaryOf(events)

    expect(summary.targets.map(({ label }) => label)).toEqual(['web (production)', 'web (staging)', 'worker'])
    expect(summary.environmentName).toBeUndefined()
    expect(summary.projectName).toBe('Shop')
  })

  it('should give the user agent only when every event shares it', () => {
    expect(summaryOf(makeEvents(3, () => ({ user_agent: 'terraform/1.9' }))).userAgent).toBe('terraform/1.9')
    expect(
      summaryOf(makeEvents(3, (index) => ({ user_agent: index === 0 ? 'curl/8' : 'terraform/1.9' }))).userAgent
    ).toBeUndefined()
  })
})

describe('toUngroupedAuditEventRows', () => {
  it('should give one row per event, in the page order', () => {
    const rows = toUngroupedAuditEventRows(makeEvents(3))

    expect(rows.map(({ kind, id }) => [kind, id])).toEqual([
      ['event', 'event-0'],
      ['event', 'event-1'],
      ['event', 'event-2'],
    ])
  })
})
