import { type IconName } from '@fortawesome/fontawesome-common-types'
import { Outlet, createFileRoute, useLocation, useMatches, useParams } from '@tanstack/react-router'
import posthog from 'posthog-js'
import { useFeatureFlagEnabled } from 'posthog-js/react'
import { type BlueprintDetailsResponse, type Cluster, type ServiceLightResponse } from 'qovery-typescript-axios'
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useScopedAuditLogsEnabled } from '@qovery/domains/audit-logs/feature'
import { useClusters } from '@qovery/domains/clusters/feature'
import { useEnvironment } from '@qovery/domains/environments/feature'
import { useProject } from '@qovery/domains/projects/feature'
import {
  type AnyService,
  isAgenticWorkflow,
  isArgoCd,
  isBlueprintService,
  isManagedDatabase,
  isServiceMYSQL,
  isServicePostgreSQL,
  isTerraform,
} from '@qovery/domains/services/data-access'
import {
  getRdsBlueprintEngine,
  useBlueprint,
  useRecentServices,
  useServiceSummary,
} from '@qovery/domains/services/feature'
import { AssistantPanelOutlet, AssistantProvider } from '@qovery/shared/assistant/feature'
import { DevopsCopilotContext } from '@qovery/shared/devops-copilot/context'
import { DevopsCopilotTrigger } from '@qovery/shared/devops-copilot/feature'
import { Badge, ErrorBoundary, Icon, Link, LoaderSpinner, Navbar } from '@qovery/shared/ui'
import { queries } from '@qovery/state/util-queries'
import Header from '../../../app/components/header/header'
import { NotFoundPage } from '../../../app/components/not-found-page/not-found-page'
import { OrganizationBanners } from '../../../app/components/organization-banners/organization-banners'
import { type FileRouteTypes } from '../../../routeTree.gen'

export const Route = createFileRoute('/_authenticated/organization')({
  component: OrganizationRoute,
  loader: async ({ context }) => {
    // Preload data (organizations) without waiting for the queries to complete
    context.queryClient.prefetchQuery({
      ...queries.organizations.list,
    })
    context.queryClient.prefetchQuery({
      ...queries.user.account,
    })
  },
})

type NavigationContext = {
  type: 'organization' | 'cluster' | 'environment' | 'service' | 'project'
  params: Record<string, string>
  tabs: NavigationTab[]
}

type NavigationTab = {
  id: string
  label: string
  isNew?: boolean
  iconName: IconName
  routeId: string
}

const ORGANIZATION_TABS: NavigationTab[] = [
  {
    id: 'overview',
    label: 'Overview',
    iconName: 'table-layout',
    routeId: '/_authenticated/organization/$organizationId/overview',
  },
  {
    id: 'clusters',
    label: 'Clusters',
    iconName: 'cube',
    routeId: '/_authenticated/organization/$organizationId/clusters',
  },
  {
    id: 'domains',
    label: 'Domains',
    isNew: true,
    iconName: 'globe',
    routeId: '/_authenticated/organization/$organizationId/domains',
  },
  {
    id: 'audit-logs',
    label: 'Audit Logs',
    iconName: 'lock-keyhole',
    routeId: '/_authenticated/organization/$organizationId/audit-logs',
  },
  {
    id: 'agents',
    label: 'Agents',
    iconName: 'robot',
    routeId: '/_authenticated/organization/$organizationId/agents',
  },
  {
    id: 'alerts',
    label: 'Alerts',
    iconName: 'light-emergency',
    routeId: '/_authenticated/organization/$organizationId/alerts',
  },
  {
    id: 'settings',
    label: 'Settings',
    iconName: 'gear-complex',
    routeId: '/_authenticated/organization/$organizationId/settings',
  },
]

const CLUSTER_TABS: NavigationTab[] = [
  {
    id: 'overview',
    label: 'Overview',
    iconName: 'table-layout',
    routeId: '/_authenticated/organization/$organizationId/cluster/$clusterId/overview',
  },
  {
    id: 'workloads',
    label: 'Workloads',
    iconName: 'cubes',
    routeId: '/_authenticated/organization/$organizationId/cluster/$clusterId/workloads',
  },
  {
    id: 'deployments',
    label: 'Deployments',
    iconName: 'rocket',
    routeId: '/_authenticated/organization/$organizationId/cluster/$clusterId/deployments',
  },
  {
    id: 'cloud-shell',
    label: 'Cloud Shell',
    iconName: 'terminal',
    routeId: '/_authenticated/organization/$organizationId/cluster/$clusterId/cloud-shell',
  },
  {
    id: 'profile',
    label: 'Profile',
    iconName: 'layer-group',
    routeId: '/_authenticated/organization/$organizationId/cluster/$clusterId/profile',
  },
  {
    id: 'settings',
    label: 'Settings',
    iconName: 'gear-complex',
    routeId: '/_authenticated/organization/$organizationId/cluster/$clusterId/settings',
  },
]

const PROJECT_TABS: NavigationTab[] = [
  {
    id: 'overview',
    label: 'Overview',
    iconName: 'table-layout',
    routeId: '/_authenticated/organization/$organizationId/project/$projectId/overview',
  },
  {
    id: 'deployment-rules',
    label: 'Deployment Rules',
    iconName: 'ruler',
    routeId: '/_authenticated/organization/$organizationId/project/$projectId/deployment-rules',
  },
  {
    id: 'variables',
    label: 'Variables',
    iconName: 'key',
    routeId: '/_authenticated/organization/$organizationId/project/$projectId/variables',
  },
  {
    id: 'audit-logs',
    label: 'Audit Logs',
    iconName: 'lock-keyhole',
    routeId: '/_authenticated/organization/$organizationId/project/$projectId/audit-logs',
  },
  {
    id: 'settings',
    label: 'Settings',
    iconName: 'gear-complex',
    routeId: '/_authenticated/organization/$organizationId/project/$projectId/settings',
  },
]

const ENVIRONMENT_TABS: NavigationTab[] = [
  {
    id: 'overview',
    label: 'Overview',
    iconName: 'table-layout',
    routeId: '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/overview',
  },
  {
    id: 'automation',
    label: 'Automations',
    iconName: 'clock-nine',
    routeId: '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/automation',
  },
  {
    id: 'deployments',
    label: 'Deployments',
    iconName: 'rocket',
    routeId: '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/deployments',
  },
  {
    id: 'variables',
    label: 'Variables',
    iconName: 'key',
    routeId: '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/variables',
  },
  {
    id: 'audit-logs',
    label: 'Audit Logs',
    iconName: 'lock-keyhole',
    routeId: '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/audit-logs',
  },
  {
    id: 'settings',
    label: 'Settings',
    iconName: 'gear-complex',
    routeId: '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/settings',
  },
]

const SERVICE_TABS: NavigationTab[] = [
  {
    id: 'overview',
    label: 'Overview',
    iconName: 'table-layout',
    routeId:
      '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/overview',
  },
  {
    id: 'runs',
    label: 'Runs',
    iconName: 'list-check',
    routeId:
      '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/runs',
  },
  {
    id: 'deployments',
    label: 'Deployments',
    iconName: 'rocket',
    routeId:
      '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/deployments',
  },
  {
    id: 'service-logs',
    label: 'Service Logs',
    iconName: 'scroll',
    routeId:
      '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/service-logs',
  },
  {
    id: 'cloud-shell',
    label: 'Cloud Shell',
    iconName: 'terminal',
    routeId:
      '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/cloud-shell',
  },
  {
    id: 'manifest',
    label: 'Manifest',
    iconName: 'file-lines',
    routeId:
      '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/manifest',
  },
  {
    id: 'monitoring',
    label: 'Monitoring',
    iconName: 'chart-column',
    routeId:
      '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/monitoring',
  },
  {
    id: 'variables',
    label: 'Variables',
    iconName: 'key',
    routeId:
      '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/variables',
  },
  {
    id: 'audit-logs',
    label: 'Audit Logs',
    iconName: 'lock-keyhole',
    routeId:
      '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/audit-logs',
  },
  {
    id: 'settings',
    label: 'Settings',
    iconName: 'gear-complex',
    routeId:
      '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/settings',
  },
]

const ARGOCD_SERVICE_TAB_IDS = ['overview', 'service-logs', 'cloud-shell', 'manifest']
const AGENTIC_WORKFLOW_SERVICE_TAB_IDS = [
  'overview',
  'runs',
  'deployments',
  'service-logs',
  'variables',
  'audit-logs',
  'settings',
]

function hasServiceMonitoringTab(service?: AnyService, cluster?: Cluster, blueprint?: BlueprintDetailsResponse) {
  if (!service) return false

  // The service only carries blueprint_id; catalog metadata is needed to identify RDS blueprints.
  if (cluster?.cloud_provider === 'AWS' && getRdsBlueprintEngine(service, blueprint)) return true

  if (service.serviceType === 'APPLICATION' || service.serviceType === 'CONTAINER') {
    return (
      cluster?.cloud_provider === 'AWS' ||
      cluster?.cloud_provider === 'SCW' ||
      cluster?.cloud_provider === 'GCP' ||
      cluster?.cloud_provider === 'AZURE'
    )
  }

  if (service.serviceType !== 'DATABASE') {
    return false
  }

  if (service.mode === 'CONTAINER') {
    return true
  }

  if (service.mode === 'MANAGED') {
    return cluster?.cloud_provider === 'AWS' && (isServicePostgreSQL(service) || isServiceMYSQL(service))
  }

  return false
}

function createRoutePatternRegex(routeIdPattern: string): RegExp {
  const patternPath = routeIdPattern.replace('/_authenticated/organization', '/organization')
  return new RegExp('^' + patternPath.replace(/\$(\w+)/g, '[^/]+') + '(/.*)?$')
}

function getServiceTabs(
  service?: AnyService,
  cluster?: Cluster,
  isAgenticWorkflowEnabled = false,
  blueprint?: BlueprintDetailsResponse
) {
  if (isArgoCd(service)) {
    return SERVICE_TABS.filter((tab) => ARGOCD_SERVICE_TAB_IDS.includes(tab.id))
  }

  if (isAgenticWorkflow(service)) {
    return SERVICE_TABS.filter(
      (tab) => AGENTIC_WORKFLOW_SERVICE_TAB_IDS.includes(tab.id) && (isAgenticWorkflowEnabled || tab.id !== 'variables')
    )
  }

  const isDatabase = service?.serviceType === 'DATABASE'
  const isManagedDatabaseService = isManagedDatabase(service)
  const hasMonitoring = hasServiceMonitoringTab(service, cluster, blueprint)

  // Managed databases should not have cloud shell access.
  // Databases should not expose the variables tab.
  return SERVICE_TABS.filter(
    (tab) =>
      tab.id !== 'runs' &&
      !(isDatabase && tab.id === 'variables') &&
      !(isManagedDatabaseService && tab.id === 'cloud-shell') &&
      tab.id !== 'manifest' &&
      !(tab.id === 'monitoring' && !hasMonitoring)
  )
}

/**
 * To add a new navigation context:
 * 1. Create a new tabs array (example: ENVIRONMENT_TABS) with routeId using the full route ID pattern
 * 2. Add a new entry to NAVIGATION_CONTEXTS with:
 *    - type: the context type (must match NavigationContext['type'])
 *    - routeIdPattern: the route ID pattern to match (example: '/_authenticated/organization/$organizationId/environment/$environmentId')
 *    - tabs: the tabs array for this context
 *    - paramNames: array of parameter names used in the route
 *
 * The order matters: more specific patterns should come first (example: cluster before organization)
 */
const NAVIGATION_CONTEXTS: Array<{
  type: NavigationContext['type']
  routeIdPattern: string
  tabs: NavigationTab[]
  paramNames: string[]
}> = [
  {
    type: 'service',
    routeIdPattern:
      '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId',
    tabs: SERVICE_TABS,
    paramNames: ['organizationId', 'projectId', 'environmentId', 'serviceId'],
  },
  {
    type: 'environment',
    routeIdPattern: '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId',
    tabs: ENVIRONMENT_TABS,
    paramNames: ['organizationId', 'projectId', 'environmentId'],
  },
  {
    type: 'project',
    routeIdPattern: '/_authenticated/organization/$organizationId/project/$projectId',
    tabs: PROJECT_TABS,
    paramNames: ['organizationId', 'projectId'],
  },
  {
    type: 'cluster',
    routeIdPattern: '/_authenticated/organization/$organizationId/cluster/$clusterId',
    tabs: CLUSTER_TABS,
    paramNames: ['organizationId', 'clusterId'],
  },
  {
    type: 'organization',
    routeIdPattern: '/_authenticated/organization/$organizationId',
    tabs: ORGANIZATION_TABS,
    paramNames: ['organizationId'],
  },
]

function useNavigationContext(): NavigationContext | null {
  const location = useLocation()
  const params = useParams({ strict: false })
  const pathname = location.pathname
  const organizationId = typeof params.organizationId === 'string' ? params.organizationId : ''
  const isScopedAuditLogsEnabled = useScopedAuditLogsEnabled()
  const isAgenticWorkflowEnabled = Boolean(useFeatureFlagEnabled('argentic-workflow'))
  const { data: service } = useServiceSummary({
    environmentId: params.environmentId,
    serviceId: params.serviceId,
    enabled: Boolean(params.environmentId) && Boolean(params.serviceId),
  })
  const { data: environment } = useEnvironment({
    environmentId: params.environmentId,
  })
  const { data: clusters = [] } = useClusters({
    organizationId,
    enabled: Boolean(organizationId),
  })
  const hasAlerting = clusters.some((cluster) => cluster.metrics_parameters?.configuration?.alerting?.enabled)
  const currentCluster = clusters.find((cluster) => cluster.id === environment?.cluster_id)
  const organizationTabs = ORGANIZATION_TABS.filter((tab) => hasAlerting || tab.id !== 'alerts')
  const isProfileAvailable = Boolean(clusters.find((cluster) => cluster.id === params.clusterId)?.is_catalog_managed)
  const blueprintId = service && isBlueprintService(service) && isTerraform(service) ? service.blueprint_id : ''
  const { data: blueprint } = useBlueprint({
    blueprintId,
    enabled: Boolean(blueprintId) && currentCluster?.cloud_provider === 'AWS',
  })

  for (const context of NAVIGATION_CONTEXTS) {
    const patternRegex = createRoutePatternRegex(context.routeIdPattern)

    if (patternRegex.test(pathname)) {
      const extractedParams: Record<string, string> = {}
      let hasAllParams = true

      for (const paramName of context.paramNames) {
        // @ts-expect-error-next-line paramName should be typed to be used as a key.
        const value = params[paramName]
        if (typeof value === 'string' && value.length > 0) {
          extractedParams[paramName] = value
        } else {
          hasAllParams = false
          break
        }
      }

      if (hasAllParams) {
        const tabs =
          context.type === 'service'
            ? getServiceTabs(service, currentCluster, isAgenticWorkflowEnabled, blueprint)
            : context.type === 'organization'
              ? organizationTabs
              : context.type === 'cluster'
                ? context.tabs.filter((tab) => isProfileAvailable || tab.id !== 'profile')
                : context.type === 'environment'
                  ? context.tabs.filter((tab) => isAgenticWorkflowEnabled || tab.id !== 'automation')
                  : context.tabs

        return {
          type: context.type,
          params: extractedParams,
          tabs:
            context.type === 'organization' || isScopedAuditLogsEnabled
              ? tabs
              : tabs.filter((tab) => tab.id !== 'audit-logs'),
        }
      }
    }
  }

  if (organizationId.length > 0 && pathname.startsWith('/organization/')) {
    return {
      type: 'organization',
      params: { organizationId },
      tabs: organizationTabs,
    }
  }

  return null
}

function getBaseRouteSegment(routePath: string): string | null {
  const segments = routePath.split('/').filter(Boolean)
  const lastSegment = segments[segments.length - 1]
  if (!lastSegment) return null

  if (lastSegment.endsWith('s') && lastSegment.length > 1) {
    return lastSegment.slice(0, -1)
  }
  return null
}

function matchesTabRoute(pathname: string, tabPath: string): boolean {
  if (pathname === tabPath || pathname.startsWith(tabPath + '/')) {
    return true
  }

  const baseSegment = getBaseRouteSegment(tabPath)
  if (baseSegment) {
    const basePattern = tabPath.replace(`/${baseSegment}s`, `/${baseSegment}/`)
    if (pathname.startsWith(basePattern)) {
      return true
    }
  }

  return false
}

function useActiveTabId(context: NavigationContext | null): string {
  const location = useLocation()
  const pathname = location.pathname

  if (!context) {
    return '/'
  }

  for (const tab of context.tabs) {
    const tabPath = buildRoutePath(tab.routeId, context.params)
    // Match the tab route with the pathname, including the base route segment
    // Example: /organization/123/clusters -> /organization/123/cluster/new
    if (matchesTabRoute(pathname, tabPath)) {
      return tab.id
    }
  }

  return '/'
}

function buildRoutePath(routeId: string, params: Record<string, string>): string {
  let path = routeId.replace('/_authenticated/organization', '/organization')
  for (const [key, value] of Object.entries(params)) {
    path = path.replace(`$${key}`, value)
  }
  return path
}

function NavigationBar({ context }: { context: NavigationContext }) {
  return (
    <>
      {context.tabs.map((tab) => {
        const path = buildRoutePath(tab.routeId, context.params)
        return (
          <Navbar.Item
            key={tab.id}
            id={tab.id}
            to={path}
            onClick={() => {
              if (context.type === 'environment' && tab.id === 'automation') {
                posthog.capture('click-environment-automation', {
                  organization_id: context.params.organizationId,
                  project_id: context.params.projectId,
                  environment_id: context.params.environmentId,
                })
              }
            }}
          >
            <Icon iconName={tab.iconName} />
            {tab.label}
            {tab.isNew && (
              <Badge
                color="brand"
                variant="surface"
                size="sm"
                className="h-4 border-transparent bg-surface-brand-solid px-1 pt-[1px] text-[8px] font-semibold text-neutralInvert"
              >
                NEW
              </Badge>
            )}
          </Navbar.Item>
        )
      })}
    </>
  )
}

const fullWidthRouteIds: FileRouteTypes['id'][] = [
  '/_authenticated/organization/$organizationId/alerts',
  '/_authenticated/organization/$organizationId/agents',
  '/_authenticated/organization/$organizationId/cluster/$clusterId/cluster-logs',
  '/_authenticated/organization/$organizationId/cluster/$clusterId/deployments/logs/$deploymentId',
  '/_authenticated/organization/$organizationId/cluster/$clusterId/cloud-shell',
  '/_authenticated/organization/$organizationId/cluster/$clusterId/profile',
  '/_authenticated/organization/$organizationId/cluster/$clusterId/settings',
  '/_authenticated/organization/$organizationId/project/$projectId/settings',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/settings',
  '/_authenticated/organization/$organizationId/settings',
  '/_authenticated/organization/$organizationId/audit-logs',
  '/_authenticated/organization/$organizationId/project/$projectId/audit-logs',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/audit-logs',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/audit-logs',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/monitoring',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/settings',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/service-logs',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/deployments/logs/$executionId',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/cloud-shell',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/deployment/$deploymentId/pre-check-logs',
]

function useFullWidthLayout(): boolean {
  const matches = useMatches()
  return matches.some((match) =>
    fullWidthRouteIds.some((routeId) => match.routeId === routeId || match.routeId?.startsWith(routeId + '/'))
  )
}

const bypassLayoutRouteIds: FileRouteTypes['id'][] = [
  '/_authenticated/organization/$organizationId/cluster/create/$slug',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/monitoring/alerts/create/metric/$metric',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/monitoring/alerts/$alertId/edit',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/$slug',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/database',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/blueprint/$provider/$serviceFamily',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/agentic-workflow',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/frontend',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/helm',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/terraform',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/lifecycle-job',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/cron-job',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/job',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/update/blueprint',
]

function useBypassLayout(): boolean {
  const matches = useMatches()
  return matches.some((match) =>
    bypassLayoutRouteIds.some((routeId) => match.routeId === routeId || match.routeId?.startsWith(routeId + '/'))
  )
}

function MainLoader() {
  return (
    <div className="flex h-full items-center justify-center">
      <LoaderSpinner />
    </div>
  )
}

function OrganizationRoute() {
  const navigationContext = useNavigationContext()
  const activeTabId = useActiveTabId(navigationContext)
  const needsFullWidth = useFullWidthLayout()
  const bypassLayout = useBypassLayout()
  const location = useLocation()
  const { organizationId = '', projectId = '', environmentId = '', serviceId = '' } = useParams({ strict: false })
  const { addToRecentServices } = useRecentServices({ organizationId })
  const { data: project } = useProject({ organizationId, projectId })
  const { data: environment } = useEnvironment({ environmentId })
  const { data: service, isFetched: isServiceSummaryFetched } = useServiceSummary({
    environmentId,
    serviceId,
    enabled: Boolean(environmentId) && Boolean(serviceId),
  })
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const bannersRef = useRef<HTMLDivElement>(null)
  const assistantAnchorRef = useRef<HTMLDivElement>(null)
  const [devopsCopilotOpen, setDevopsCopilotOpen] = useState(false)
  const sendMessageRef = useRef<((message: string, createNewChat?: boolean) => void) | null>(null)

  const isServiceNotFound = Boolean(environmentId) && Boolean(serviceId) && isServiceSummaryFetched && !service
  const serviceNotFoundAction = (
    <Link
      as="button"
      to="/organization/$organizationId/project/$projectId/environment/$environmentId/overview"
      params={{ organizationId, projectId, environmentId }}
      size="md"
      className="mt-6 gap-2"
    >
      Go to environment
    </Link>
  )

  // Keep group-scoped flags aligned with the active organization
  useEffect(() => {
    if (!organizationId) {
      return
    }

    posthog.group('organization_id', organizationId)
    posthog.reloadFeatureFlags()
  }, [organizationId])

  // Add the service to the recent services list (necessary for the spotlight to work)
  useEffect(() => {
    if (service?.id && project?.id && environment?.id) {
      addToRecentServices({
        id: service.id,
        name: service.name,
        description: 'description' in service ? service.description || '' : '',
        icon_uri: service.icon_uri,
        service_type: service.service_type,
        project_id: project.id,
        project_name: project.name,
        environment_id: environment.id,
        environment_name: environment.name,
        cluster_id: environment.cluster_id,
        // The API also returns KEDA in a light service, which the spec does not list yet: the spotlight handles it
        job_type: 'job_type' in service ? (service.job_type as ServiceLightResponse['job_type']) : undefined,
      })
    }
  }, [service?.id, project?.id, environment?.id])

  useLayoutEffect(() => {
    scrollContainerRef.current?.scrollTo({ top: 0 })
  }, [location.pathname])

  useLayoutEffect(() => {
    const scrollContainer = scrollContainerRef.current
    const banners = bannersRef.current

    if (!scrollContainer || !banners) {
      return
    }

    const update = () => {
      scrollContainer.style.setProperty('--organization-banners-height', `${banners.offsetHeight}px`)
    }

    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    resizeObserver?.observe(banners)
    update()

    return () => {
      resizeObserver?.disconnect()
      scrollContainer.style.removeProperty('--organization-banners-height')
    }
  }, [])

  /**
   * Sync the assistant panel's available height with the sticky wrapper's actual top in the viewport.
   *
   * CSS sticky handles the panel's top position perfectly (no JS for that), but its height cannot
   * be expressed in pure CSS because it depends on the wrapper's current top in viewport — which
   * varies while the header is scrolling away. We only write a CSS variable on the anchor element
   * so downstream styles stay declarative and React does not re-render on every scroll frame.
   *
   * We intentionally do not throttle with rAF here: the scroll handler must run in the same frame
   * as the browser's own scroll commit, otherwise the height lags one frame behind the sticky top
   * and causes a visible judder. getBoundingClientRect + setProperty are cheap and the handler is
   * passive, so this stays well within a frame budget.
   */
  useLayoutEffect(() => {
    const scrollContainer = scrollContainerRef.current
    const anchor = assistantAnchorRef.current

    if (!scrollContainer || !anchor) {
      return
    }

    const update = () => {
      const top = Math.max(0, anchor.getBoundingClientRect().top)
      anchor.style.setProperty('--assistant-panel-top', `${top}px`)
    }

    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    resizeObserver?.observe(scrollContainer)

    scrollContainer.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    update()

    return () => {
      scrollContainer.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      resizeObserver?.disconnect()
    }
  }, [])

  if (bypassLayout) {
    return (
      <DevopsCopilotContext.Provider
        value={{
          devopsCopilotOpen,
          setDevopsCopilotOpen,
          sendMessageRef,
        }}
      >
        <AssistantProvider>
          {isServiceNotFound ? (
            <NotFoundPage
              action={serviceNotFoundAction}
              data={{
                title: 'Service not found',
                message: "This service doesn't exist anymore, or the URL is incorrect.",
              }}
            />
          ) : (
            <Outlet />
          )}
          <DevopsCopilotTrigger />
        </AssistantProvider>
      </DevopsCopilotContext.Provider>
    )
  }

  return (
    <DevopsCopilotContext.Provider
      value={{
        devopsCopilotOpen,
        setDevopsCopilotOpen,
        sendMessageRef,
      }}
    >
      <AssistantProvider>
        <div className="flex h-dvh w-full flex-col bg-background">
          {/* TODO: Conflicts with body main:not(.h-screen, .layout-onboarding) */}
          <div ref={scrollContainerRef} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
            <ErrorBoundary>
              <div ref={bannersRef}>
                <OrganizationBanners />
              </div>
              <Header />

              <Suspense fallback={<MainLoader />}>
                <>
                  <div className="sticky top-0 z-header border-b border-neutral bg-background-secondary pl-4 md:px-4">
                    <Navbar.Root activeId={activeTabId} className="container relative mx-0 -mb-px">
                      {navigationContext && <NavigationBar context={navigationContext} />}
                    </Navbar.Root>
                  </div>

                  <div
                    ref={assistantAnchorRef}
                    className="pointer-events-none sticky top-[calc(2.75rem+1px)] z-overlay h-0"
                  >
                    <div
                      className="pointer-events-auto absolute right-0 top-0 isolate"
                      style={{
                        // JS updates --assistant-panel-top to the anchor's current top in the viewport.
                        // Fallback matches the stuck state so SSR/first paint render a reasonable size.
                        height: 'calc(100dvh - var(--assistant-panel-top, calc(2.75rem + 1px)))',
                      }}
                    >
                      <AssistantPanelOutlet />
                    </div>
                  </div>

                  <div className={needsFullWidth ? 'min-h-0' : 'container mx-auto min-h-0 px-4'}>
                    {isServiceNotFound ? (
                      <NotFoundPage
                        action={serviceNotFoundAction}
                        data={{
                          title: 'Service not found',
                          message: "This service doesn't exist anymore, or the URL is incorrect.",
                        }}
                      />
                    ) : (
                      <Outlet />
                    )}
                  </div>
                </>
              </Suspense>
            </ErrorBoundary>
          </div>
        </div>
        <DevopsCopilotTrigger />
      </AssistantProvider>
    </DevopsCopilotContext.Provider>
  )
}
