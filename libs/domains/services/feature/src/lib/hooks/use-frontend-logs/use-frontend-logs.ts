import { useParams } from '@tanstack/react-router'
import { type EnvironmentLogs } from 'qovery-typescript-axios'
import { useState } from 'react'
import { LogsType } from '@qovery/shared/enums'
import { QOVERY_WS } from '@qovery/shared/util-node-env'
import { useReactQueryWsSubscription } from '@qovery/state/util-queries'

interface FrontendLogsOptions {
  clusterId: string
  environmentId: string
  executionId?: string
  publisherId?: string | null
  finished: boolean
}

export interface FrontendLine {
  id: string
  timestamp: string
  text: string
  error: boolean
}

const limit = 500
function append(previous: FrontendLine[], lines: FrontendLine[]) {
  if (!lines.length) return previous
  const byId = new Map(previous.map((line) => [line.id, line]))
  for (const line of lines.slice(-limit)) byId.set(line.id, line)
  return Array.from(byId.values())
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    .slice(-limit)
}

export function useFrontendLogs({ clusterId, environmentId, executionId, publisherId, finished }: FrontendLogsOptions) {
  const { organizationId, projectId } = useParams({ strict: false })
  const [lines, setLines] = useState<{ build: FrontendLine[]; publish: FrontendLine[]; built: boolean }>({
    build: [],
    publish: [],
    built: false,
  })
  const [unavailable, setUnavailable] = useState(false)
  useReactQueryWsSubscription({
    url: QOVERY_WS + '/deployment/logs',
    urlSearchParams: {
      organization: organizationId,
      project: projectId,
      cluster: clusterId,
      environment: environmentId,
      version: finished ? executionId : undefined,
    },
    enabled: Boolean(executionId && publisherId && clusterId && organizationId && projectId),
    shouldReconnect: finished ? false : 3,
    onOpen: () => setUnavailable(false),
    onError: () => setUnavailable(true),
    onMessage: (_, batch: EnvironmentLogs[]) => {
      if (!Array.isArray(batch) || !executionId || !publisherId) return
      const build: FrontendLine[] = []
      const publish: FrontendLine[] = []
      let built = false
      for (const log of batch) {
        const { transmitter, execution_id: run, stage } = log.details
        // Engine log IDs may append a Unix timestamp to the deployment execution ID.
        if (
          transmitter?.type !== 'Publisher' ||
          transmitter.id !== publisherId ||
          !run ||
          !(run === executionId || run.startsWith(executionId + '-'))
        )
          continue
        const publishing = stage?.step?.startsWith('Deploy')
        if (publishing || stage?.step === 'Built') built = true
        const message = log.error?.user_log_message ?? log.message?.safe_message
        if (!message) continue
        // eslint-disable-next-line no-control-regex
        const text = message.replace(/\u001b\[[\d;]*m/g, '').trimEnd()
        const target = publishing ? publish : build
        const error = log.type === LogsType.ERROR || Boolean(log.error)
        // The stream replays lines on reconnect and several messages can share a timestamp.
        const id = JSON.stringify([run, log.timestamp, stage?.step, log.details.step_name, log.type, error, text])
        target.push({ id, text, timestamp: log.timestamp, error })
      }
      if (built || build.length || publish.length)
        setLines((previous) => ({
          build: append(previous.build, build),
          publish: append(previous.publish, publish),
          built: previous.built || built,
        }))
    },
  })
  return { ...lines, unavailable }
}
