import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import clsx from 'clsx'
import { subDays, subHours } from 'date-fns'
import { useCallback, useId, useMemo, useState } from 'react'
import { EnableObservabilityButton } from '@qovery/domains/observability/feature'
import { type NormalizedServiceLog } from '@qovery/domains/service-logs/data-access'
import { useService } from '@qovery/domains/services/feature'
import { type ServiceLogsParams } from '@qovery/shared/router'
import { Button, DatePicker, DropdownMenu, Icon, Popover, Tooltip } from '@qovery/shared/ui'
import { dateFullFormat, dateYearMonthDayHourMinuteSecond } from '@qovery/shared/util-dates'
import { HeaderLogs } from '../../header-logs/header-logs'
import { SearchServiceLogs } from '../../search-service-logs/search-service-logs'
import { mergeServiceLogsParams } from '../../search-service-logs/search-service-logs-utils'
import { useServiceLogsContext } from '../service-logs-context/service-logs-context'

export interface HeaderServiceLogsProps {
  logs: NormalizedServiceLog[]
  refetchHistoryLogs: () => void
  isLiveMode: boolean
  isObserveOn: boolean
  isServiceStopped?: boolean
}

function TimeframeLock({ clusterId }: { clusterId: string }) {
  const titleId = useId()

  return (
    <Popover.Root>
      <Popover.Trigger>
        <Button type="button" variant="outline" color="neutral" size="md" aria-label="Timeframe, requires Observe">
          Timeframe
          <Icon iconName="lock" iconStyle="regular" className="relative top-[1px]" />
        </Button>
      </Popover.Trigger>
      <Popover.Content className="!z-header flex w-80 flex-col gap-3" aria-labelledby={titleId}>
        <div className="flex flex-col gap-1 text-sm">
          <p id={titleId} className="font-medium text-neutral">
            Log history requires Observe
          </p>
          <p className="text-neutral-subtle">
            Without Observe, you can only see live logs. Turn it on to filter by timeframe and go back up to 12 weeks.
          </p>
        </div>
        <div>
          <EnableObservabilityButton source="logs-timeframe-lock" clusterId={clusterId} />
        </div>
      </Popover.Content>
    </Popover.Root>
  )
}

export function HeaderServiceLogs({
  logs,
  isLiveMode,
  isObserveOn,
  isServiceStopped = false,
  refetchHistoryLogs,
}: HeaderServiceLogsProps) {
  const {
    environment,
    serviceId,
    serviceStatus,
    environmentStatus,
    updateTimeContextValue,
    setUpdateTimeContext,
    downloadLogs,
  } = useServiceLogsContext()

  const [isOpenDatePicker, setIsOpenDatePicker] = useState(false)
  const { organizationId = '', projectId = '', environmentId = '' } = useParams({ strict: false })
  const navigate = useNavigate()
  const queryParams = useSearch({ strict: false })

  const { data: service } = useService({ environmentId: environment.id, serviceId, suspense: true })

  const startDate = useMemo(
    () => (queryParams.startDate ? new Date(queryParams.startDate) : undefined),
    [queryParams.startDate]
  )
  const endDate = useMemo(
    () => (queryParams.endDate ? new Date(queryParams.endDate) : undefined),
    [queryParams.endDate]
  )
  const hasDeploymentId = Boolean(queryParams.deploymentId)

  const setQueryParams = useCallback(
    (searchParams: ServiceLogsParams) => {
      navigate({
        to: '/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/service-logs',
        params: {
          organizationId,
          projectId,
          environmentId,
          serviceId,
        },
        search: mergeServiceLogsParams(queryParams, searchParams),
      })
    },
    [navigate, organizationId, projectId, environmentId, serviceId, queryParams]
  )

  const clearDate = useCallback(() => {
    setQueryParams({
      startDate: undefined,
      endDate: undefined,
      mode: 'live',
    })
  }, [setQueryParams])

  const defaultDates = useMemo(
    () => (startDate && endDate ? ([startDate, endDate] as [Date, Date]) : undefined),
    [startDate, endDate]
  )
  const maxDate = useMemo(() => new Date(), [isOpenDatePicker])
  const minDate = useMemo(() => subDays(maxDate, 84), [maxDate])

  const formatTimeframeDate = useCallback(
    (date: Date) =>
      updateTimeContextValue.utc
        ? dateFullFormat(date.getTime(), 'UTC', 'yyyy-MM-dd HH:mm')
        : dateYearMonthDayHourMinuteSecond(date, true, false),
    [updateTimeContextValue.utc]
  )

  return (
    <>
      <HeaderLogs
        type="SERVICE"
        environment={environment}
        serviceId={serviceId}
        serviceStatus={serviceStatus}
        environmentStatus={environmentStatus}
      />
      <div className="flex w-full items-center justify-between gap-2 border-b border-neutral bg-background px-4 py-2.5 max-md:flex-wrap">
        <div className="flex w-full items-center gap-2 max-md:flex-wrap">
          <Button
            variant="surface"
            color={isLiveMode ? 'brand' : 'neutral'}
            size="md"
            className={clsx('pl-2.5', {
              'bg-surface-brand-subtle hover:!bg-surface-brand-component focus:!bg-surface-brand-component': isLiveMode,
            })}
            onClick={() => {
              if (!isLiveMode) {
                setQueryParams({ startDate: undefined, endDate: undefined, mode: 'live' })
              } else if (isObserveOn) {
                const now = new Date()
                setQueryParams({
                  startDate: subHours(now, 1).toISOString(),
                  endDate: now.toISOString(),
                  mode: 'history',
                })
              }
            }}
          >
            <span className="relative block h-3.5 w-3.5">
              {isLiveMode && !isServiceStopped ? (
                <Icon iconName="loader" iconStyle="regular" className="absolute left-0 animate-spin" />
              ) : (
                <Icon iconName="circle-play" iconStyle="regular" className="absolute left-0" />
              )}
            </span>
            Live
          </Button>
          {isObserveOn ? (
            <DatePicker
              onChange={(startDate, endDate) => {
                setQueryParams({
                  startDate: startDate.toISOString(),
                  endDate: endDate.toISOString(),
                  mode: 'history',
                })
                setIsOpenDatePicker(false)
              }}
              isOpen={isOpenDatePicker}
              maxDate={maxDate}
              minDate={minDate}
              defaultDates={defaultDates}
              showDateTimeInputs
              useLocalTime={!updateTimeContextValue.utc}
              showTimezoneSelect
              onTimezoneChange={(useLocalTime) => setUpdateTimeContext({ utc: !useLocalTime })}
              onClickOutside={() => setIsOpenDatePicker(false)}
            >
              {!startDate && !endDate ? (
                <Button
                  type="button"
                  variant="outline"
                  color="neutral"
                  size="md"
                  onClick={() => setIsOpenDatePicker(!isOpenDatePicker)}
                >
                  Timeframe
                  <Icon iconName="clock" iconStyle="regular" className="relative top-[1px]" />
                </Button>
              ) : (
                <Button type="button" size="md" onClick={() => setIsOpenDatePicker(!isOpenDatePicker)}>
                  <span className="inline-flex text-nowrap">
                    {hasDeploymentId && startDate && !endDate ? (
                      <>from: {formatTimeframeDate(startDate)}</>
                    ) : (
                      <>
                        from: {formatTimeframeDate(startDate ?? new Date())} - to:{' '}
                        {formatTimeframeDate(endDate ?? new Date())}
                      </>
                    )}
                  </span>
                  <span
                    data-testid="clear-timestamp"
                    className="relative left-1 px-1 py-1"
                    role="button"
                    onClick={(event) => {
                      event.stopPropagation()
                      clearDate()
                    }}
                  >
                    <Icon iconName="xmark" />
                  </span>
                </Button>
              )}
            </DatePicker>
          ) : (
            <TimeframeLock clusterId={environment.cluster_id ?? ''} />
          )}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <Button size="md" variant="outline" color="neutral">
                {updateTimeContextValue.utc ? 'UTC' : 'Browser time'}
                <Icon iconName="chevron-down" iconStyle="regular" />
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Content className="z-header">
              <DropdownMenu.Item
                className="gap-2"
                onSelect={() =>
                  setUpdateTimeContext({
                    utc: false,
                  })
                }
              >
                <Icon
                  iconName="check"
                  iconStyle="regular"
                  className={`text-positive ${!updateTimeContextValue.utc ? 'opacity-100' : 'opacity-0'}`}
                />
                Browser time
              </DropdownMenu.Item>
              <DropdownMenu.Item
                className="gap-2"
                onSelect={() =>
                  setUpdateTimeContext({
                    utc: true,
                  })
                }
              >
                <Icon
                  iconName="check"
                  iconStyle="regular"
                  className={`text-positive ${updateTimeContextValue.utc ? 'opacity-100' : 'opacity-0'}`}
                />
                UTC
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Root>
          <SearchServiceLogs
            service={service}
            clusterId={environment.cluster_id}
            serviceId={serviceId}
            refetchHistoryLogs={refetchHistoryLogs}
          />
        </div>
        <Tooltip
          content={Object.values(queryParams).some((value) => value) ? 'Download filtered logs' : 'Download logs'}
        >
          <Button onClick={() => downloadLogs(logs)} size="md" variant="outline" iconOnly>
            <Icon iconName="file-arrow-down" iconStyle="regular" />
          </Button>
        </Tooltip>
      </div>
    </>
  )
}
