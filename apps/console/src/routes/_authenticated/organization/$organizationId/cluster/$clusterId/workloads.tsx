import { createFileRoute, useParams } from '@tanstack/react-router'
import { useCallback } from 'react'
import { z } from 'zod'
import { ClusterWorkloads } from '@qovery/domains/cluster-metrics/feature'
import { useClusterMetricsSocket } from '@qovery/domains/clusters/feature'
import { ErrorBoundary, Section } from '@qovery/shared/ui'
import { useDocumentTitle } from '@qovery/shared/util-hooks'

export const Route = createFileRoute('/_authenticated/organization/$organizationId/cluster/$clusterId/workloads')({
  component: RouteComponent,
  validateSearch: z.object({ nodepool: z.string().optional().catch(undefined) }),
})

function RouteComponent() {
  useDocumentTitle('Cluster - Workloads')
  const { organizationId = '', clusterId = '' } = useParams({ strict: false })
  const { nodepool } = Route.useSearch()
  const navigate = Route.useNavigate()
  const setNodepool = useCallback(
    (nextNodepool?: string) => {
      navigate({ search: (previous) => ({ ...previous, nodepool: nextNodepool }), replace: true })
    },
    [navigate]
  )

  useClusterMetricsSocket({ organizationId, clusterId })

  if (!organizationId || !clusterId) {
    return null
  }

  return (
    <ErrorBoundary>
      <Section className="gap-8 pb-20 pt-6">
        <ClusterWorkloads
          organizationId={organizationId}
          clusterId={clusterId}
          nodepool={nodepool}
          onNodepoolChange={setNodepool}
        />
      </Section>
    </ErrorBoundary>
  )
}
