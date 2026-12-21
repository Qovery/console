import { type IconName } from '@fortawesome/fontawesome-common-types'
import { createFileRoute, useParams } from '@tanstack/react-router'
import posthog from 'posthog-js'
import { useCallback, useEffect, useMemo } from 'react'
import { match } from 'ts-pattern'
import { useCluster, useClusterStatus } from '@qovery/domains/clusters/feature'
import { useEnvironment } from '@qovery/domains/environments/feature'
import {
  DatabaseRdsDashboard,
  EnableObservabilityButton,
  EnableObservabilityContent,
  EnableObservabilityVideo,
  ServiceDashboard,
  generateDbInstance,
  useBlueprintDbInstance,
} from '@qovery/domains/observability/feature'
import {
  isBlueprintService,
  isManagedDatabase,
  isServiceMYSQL,
  isServicePostgreSQL,
  isTerraform,
} from '@qovery/domains/services/data-access'
import {
  type RdsBlueprintEngine,
  getRdsBlueprintEngine,
  useBlueprint,
  useDeploymentStatus,
  useService,
} from '@qovery/domains/services/feature'
import { GatedPage, useBillingPaywall, usePricingClient } from '@qovery/shared/billing/feature'
import { monitoringDashboardSearchParamsSchema } from '@qovery/shared/router'
import { Badge, Button, EmptyState, Heading, Icon, LoaderSpinner, Section, Tooltip } from '@qovery/shared/ui'
import { useDocumentTitle, useSupportChat } from '@qovery/shared/util-hooks'

export const Route = createFileRoute(
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/monitoring/dashboard'
)({
  component: RouteComponent,
  validateSearch: monitoringDashboardSearchParamsSchema,
})

function RouteComponent() {
  useDocumentTitle('Monitoring - Qovery')
  const { environmentId = '', serviceId = '' } = useParams({ strict: false })
  const search = Route.useSearch()
  const navigate = Route.useNavigate()

  const { data: environment } = useEnvironment({ environmentId, suspense: true })
  const { data: serviceStatus } = useDeploymentStatus({ environmentId, serviceId })
  const { data: service } = useService({ environmentId, serviceId, suspense: true })

  const { data: clusterStatus } = useClusterStatus({
    organizationId: environment?.organization.id ?? '',
    clusterId: environment?.cluster_id ?? '',
    enabled: Boolean(environment?.cluster_id),
  })
  const { data: cluster } = useCluster({
    organizationId: environment?.organization.id ?? '',
    clusterId: environment?.cluster_id ?? '',
    suspense: true,
  })
  const blueprintId = service && isBlueprintService(service) && isTerraform(service) ? service.blueprint_id : ''
  const { data: blueprint } = useBlueprint({
    blueprintId,
    enabled: Boolean(blueprintId) && cluster?.cloud_provider === 'AWS',
  })
  const managedDatabaseEngine =
    isManagedDatabase(service) &&
    cluster?.cloud_provider === 'AWS' &&
    (isServicePostgreSQL(service) || isServiceMYSQL(service))
      ? service.type
      : undefined
  const rdsBlueprintEngine = cluster?.cloud_provider === 'AWS' ? getRdsBlueprintEngine(service, blueprint) : undefined

  const hasMetrics = useMemo(
    () =>
      ((managedDatabaseEngine !== undefined || rdsBlueprintEngine !== undefined) &&
        cluster?.metrics_parameters?.enabled === true &&
        cluster?.metrics_parameters?.configuration?.cloud_watch_export_config?.enabled === true) ||
      ((cluster?.cloud_provider === 'AWS' ||
        cluster?.cloud_provider === 'SCW' ||
        cluster?.cloud_provider === 'GCP' ||
        cluster?.cloud_provider === 'AZURE') &&
        cluster?.metrics_parameters?.enabled &&
        match(service?.serviceType)
          .with('APPLICATION', 'CONTAINER', 'DATABASE', () => true)
          .otherwise(() => false)) ||
      false,
    [
      cluster?.metrics_parameters?.enabled,
      cluster?.metrics_parameters?.configuration?.cloud_watch_export_config?.enabled,
      managedDatabaseEngine,
      rdsBlueprintEngine,
      service?.serviceType,
      cluster?.cloud_provider,
    ]
  )

  const isClusterRunning = useMemo(() => clusterStatus?.is_deployed === true, [clusterStatus?.is_deployed])

  // If the cluster is running and the service stopped we can display the charts
  const noMetricsAvailable = useMemo(
    () => serviceStatus?.state === 'READY' || (serviceStatus?.state === 'STOPPED' && !isClusterRunning),
    [isClusterRunning, serviceStatus?.state]
  )

  const setDashboardQueryParams = useCallback(
    (updates: Partial<typeof search>) => {
      navigate({
        replace: true,
        search: (previousSearch) => ({
          ...previousSearch,
          ...updates,
        }),
      })
    },
    [navigate]
  )

  // Keep analytics in an effect to avoid firing on every render
  useEffect(() => {
    posthog.capture('service-monitoring', {
      metrics_enabled: hasMetrics,
      service: {
        organization_id: environment?.organization.id ?? '',
        project_id: environment?.project.id ?? '',
        environment_id: environmentId,
        service_id: serviceId,
        service_name: service?.name ?? '',
      },
    })
  }, [environment?.organization.id, environment?.project.id, environmentId, hasMetrics, service?.name, serviceId])

  if (!hasMetrics)
    return (
      <MonitoringTeaser
        key={environment?.organization.id}
        organizationId={environment?.organization.id ?? ''}
        clusterId={environment?.cluster_id ?? ''}
        observeOn={cluster?.metrics_parameters?.enabled === true}
      />
    )

  if (managedDatabaseEngine && hasMetrics && isManagedDatabase(service)) {
    return (
      <DatabaseRdsDashboard
        dbInstance={generateDbInstance(service)}
        databaseEngine={managedDatabaseEngine}
        storageResourceInGiB={service.storage}
      />
    )
  }

  if (rdsBlueprintEngine && hasMetrics) {
    return (
      <RdsBlueprintDashboard
        databaseEngine={rdsBlueprintEngine}
        deploymentFinished={serviceStatus?.state === 'DEPLOYED'}
        deploymentExecutionId={serviceStatus?.execution_id}
      />
    )
  }

  return noMetricsAvailable ? (
    <div className="px-10 py-7">
      <EmptyState
        title="Monitoring is not available"
        description="Deploy this service to view monitoring data"
        icon="circle-question"
      />
    </div>
  ) : (
    <ServiceDashboard queryParams={search} setQueryParams={setDashboardQueryParams} />
  )
}

function MonitoringTeaser({
  organizationId,
  clusterId,
  observeOn,
}: {
  organizationId: string
  clusterId: string
  observeOn: boolean
}) {
  const { showChat } = useSupportChat()
  const client = usePricingClient()
  const paywall = useBillingPaywall(organizationId, { actions: ['observe.enable'] })

  if (observeOn) {
    return (
      <div className="px-10 py-7">
        <EmptyState
          title="Observe is on for this cluster"
          description="This service doesn't report Observe metrics yet."
          icon="circle-question"
        />
      </div>
    )
  }

  if (paywall.pending) {
    return (
      <div className="flex min-h-page-container items-center justify-center">
        <LoaderSpinner />
      </div>
    )
  }

  if (paywall.locked('observe.enable')) {
    return (
      <GatedPage
        organizationId={organizationId}
        client={client}
        gate={paywall.gate('observe.enable')}
        onContactSales={showChat}
        keepOpenAfterDone
        onDone={paywall.reload}
      />
    )
  }

  return (
    <div className="relative">
      <Section className="relative h-full w-full gap-4 border-t border-neutral p-8 pt-10">
        <Heading weight="medium" level={2}>
          Service health check
        </Heading>
        <PlaceholderMonitoring />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent to-background"></div>
      </Section>
      <div className="absolute left-1/2 top-1/2 mt-9 flex h-max min-w-[860px] -translate-x-1/2 -translate-y-1/2 items-center gap-10 rounded border border-neutral bg-surface-neutral p-6 shadow-lg xl:top-[74%] xl:min-w-[1200px]">
        <div className="flex w-1/2 flex-col gap-8">
          <EnableObservabilityContent className="text-sm leading-normal" />
          <div className="flex items-center gap-4">
            <EnableObservabilityButton source="monitoring-teaser" clusterId={clusterId} />
          </div>
        </div>
        <div className="relative left-4 flex h-full w-1/2 items-center 2xl:left-0">
          <EnableObservabilityVideo />
        </div>
      </div>
    </div>
  )
}

function RdsBlueprintDashboard({
  databaseEngine,
  deploymentFinished,
  deploymentExecutionId,
}: {
  databaseEngine: RdsBlueprintEngine
  deploymentFinished: boolean
  deploymentExecutionId?: string
}) {
  const { serviceId = '' } = useParams({ strict: false })
  const { dbInstance, isLoading, isError } = useBlueprintDbInstance({
    serviceId,
    enabled: true,
    deploymentFinished,
    deploymentExecutionId,
  })

  if (isLoading) {
    return (
      <div className="flex min-h-page-container items-center justify-center">
        <LoaderSpinner />
      </div>
    )
  }

  if (!dbInstance) {
    return (
      <div className="px-10 py-7">
        <EmptyState
          title="RDS instance identifier unavailable"
          description={
            isError
              ? 'Unable to load Terraform output variables. Try again later.'
              : 'Deploy this database to expose the db_identifier Terraform output for monitoring.'
          }
          icon="circle-question"
        />
      </div>
    )
  }

  return <DatabaseRdsDashboard dbInstance={dbInstance} databaseEngine={databaseEngine} />
}

function PlaceholderCard({
  title,
  description,
  status,
  icon,
}: {
  title: string
  description: string
  status?: 'GREEN' | 'RED'
  icon?: IconName
}) {
  return (
    <Section className="h-full w-full justify-center rounded border border-neutral p-4">
      <div className="flex flex-col justify-between gap-0.5">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <Heading weight="medium" level={2}>
              {title}
            </Heading>
            {status && (
              <Tooltip content="Default threshold is 250ms for percentiles">
                <Badge color={status === 'RED' ? 'red' : 'green'} size="base">
                  <Icon iconName={status === 'GREEN' ? 'circle-check' : 'circle-exclamation'} iconStyle="regular" />
                  {status === 'GREEN' ? 'Healthy' : 'Unhealthy'}
                </Badge>
              </Tooltip>
            )}
          </div>
          <Tooltip content="Show chart">
            <Button variant="outline" color="neutral" size="xs" iconOnly>
              <Icon iconName={icon ?? 'expand'} iconStyle="regular" />
            </Button>
          </Tooltip>
        </div>
        <p className="text-ssm text-neutral-subtle">{description}</p>
      </div>
    </Section>
  )
}

function PlaceholderInstanceChart() {
  return (
    <Section className="h-full w-full rounded border border-neutral p-4">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Heading weight="medium">Instances status</Heading>
            <Icon iconName="circle-info" iconStyle="regular" className="text-neutral-subtle" />
          </div>
          <div className="flex items-center gap-4">
            <span className="text-xs text-neutral-subtle">Auto-scaling limit reached</span>
            <span className="text-xs text-neutral-subtle">Instance errors</span>
            <Tooltip content="Show chart">
              <Button variant="outline" color="neutral" size="xs" iconOnly>
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="none" viewBox="0 0 16 16">
                  <g fill="currentColor" fillRule="evenodd" clipPath="url(#clip0_25356_47547)" clipRule="evenodd">
                    <path d="M4.15 3.6a.55.55 0 0 0-.55.55v1.1a.55.55 0 1 1-1.1 0v-1.1A1.65 1.65 0 0 1 4.15 2.5h1.1a.55.55 0 1 1 0 1.1zM10.2 3.05a.55.55 0 0 1 .55-.55h1.1a1.65 1.65 0 0 1 1.65 1.65v1.1a.55.55 0 1 1-1.1 0v-1.1a.55.55 0 0 0-.55-.55h-1.1a.55.55 0 0 1-.55-.55M12.95 10.2a.55.55 0 0 1 .55.55v1.1a1.65 1.65 0 0 1-1.65 1.65h-1.1a.55.55 0 1 1 0-1.1h1.1a.55.55 0 0 0 .55-.55v-1.1a.55.55 0 0 1 .55-.55M3.05 10.2a.55.55 0 0 1 .55.55v1.1a.55.55 0 0 0 .55.55h1.1a.55.55 0 1 1 0 1.1h-1.1a1.65 1.65 0 0 1-1.65-1.65v-1.1a.55.55 0 0 1 .55-.55M4.7 6.35a1.1 1.1 0 0 1 1.1-1.1h4.4a1.1 1.1 0 0 1 1.1 1.1v3.3a1.1 1.1 0 0 1-1.1 1.1H5.8a1.1 1.1 0 0 1-1.1-1.1zm5.5 0H5.8v3.3h4.4z"></path>
                  </g>
                  <defs>
                    <clipPath id="clip0_25356_47547">
                      <path fill="#fff" d="M2 2h12v12H2z"></path>
                    </clipPath>
                  </defs>
                </svg>
              </Button>
            </Tooltip>
          </div>
        </div>
      </div>

      <div className="mt-6 flex h-[256px] flex-col items-center justify-between gap-2">
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="flex w-full items-center text-xs text-neutral-subtle">
            <div className="h-[1px] w-full bg-surface-neutral-subtle" />
            <span className="w-5 text-right">{100 - index * 25}</span>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between text-xs text-neutral-subtle">
        <span>03:00</span>
        <span>05:00</span>
        <span>07:00</span>
        <span>09:00</span>
        <span>11:00</span>
        <span>13:00</span>
        <span className="relative -left-4">15:00</span>
      </div>
    </Section>
  )
}

function PlaceholderMonitoring() {
  return (
    <div className="pointer-events-none grid h-full gap-3 md:grid-cols-1 xl:grid-cols-2">
      <PlaceholderInstanceChart />
      <div className="flex h-full flex-col gap-3">
        <PlaceholderCard title="Log errors" description="on generated logs" icon="scroll" />
        <PlaceholderCard title="HTTP error rate" description="on requests" />
        <PlaceholderCard title="Max storage usage reached" description="% of your storage allowance" />
        <PlaceholderCard title="150ms network request duration" description="for p99" status="GREEN" />
      </div>
    </div>
  )
}
