import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { addMinutes, subDays, subHours } from 'date-fns'
import { DatabaseModeEnum, type Environment } from 'qovery-typescript-axios'
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import { P, match } from 'ts-pattern'
import { isEditableService } from '@qovery/domains/services/data-access'
import { useDeployService, useDeploymentStatus, useService } from '@qovery/domains/services/feature'
import { type ServiceLogsParams } from '@qovery/shared/router'
import { Button, EmptyState, Icon, Link, LoaderDots, StatusChip, Tooltip } from '@qovery/shared/ui'
import { timeAgo } from '@qovery/shared/util-dates'
import { isDeployAvailable } from '@qovery/shared/util-js'
import { useServiceDeploymentId } from '../hooks/use-service-deployment-id/use-service-deployment-id'
import { mergeServiceLogsParams } from '../search-service-logs/search-service-logs-utils'

export function LoaderPlaceholder({
  title = 'Service logs are loading…',
  description,
}: {
  title?: ReactNode
  description?: ReactNode
}) {
  return (
    <div className="flex w-full flex-col items-center justify-center gap-3 text-center">
      <LoaderDots />
      <div className="flex flex-col gap-3">
        <p className="text-neutral">{title}</p>
        {description && <span className="text-sm text-neutral-subtle">{description}</span>}
      </div>
    </div>
  )
}

function InactiveServicePlaceholder({
  environment,
  serviceId,
  status,
  title,
  description,
  pastLogsLink,
}: {
  environment: Environment
  serviceId: string
  status: 'STOPPED' | 'READY'
  title: string
  description: string
  pastLogsLink?: ReactNode
}) {
  const { data: service } = useService({ environmentId: environment.id, serviceId })
  const { data: deploymentStatus } = useDeploymentStatus({ environmentId: environment.id, serviceId })
  const { mutate: deployService, isLoading } = useDeployService({
    organizationId: environment.organization.id,
    projectId: environment.project.id,
    environmentId: environment.id,
  })

  // Terraform deploys through "Plan and apply", which stays in the header menu
  const deployableService =
    service &&
    isEditableService(service) &&
    service.serviceType !== 'TERRAFORM' &&
    deploymentStatus &&
    isDeployAvailable(deploymentStatus.state)
      ? service
      : undefined

  return (
    <div className="w-full max-w-lg px-4">
      <EmptyState
        className="h-auto"
        icon={<StatusChip status={status} className="h-8 w-8" disabledTooltip />}
        title={title}
        description={description}
      >
        {(pastLogsLink || deployableService) && (
          <div className="flex flex-wrap justify-center gap-2">
            {pastLogsLink}
            {deployableService && (
              <Button
                type="button"
                variant="solid"
                color="neutral"
                size="md"
                loading={isLoading}
                disabled={isLoading}
                onClick={() =>
                  deployService({ serviceId: deployableService.id, serviceType: deployableService.serviceType })
                }
              >
                Deploy
              </Button>
            )}
          </div>
        )}
      </EmptyState>
    </div>
  )
}

export interface ServiceLogsPlaceholderProps {
  environment: Environment
  type: 'live' | 'history'
  isFetched?: boolean
  serviceName?: string
  databaseMode?: DatabaseModeEnum
  itemsLength?: number
  isServiceStopped?: boolean
  stoppedAt?: string
  isObserveOn?: boolean
}

export function ServiceLogsPlaceholder({
  environment,
  type = 'live',
  isFetched = false,
  serviceName,
  databaseMode,
  itemsLength,
  isServiceStopped = false,
  stoppedAt,
  isObserveOn = false,
}: ServiceLogsPlaceholderProps) {
  const { organizationId = '', projectId = '', environmentId = '', serviceId = '' } = useParams({ strict: false })
  const navigate = useNavigate()
  const { data: deploymentStatus } = useDeploymentStatus({ environmentId, serviceId })
  const { state: deploymentState } = deploymentStatus ?? {}
  const [showPlaceholder, setShowPlaceholder] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const queryParams = useSearch({ strict: false })

  const { data: deploymentIds = [] } = useServiceDeploymentId({
    clusterId: environment.cluster_id ?? '',
    serviceId: serviceId ?? '',
    enabled: Boolean(environment.cluster_id) && Boolean(serviceId),
  })

  const hasFilters = useMemo(() => {
    return Object.values(queryParams).some((value) => value !== undefined && value !== '')
  }, [queryParams])

  const hasFilterHistory = useMemo(() => {
    const filteredValues = Object.values(
      Object.fromEntries(
        Object.entries(queryParams).filter(([key]) => key !== 'startDate' && key !== 'endDate')
      ) as Record<string, string | boolean | undefined>
    ).some((value) => value !== undefined && value !== '')
    return filteredValues
  }, [queryParams])

  const deploymentId = useMemo(() => {
    const currentDeploymentId = queryParams.deploymentId
    if (!currentDeploymentId) {
      return undefined
    }
    const currentNumber = parseInt(currentDeploymentId.split('-').pop() || '0', 10)
    const lowerDeployments = deploymentIds
      .filter((id) => {
        const number = parseInt(id.split('-').pop() || '0', 10)
        return number < currentNumber
      })
      .sort((a, b) => {
        const numA = parseInt(a.split('-').pop() || '0', 10)
        const numB = parseInt(b.split('-').pop() || '0', 10)
        return numB - numA
      })

    // Return the first one (highest of the lower ones) or undefined
    return lowerDeployments[0]
  }, [deploymentIds, queryParams.deploymentId])

  const hasDeploymentIdFilter = useMemo(() => {
    return Boolean(queryParams.deploymentId)
  }, [queryParams.deploymentId])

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

  useEffect(() => {
    // Hide the placeholder after x seconds if no logs are found
    const timer = setTimeout(() => {
      setShowPlaceholder(true)
    }, 4000)
    // Hack to avoid the placeholder from being shown for too long
    const loadingTimer = setTimeout(() => {
      setIsLoading(false)
    }, 4000)

    return () => {
      clearTimeout(timer)
      clearTimeout(loadingTimer)
      setIsLoading(true)
    }
  }, [])

  function NoLogsPlaceholder({
    serviceName,
    databaseMode,
    hasFilters,
    hasDeploymentIdFilter,
  }: {
    serviceName?: string
    databaseMode?: DatabaseModeEnum
    hasFilters?: boolean
    hasDeploymentIdFilter?: boolean
  }) {
    return (
      <div className="flex flex-col items-center justify-center gap-4">
        <div className="flex flex-col gap-1">
          {hasDeploymentIdFilter ? (
            <p className="text-neutral">No logs found for the selected deployment id</p>
          ) : (
            <p className="text-neutral">
              {hasFilters
                ? 'No logs found for the selected filters'
                : `No logs are available for your service ${serviceName}`}
            </p>
          )}
          {databaseMode === DatabaseModeEnum.MANAGED && (
            <p className="text-sm text-neutral-subtle">
              Managed databases are handled by your cloud provider. Logs are accessible in your cloud provider console
            </p>
          )}
        </div>
        <div className="flex gap-2">
          {hasFilters && type === 'history' && (
            <Button
              size="sm"
              variant="surface"
              color="neutral"
              className="max-w-max"
              onClick={() => {
                setQueryParams({
                  level: undefined,
                  instance: undefined,
                  message: undefined,
                  search: undefined,
                  version: undefined,
                  container: undefined,
                  nginx: undefined,
                  deploymentId: undefined,
                })

                setShowPlaceholder(false)
              }}
            >
              Reset filters
            </Button>
          )}
          {deploymentId && (
            <Tooltip content={deploymentId} side="bottom">
              <Link
                as="button"
                size="sm"
                color="brand"
                className="max-w-max"
                to="/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/service-logs"
                params={{
                  organizationId: environment.organization.id,
                  projectId: environment.project.id,
                  environmentId: environment.id,
                  serviceId,
                }}
                search={{
                  mode: 'history',
                  startDate: subDays(new Date(), 28).toISOString(),
                  deploymentId,
                }}
              >
                Previous deployment with service logs associated
              </Link>
            </Tooltip>
          )}
        </div>
      </div>
    )
  }

  if (databaseMode === DatabaseModeEnum.MANAGED) {
    return <NoLogsPlaceholder serviceName={serviceName} databaseMode={databaseMode} />
  }

  return match({ itemsLength, deploymentState, type, isServiceStopped })
    .with({ type: 'live', isServiceStopped: true }, () => {
      const stopDate = stoppedAt ? new Date(stoppedAt) : undefined
      // History goes back 84 days, as in the header's date picker
      const pastLogsStopDate = isObserveOn && stopDate && stopDate >= subDays(new Date(), 84) ? stopDate : undefined

      return (
        <InactiveServicePlaceholder
          environment={environment}
          serviceId={serviceId}
          status="STOPPED"
          title="This service is stopped"
          description={`${
            stopDate ? `It was stopped ${timeAgo(stopDate)} ago` : "It's stopped"
          }, so there are no live logs. New logs will show here once it's running again.`}
          pastLogsLink={
            pastLogsStopDate && (
              <Link
                as="button"
                size="md"
                variant="solid"
                color="brand"
                to="/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/service-logs"
                params={{
                  organizationId: environment.organization.id,
                  projectId: environment.project.id,
                  environmentId: environment.id,
                  serviceId,
                }}
                search={mergeServiceLogsParams(queryParams, {
                  mode: 'history',
                  startDate: subHours(pastLogsStopDate, 1).toISOString(),
                  // The last log lines can be stamped just after the stop date
                  endDate: addMinutes(pastLogsStopDate, 1).toISOString(),
                })}
              >
                View past logs
              </Link>
            )
          }
        />
      )
    })
    .with({ type: 'live', deploymentState: 'READY' }, () => (
      <InactiveServicePlaceholder
        environment={environment}
        serviceId={serviceId}
        status="READY"
        title="This service hasn't been deployed yet"
        description="Deploy it to see its live logs here."
      />
    ))
    .with(
      {
        itemsLength: 0,
        deploymentState: P.when((state) => state !== 'READY' && state !== 'STOPPED'),
        type: 'live',
      },
      () => {
        if (!showPlaceholder) {
          return <LoaderPlaceholder />
        }

        return (
          <div className="flex flex-col items-center justify-center gap-4 text-center">
            <div className="flex flex-col items-center justify-center gap-0.5">
              {hasFilters ? (
                <div className="flex flex-col gap-0.5">
                  <p className="text-neutral">No logs found for the selected filters for now</p>
                  <p className="text-sm text-neutral-subtle">Live logs will show up here once they're available</p>
                </div>
              ) : (
                <div className="flex flex-col gap-0.5">
                  <p className="text-neutral">No logs are available for your service {serviceName}</p>
                  <p className="text-sm text-neutral-subtle">Please check the service configuration</p>
                </div>
              )}
            </div>
            {hasFilters && (
              <Button
                size="sm"
                variant="surface"
                color="neutral"
                onClick={() => {
                  setQueryParams({
                    startDate: undefined,
                    endDate: undefined,
                    level: undefined,
                    instance: undefined,
                    message: undefined,
                    search: undefined,
                    version: undefined,
                    container: undefined,
                    nginx: undefined,
                    deploymentId: undefined,
                  })

                  setShowPlaceholder(false)
                }}
              >
                Reset filters
              </Button>
            )}
          </div>
        )
      }
    )
    .with(
      {
        itemsLength: 0,
        deploymentState: P.when((state) => state === 'READY' || state === 'STOPPED'),
      },
      () =>
        showPlaceholder ? (
          <>
            <p className="mb-1 text-neutral">No service logs available for {serviceName}</p>
            <p className="mb-4 text-sm text-neutral-subtle">Please check if the service is up and running</p>
            <Link
              as="button"
              size="sm"
              variant="surface"
              color="neutral"
              to="/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/deployments/logs/$executionId"
              params={{
                organizationId,
                projectId,
                environmentId,
                serviceId,
                executionId: deploymentStatus?.execution_id,
              }}
            >
              Go to latest deployment
              <Icon iconName="arrow-right" />
            </Link>
          </>
        ) : (
          <LoaderPlaceholder />
        )
    )
    .otherwise(() => {
      if (!isLoading && isFetched) {
        if (type === 'history') {
          return (
            <NoLogsPlaceholder
              serviceName={serviceName}
              databaseMode={databaseMode}
              hasFilters={hasFilterHistory}
              hasDeploymentIdFilter={hasDeploymentIdFilter}
            />
          )
        } else {
          return (
            <NoLogsPlaceholder
              serviceName={serviceName}
              databaseMode={databaseMode}
              hasDeploymentIdFilter={hasDeploymentIdFilter}
            />
          )
        }
      }

      return <LoaderPlaceholder />
    })
}

export default ServiceLogsPlaceholder
