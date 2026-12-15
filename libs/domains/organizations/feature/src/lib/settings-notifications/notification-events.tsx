import { Checkbox } from '@qovery/shared/ui'

export function EventRow({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex h-10 cursor-pointer items-center justify-between border-b border-neutral px-4 last:border-0">
      <span className="text-xs text-neutral">{label}</span>
      <Checkbox checked={checked} onCheckedChange={(v) => onChange(v === true)} />
    </label>
  )
}

export function EventGroupHeader({
  label,
  allChecked,
  someChecked,
  onChange,
}: {
  label: string
  allChecked: boolean
  someChecked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex h-10 cursor-pointer items-center justify-between border-b border-neutral bg-surface-neutral-component px-4">
      <span className="text-xs font-medium text-neutral">{label}</span>
      <Checkbox
        checked={allChecked ? true : someChecked ? 'indeterminate' : false}
        onCheckedChange={() => onChange(!allChecked)}
      />
    </label>
  )
}

export interface SlackEnvEvents {
  deploymentFailed: boolean
  failureLoop: boolean
  recovered: boolean
  deploymentStarted: boolean
  deploymentCancelled: boolean
  deploymentSuccessful: boolean
}

export function SlackEnvironmentEvents({
  events,
  setEvents,
}: {
  events: SlackEnvEvents
  setEvents: (patch: Partial<SlackEnvEvents>) => void
}) {
  const allChecked =
    events.deploymentFailed &&
    events.failureLoop &&
    events.recovered &&
    events.deploymentStarted &&
    events.deploymentCancelled &&
    events.deploymentSuccessful
  const someChecked =
    events.deploymentFailed ||
    events.failureLoop ||
    events.recovered ||
    events.deploymentStarted ||
    events.deploymentCancelled ||
    events.deploymentSuccessful

  return (
    <div className="flex flex-col rounded border border-neutral bg-surface-neutral text-xs text-neutral">
      <EventGroupHeader
        label="Deployment"
        allChecked={allChecked}
        someChecked={someChecked}
        onChange={(v) =>
          setEvents({
            deploymentFailed: v,
            failureLoop: v,
            recovered: v,
            deploymentStarted: v,
            deploymentCancelled: v,
            deploymentSuccessful: v,
          })
        }
      />
      <EventRow
        label="Deployment failed"
        checked={events.deploymentFailed}
        onChange={(v) => setEvents({ deploymentFailed: v })}
      />
      <EventRow
        label="Deployment started"
        checked={events.deploymentStarted}
        onChange={(v) => setEvents({ deploymentStarted: v })}
      />
      <EventRow
        label="Deployment cancelled"
        checked={events.deploymentCancelled}
        onChange={(v) => setEvents({ deploymentCancelled: v })}
      />
      <EventRow
        label="Deployment successful"
        checked={events.deploymentSuccessful}
        onChange={(v) => setEvents({ deploymentSuccessful: v })}
      />
      <EventRow label="Failure loop" checked={events.failureLoop} onChange={(v) => setEvents({ failureLoop: v })} />
      <EventRow label="Recovered" checked={events.recovered} onChange={(v) => setEvents({ recovered: v })} />
    </div>
  )
}

export interface SlackClusterEventsState {
  deployFailed: boolean
  deploySuccessful: boolean
  credentials: boolean
  maintenance: boolean
}

export function SlackClusterEvents({
  events,
  setEvents,
}: {
  events: SlackClusterEventsState
  setEvents: (patch: Partial<SlackClusterEventsState>) => void
}) {
  const allChecked = events.deployFailed && events.deploySuccessful && events.credentials && events.maintenance
  const someChecked = events.deployFailed || events.deploySuccessful || events.credentials || events.maintenance

  return (
    <div className="flex flex-col rounded border border-neutral bg-surface-neutral text-xs text-neutral">
      <EventGroupHeader
        label="Cluster"
        allChecked={allChecked}
        someChecked={someChecked}
        onChange={(v) =>
          setEvents({
            deployFailed: v,
            deploySuccessful: v,
            credentials: v,
            maintenance: v,
          })
        }
      />
      <EventRow label="Deploy failed" checked={events.deployFailed} onChange={(v) => setEvents({ deployFailed: v })} />
      <EventRow
        label="Deploy successful"
        checked={events.deploySuccessful}
        onChange={(v) => setEvents({ deploySuccessful: v })}
      />
      <EventRow
        label="Invalid credentials"
        checked={events.credentials}
        onChange={(v) => setEvents({ credentials: v })}
      />
      <EventRow label="Maintenance" checked={events.maintenance} onChange={(v) => setEvents({ maintenance: v })} />
    </div>
  )
}

export interface WebhookEventsState {
  failure: boolean
  started: boolean
  cancelled: boolean
  successful: boolean
}

export function WebhookEvents({
  events,
  setEvents,
}: {
  events: WebhookEventsState
  setEvents: (patch: Partial<WebhookEventsState>) => void
}) {
  const allChecked = events.failure && events.started && events.cancelled && events.successful
  const someChecked = events.failure || events.started || events.cancelled || events.successful

  return (
    <div className="flex flex-col rounded border border-neutral bg-surface-neutral text-xs text-neutral">
      <EventGroupHeader
        label="Deployment"
        allChecked={allChecked}
        someChecked={someChecked}
        onChange={(v) => setEvents({ failure: v, started: v, cancelled: v, successful: v })}
      />
      <EventRow label="On failure" checked={events.failure} onChange={(v) => setEvents({ failure: v })} />
      <EventRow label="On start" checked={events.started} onChange={(v) => setEvents({ started: v })} />
      <EventRow label="On cancelled" checked={events.cancelled} onChange={(v) => setEvents({ cancelled: v })} />
      <EventRow label="On success" checked={events.successful} onChange={(v) => setEvents({ successful: v })} />
    </div>
  )
}
