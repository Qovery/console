import { getRouteApi, useNavigate } from '@tanstack/react-router'
import posthog from 'posthog-js'
import { type Cluster, type Environment, type EnvironmentStatus, type Status } from 'qovery-typescript-axios'
import { memo, useCallback, useEffect, useMemo, useRef } from 'react'
import { match } from 'ts-pattern'
import { EnableObservabilityButton } from '@qovery/domains/observability/feature'
import { useDeploymentStatus, useRunningStatus, useService } from '@qovery/domains/services/feature'
import { Button, TablePrimitives } from '@qovery/shared/ui'
import { useServiceHistoryLogs } from '../hooks/use-service-history-logs/use-service-history-logs'
import { useServiceLiveLogs } from '../hooks/use-service-live-logs/use-service-live-logs'
import { ProgressIndicator } from '../progress-indicator/progress-indicator'
import { mergeServiceLogsParams } from '../search-service-logs/search-service-logs-utils'
import { ServiceLogsPlaceholder } from '../service-logs-placeholder/service-logs-placeholder'
import { ShowNewLogsButton } from '../show-new-logs-button/show-new-logs-button'
import { ShowPreviousLogsButton } from '../show-previous-logs-button/show-previous-logs-button'
import { HeaderServiceLogs } from './header-service-logs/header-service-logs'
import { RowServiceLogs } from './row-service-logs/row-service-logs'
import { ServiceLogsProvider } from './service-logs-context/service-logs-context'

const { Table } = TablePrimitives

const route = getRouteApi(
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/service-logs'
)

const MemoizedRowServiceLogs = memo(RowServiceLogs)

function HistoryLockedMessage({ clusterId }: { clusterId: string }) {
  const { organizationId, projectId, environmentId, serviceId } = route.useParams()
  const queryParams = route.useSearch()
  const navigate = useNavigate()

  const backToLiveLogs = () =>
    navigate({
      to: '/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/service-logs',
      params: { organizationId, projectId, environmentId, serviceId },
      search: mergeServiceLogsParams(queryParams, { startDate: undefined, endDate: undefined, mode: 'live' }),
    })

  return (
    <div className="flex flex-col items-center justify-center gap-4 text-center">
      <div className="flex flex-col gap-1">
        <p className="text-neutral">Log history requires Observe</p>
        <p className="max-w-md text-sm text-neutral-subtle">
          Without Observe, you can only see live logs. Turn it on to filter by timeframe and go back up to 12 weeks.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" variant="outline" color="neutral" size="md" onClick={backToLiveLogs}>
          Back to live logs
        </Button>
        <EnableObservabilityButton source="logs-placeholder" clusterId={clusterId} />
      </div>
    </div>
  )
}

function Placeholder({
  environment,
  isHistoryLocked,
  type,
  isLogsFetched,
  serviceName,
  itemsLength,
  databaseMode,
  isServiceStopped,
  stoppedAt,
  isObserveOn,
}: {
  environment: Environment
  isHistoryLocked: boolean
  type: 'live' | 'history'
  isLogsFetched: boolean
  serviceName?: string
  itemsLength?: number
  databaseMode?: 'MANAGED' | 'CONTAINER'
  isServiceStopped: boolean
  stoppedAt?: string
  isObserveOn: boolean
}) {
  if (isHistoryLocked) {
    return <HistoryLockedMessage clusterId={environment.cluster_id ?? ''} />
  }

  return (
    <ServiceLogsPlaceholder
      type={type}
      isFetched={isLogsFetched}
      serviceName={serviceName}
      itemsLength={itemsLength}
      databaseMode={databaseMode}
      environment={environment}
      isServiceStopped={isServiceStopped}
      stoppedAt={stoppedAt}
      isObserveOn={isObserveOn}
    />
  )
}

const PAUSE_SCROLL_THRESHOLD = 80

function ListServiceLogsContent({ cluster, environment }: { cluster: Cluster; environment: Environment }) {
  const { serviceId } = route.useParams()
  const refScrollSection = useRef<HTMLDivElement>(null)
  const accumulatedScrollUp = useRef(0)

  const queryParams = route.useSearch()

  const isLiveMode = useMemo(() => {
    if (queryParams.mode === 'live') {
      return true
    }

    if (queryParams.mode === 'history') {
      return false
    }

    return !queryParams.startDate && !queryParams.endDate
  }, [queryParams.mode, queryParams.startDate, queryParams.endDate])

  const isObserveOn = cluster.metrics_parameters?.enabled === true
  const hasMetricsEnabled = isLiveMode || isObserveOn

  const { data: service } = useService({ environmentId: environment.id, serviceId, suspense: true })
  const { data: runningStatus } = useRunningStatus({ environmentId: environment.id, serviceId, suspense: true })

  const { data: deploymentStatus } = useDeploymentStatus({ environmentId: environment.id, serviceId })

  // The deployment status can lag behind pods that already run
  const runningStatusShowsPods = match(runningStatus?.state)
    .with('RUNNING', 'WARNING', 'ERROR', 'STARTING', 'STOPPING', () => true)
    .otherwise(() => false)
  const isServiceStopped = deploymentStatus?.state === 'STOPPED' && !runningStatusShowsPods
  const stoppedAt = isServiceStopped ? deploymentStatus?.last_deployment_date : undefined
  // Remounts the live placeholder, so its loader runs again once a deploy is queued
  const placeholderKey = isLiveMode && (isServiceStopped || deploymentStatus?.state === 'READY') ? 'inactive' : 'active'

  const serviceEnabled = service?.serviceType === 'DATABASE' ? service?.mode === 'CONTAINER' : true
  const isHistoryLocked = !isLiveMode && !isObserveOn && serviceEnabled

  // Live logs hook - only enabled when in live mode
  const {
    data: liveLogs = [],
    isScrollPaused: pauseLogs,
    setPauseLogs,
    bufferedLogsCount,
    isFetched: isLiveLogsFetched,
    isLoading: isLiveLogsLoading,
  } = useServiceLiveLogs({
    clusterId: environment.cluster_id,
    serviceId: serviceId ?? '',
    serviceType: service?.service_type,
    enabled: isLiveMode && serviceEnabled,
  })

  // Historical logs hook - only enabled when in historical mode
  const {
    data: historyLogs = [],
    refetch: refetchHistoryLogs,
    isFetched: isHistoryLogsFetched,
    loadPreviousLogs,
    hasMoreLogs,
    isLoading: isHistoryLogsLoading,
  } = useServiceHistoryLogs({
    clusterId: environment.cluster_id,
    serviceId: serviceId ?? '',
    enabled: !isLiveMode && serviceEnabled && isObserveOn,
  })

  useEffect(() => {
    if (isLiveMode && serviceEnabled) {
      setPauseLogs(false)
    }
  }, [isLiveMode, serviceEnabled, setPauseLogs])

  useEffect(() => {
    posthog.capture('service-logs', {
      is_live_mode: isLiveMode,
      metrics_enabled: hasMetricsEnabled,
      filters: {
        level: queryParams.level,
        instance: queryParams.instance,
        message: queryParams.message,
        search: queryParams.search,
        version: queryParams.version,
        nginx: queryParams.nginx,
        start_date: queryParams.startDate,
        end_date: queryParams.endDate,
        container: queryParams.container,
        deployment_id: queryParams.deploymentId,
      },
      service: {
        organization_id: environment.organization.id,
        project_id: environment.project.id,
        environment_id: environment.id,
        service_id: serviceId,
        service_name: service?.name ?? '',
      },
    })
  }, [
    environment.id,
    environment.organization.id,
    environment.project.id,
    hasMetricsEnabled,
    isLiveMode,
    queryParams.container,
    queryParams.endDate,
    queryParams.instance,
    queryParams.deploymentId,
    queryParams.level,
    queryParams.message,
    queryParams.nginx,
    queryParams.search,
    queryParams.startDate,
    queryParams.version,
    service?.name,
    serviceId,
  ])

  const logs = isLiveMode ? liveLogs : historyLogs

  const hasMultipleContainers = new Set(logs?.map((i) => i.container)).size > 1

  // `useEffect` used to scroll to the bottom of the logs when new logs are added or when the pauseLogs state changes
  useEffect(() => {
    if (!isLiveMode) return
    const section = refScrollSection.current
    if (!section) return

    !pauseLogs && section.scroll(0, section.scrollHeight)
  }, [logs, pauseLogs, isLiveMode])

  const handleScroll = useCallback(() => {
    if (!isLiveMode || !pauseLogs) return
    const section = refScrollSection.current
    if (!section) return
    const isAtBottom = section.scrollTop + section.clientHeight >= section.scrollHeight - 4
    if (isAtBottom) {
      setPauseLogs(false)
    }
  }, [isLiveMode, pauseLogs, setPauseLogs])

  const isServiceProgressing = match(runningStatus?.state)
    .with('RUNNING', 'WARNING', () => true)
    .otherwise(() => false)

  const isLogsFetched = useMemo(
    () => (isLiveMode ? isLiveLogsFetched : isHistoryLogsFetched),
    [isLiveMode, isLiveLogsFetched, isHistoryLogsFetched]
  )

  const isLogsLoading = useMemo(() => {
    return isLiveMode ? isLiveLogsLoading : isHistoryLogsLoading
  }, [isLiveMode, isLiveLogsLoading, isHistoryLogsLoading])

  // Temporary solution with `includes` to handle the case where only one log with the message 'No pods found' is received.
  if (
    (isLogsFetched && logs.length > 0 && logs[0].message.includes('No pods found')) ||
    (isLogsFetched && logs.length === 0) ||
    hasMetricsEnabled === false ||
    (!isLogsFetched && !isLogsLoading)
  ) {
    return (
      <div className="flex h-page-container w-full flex-col overflow-hidden">
        <HeaderServiceLogs
          logs={logs}
          isLiveMode={isLiveMode}
          isObserveOn={isObserveOn}
          isServiceStopped={isServiceStopped}
          refetchHistoryLogs={refetchHistoryLogs}
        />
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center">
          <Placeholder
            key={placeholderKey}
            environment={environment}
            isHistoryLocked={isHistoryLocked}
            type={isLiveMode ? 'live' : 'history'}
            isLogsFetched={isLogsFetched}
            serviceName={service?.name}
            itemsLength={logs.length}
            databaseMode={service?.serviceType === 'DATABASE' ? service.mode : undefined}
            isServiceStopped={isServiceStopped}
            stoppedAt={stoppedAt}
            isObserveOn={isObserveOn}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="relative flex h-page-container w-full flex-col overflow-hidden">
      <HeaderServiceLogs
        logs={logs}
        isLiveMode={isLiveMode}
        isObserveOn={isObserveOn}
        isServiceStopped={isServiceStopped}
        refetchHistoryLogs={refetchHistoryLogs}
      />
      {isLogsLoading && isLiveMode ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center">
          <Placeholder
            key={placeholderKey}
            environment={environment}
            isHistoryLocked={false}
            type="live"
            isLogsFetched={isLogsFetched}
            serviceName={service?.name}
            itemsLength={logs.length}
            databaseMode={service?.serviceType === 'DATABASE' ? service.mode : undefined}
            isServiceStopped={isServiceStopped}
            stoppedAt={stoppedAt}
            isObserveOn={isObserveOn}
          />
        </div>
      ) : (
        <div
          className="min-h-0 w-full flex-1 overflow-y-scroll"
          ref={refScrollSection}
          onScroll={handleScroll}
          onWheel={(event) => {
            if (!liveLogs || pauseLogs) return

            const section = refScrollSection.current
            if (!section) return

            const hasScrollableContent = section.clientHeight !== section.scrollHeight
            if (!hasScrollableContent) return

            if (event.deltaY < 0) {
              accumulatedScrollUp.current += Math.abs(event.deltaY)
              if (accumulatedScrollUp.current >= PAUSE_SCROLL_THRESHOLD) {
                accumulatedScrollUp.current = 0
                setPauseLogs(true)
              }
            } else {
              accumulatedScrollUp.current = 0
            }
          }}
        >
          {!isLiveMode && hasMoreLogs && historyLogs.length > 0 && (
            <ShowPreviousLogsButton
              showPreviousLogs={!hasMoreLogs}
              setShowPreviousLogs={loadPreviousLogs}
              setPauseLogs={setPauseLogs}
            />
          )}
          <Table.Root
            className="w-full border-separate border-spacing-y-0.5 text-xs"
            containerClassName="rounded-none border-none bg-background"
          >
            <Table.Body className="divide-y-0">
              {logs.map((log, index) => {
                const timestamp = log.timestamp
                return (
                  <MemoizedRowServiceLogs
                    key={timestamp + index}
                    service={service}
                    log={log}
                    hasMultipleContainers={hasMultipleContainers}
                    highlightedText={queryParams.message || queryParams.search}
                  />
                )
              })}
            </Table.Body>
          </Table.Root>
          {isLiveMode ? (
            isServiceProgressing &&
            isLogsFetched && <ProgressIndicator pauseLogs={pauseLogs} message="Streaming service logs" />
          ) : (
            <div className="h-8" />
          )}
        </div>
      )}
      {isLiveMode && (
        <ShowNewLogsButton pauseLogs={pauseLogs} setPauseLogs={setPauseLogs} bufferedLogsCount={bufferedLogsCount} />
      )}
    </div>
  )
}

export interface ListServiceLogsProps {
  environment: Environment
  serviceStatus: Status | null
  cluster: Cluster
  environmentStatus?: EnvironmentStatus
}

export function ListServiceLogs({ cluster, environment, serviceStatus, environmentStatus }: ListServiceLogsProps) {
  const { serviceId = '' } = route.useParams()

  return (
    <ServiceLogsProvider
      environment={environment}
      serviceId={serviceId}
      serviceStatus={serviceStatus}
      environmentStatus={environmentStatus}
    >
      <ListServiceLogsContent cluster={cluster} environment={environment} />
    </ServiceLogsProvider>
  )
}

export default ListServiceLogs
