import { useQuery } from '@tanstack/react-query'
import { Outlet, createFileRoute, useMatches } from '@tanstack/react-router'
import { ClusterStateEnum as ClusterState, type ClusterStateEnum } from 'qovery-typescript-axios'
import { Suspense, useEffect, useMemo } from 'react'
import { memo } from 'react'
import { ClusterDeploymentProgressCard, useClusterStatuses, useClusters } from '@qovery/domains/clusters/feature'
import { useEnvironment } from '@qovery/domains/environments/feature'
import { BillingPaywallHost } from '@qovery/shared/billing/feature'
import { LoaderSpinner } from '@qovery/shared/ui'
import { useLocalStorage, useSupportChat } from '@qovery/shared/util-hooks'
import { DeploymentStatusWebSocketListener, RunningStatusWebSocketListener } from '@qovery/shared/util-web-sockets'
import { queries } from '@qovery/state/util-queries'
import { type FileRouteTypes } from '../../../../routeTree.gen'

export const Route = createFileRoute('/_authenticated/organization/$organizationId')({
  component: RouteComponent,
  loader: async ({ context, params }) => {
    const { organizationId } = params
    // Preload data (organization, clusters and projects) without waiting for the queries to complete
    context.queryClient.prefetchQuery({
      ...queries.organizations.details({ organizationId }),
    })
    context.queryClient.prefetchQuery({
      ...queries.clusters.list({ organizationId }),
    })
    context.queryClient.prefetchQuery({
      ...queries.projects.list({ organizationId }),
    })
  },
})

const Loader = () => {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <LoaderSpinner />
    </div>
  )
}

const DeploymentStatusWebSocketListenerMemo = memo(DeploymentStatusWebSocketListener)
const RunningStatusWebSocketListenerMemo = memo(RunningStatusWebSocketListener)

const isDeployingStatus = (status?: ClusterStateEnum): boolean =>
  status === ClusterState.DEPLOYMENT_QUEUED || status === ClusterState.DEPLOYING

const hiddenProgressCardRouteIds: FileRouteTypes['id'][] = [
  '/_authenticated/organization/$organizationId/cluster/$clusterId/cluster-logs',
  '/_authenticated/organization/$organizationId/cluster/$clusterId/deployments/logs/$deploymentId',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/deployment/$deploymentId/pre-check-logs',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/service-logs',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/deployments/logs/$executionId',
  '/_authenticated/organization/$organizationId/cluster/new',
  '/_authenticated/organization/$organizationId/cluster/create/$slug',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/$slug',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/blueprint/$provider/$serviceFamily',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/agentic-workflow',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/cron-job',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/job',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/database',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/frontend',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/helm',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/lifecycle-job',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/create/terraform',
  '/_authenticated/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/update/blueprint',
]

function RouteComponent() {
  const matches = useMatches()
  const mergedParams = useMemo(() => {
    return matches.reduce<Record<string, string | undefined>>((acc, match) => {
      return { ...acc, ...(match.params as Record<string, string | undefined>) }
    }, {})
  }, [matches])

  const organizationId = mergedParams.organizationId ?? ''
  const projectId = mergedParams.projectId ?? ''
  const environmentId = mergedParams.environmentId ?? ''
  const versionId = mergedParams.versionId ?? ''
  const [, setCurrentOrganizationId] = useLocalStorage<string>('currentOrganizationId', '')
  const { showChat } = useSupportChat()

  const { data: clusters } = useClusters({ organizationId })
  const { data: clusterStatuses } = useClusterStatuses({ organizationId, enabled: !!organizationId })
  const { data: environment } = useEnvironment({ environmentId })
  const { data: projectEnvironments } = useQuery({
    ...queries.environments.list({ projectId }),
    enabled: Boolean(organizationId) && Boolean(projectId) && !environmentId,
  })

  const clustersForStatusWebSockets = useMemo(() => {
    if (environmentId) {
      if (environment) {
        return [{ id: environment.cluster_id }]
      }
      return []
    }
    if (projectId) {
      if (!projectEnvironments?.length) {
        return []
      }
      const uniqueClusterIds = [
        ...new Set(projectEnvironments.map((env) => env.cluster_id).filter((clusterId) => Boolean(clusterId))),
      ]
      return uniqueClusterIds.map((id) => ({ id }))
    }
    return clusters ?? []
  }, [environmentId, environment, clusters, projectId, projectEnvironments])

  const environmentsForStatusWebSockets = useMemo(() => {
    if (environmentId || !projectId || !projectEnvironments?.length) {
      return []
    }

    return projectEnvironments.filter((environment) => Boolean(environment.cluster_id))
  }, [environmentId, projectId, projectEnvironments])

  const deployingClusters = useMemo(() => {
    if (!clusters || !clusterStatuses) return []
    return clusters.filter((cluster) => {
      const status = clusterStatuses.find(({ cluster_id }) => cluster_id === cluster.id)?.status
      return isDeployingStatus(status)
    })
  }, [clusters, clusterStatuses])

  const shouldHideProgressCard = useMemo(
    () =>
      matches.some((match) =>
        hiddenProgressCardRouteIds.some(
          (routeId) => match.routeId === routeId || match.routeId?.startsWith(routeId + '/')
        )
      ),
    [matches]
  )

  useEffect(() => {
    if (organizationId) {
      setCurrentOrganizationId(organizationId)
    }
  }, [organizationId, setCurrentOrganizationId])

  return (
    <>
      {/* A call refused by the plan (402 with pricing-api's paywall) opens the paywall, behind the billing-paywall flag. */}
      {organizationId && <BillingPaywallHost organizationId={organizationId} onContactSales={showChat} />}
      <Suspense fallback={<Loader />}>
        <Outlet />
      </Suspense>

      {
        /**
         * WebSocket API requires a clusterId. Scope listeners: single cluster on an environment page,
         * project's environment clusters on project routes, otherwise every cluster in the organization.
         */
        clustersForStatusWebSockets.map(
          ({ id }) =>
            organizationId && (
              <DeploymentStatusWebSocketListenerMemo
                key={`deployment-${id}`}
                organizationId={organizationId}
                clusterId={id}
                projectId={projectId}
                environmentId={environmentId}
                versionId={versionId}
              />
            )
        )
      }
      {environmentId && organizationId && environment && (
        <RunningStatusWebSocketListenerMemo
          key={`running-${environment.id}`}
          organizationId={organizationId}
          clusterId={environment.cluster_id}
          projectId={projectId}
          environmentId={environment.id}
        />
      )}
      {environmentsForStatusWebSockets.map(
        (environment) =>
          organizationId && (
            <RunningStatusWebSocketListenerMemo
              key={`running-${environment.id}`}
              organizationId={organizationId}
              clusterId={environment.cluster_id}
              projectId={projectId}
              environmentId={environment.id}
            />
          )
      )}
      {!shouldHideProgressCard && deployingClusters && deployingClusters.length > 0 && (
        <ClusterDeploymentProgressCard
          organizationId={organizationId}
          clusters={deployingClusters}
          clusterStatuses={clusterStatuses ?? []}
        />
      )}
    </>
  )
}
