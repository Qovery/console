import { createFileRoute, useParams } from '@tanstack/react-router'
import { ClusterCard, ClusterCardSample, useClusterStatuses, useClusters } from '@qovery/domains/clusters/feature'
import { EmptyState, Heading, Icon, Link, Section, SkeletonSuspense } from '@qovery/shared/ui'
import { useDocumentTitle } from '@qovery/shared/util-hooks'

export const Route = createFileRoute('/_authenticated/organization/$organizationId/clusters')({
  component: RouteComponent,
})

const clusterGridClassName = 'grid grid-cols-1 gap-5 lg:grid-cols-2 2xl:grid-cols-3'

const Clusters = () => {
  const { organizationId = '' } = useParams({ strict: false })
  const { data: clusters = [] } = useClusters({ organizationId, suspense: true })
  const { data: clusterStatuses = [], isSuccess: isDeploymentStatusSuccess } = useClusterStatuses({
    organizationId,
    suspense: true,
  })

  if (clusters.length === 0) {
    return (
      <EmptyState
        icon="cube"
        title="Create your first cluster"
        description="Create a cluster on your cloud provider to be able to deploy apps later"
      >
        <Link
          to="/organization/$organizationId/cluster/new"
          params={{ organizationId }}
          as="button"
          className="items-center"
          color="neutral"
          variant="outline"
          size="md"
        >
          <Icon iconName="circle-plus" iconStyle="regular" />
          Add Cluster
        </Link>
      </EmptyState>
    )
  }

  return (
    <div className={clusterGridClassName}>
      {clusters.map((cluster) => (
        <ClusterCard
          key={cluster.id}
          cluster={cluster}
          clusterDeploymentStatus={clusterStatuses.find((c) => c.cluster_id === cluster.id)}
          isDeploymentStatusSuccess={isDeploymentStatusSuccess}
        />
      ))}
    </div>
  )
}

function RouteComponent() {
  useDocumentTitle('Clusters - Manage your clusters')
  const { organizationId = '' } = useParams({ strict: false })

  return (
    <div className="container mx-auto mt-6 pb-10">
      <Section className="gap-8">
        <div className="flex flex-col gap-6">
          <div className="flex justify-between">
            <Heading>Clusters</Heading>
            <Link to="/organization/$organizationId/cluster/new" params={{ organizationId }} as="button" size="md">
              <Icon iconName="circle-plus" iconStyle="regular" />
              Add cluster
            </Link>
          </div>
          <hr className="w-full border-neutral" />
        </div>
        <div>
          <SkeletonSuspense
            label="Loading clusters"
            skeleton={
              <div className={clusterGridClassName}>
                {Array.from({ length: 3 }, (_, index) => (
                  <ClusterCardSample key={index} />
                ))}
              </div>
            }
          >
            <Clusters />
          </SkeletonSuspense>
        </div>
      </Section>
    </div>
  )
}
