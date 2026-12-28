import { createFileRoute, useParams } from '@tanstack/react-router'
import clsx from 'clsx'
import {
  type Cluster,
  type ClusterFeatureKarpenterParametersResponse,
  type ClusterFeatureStringResponse,
  type ClusterRequestFeaturesInner,
} from 'qovery-typescript-axios'
import { type FieldValues, FormProvider, useForm } from 'react-hook-form'
import { SCW_CONTROL_PLANE_FEATURE_ID } from '@qovery/domains/cloud-providers/feature'
import {
  ClusterMigrationModal,
  ClusterResourcesSettings,
  deriveGlobalSpotEnabled,
  normalizeKarpenterSpot,
  useCluster,
  useEditCluster,
} from '@qovery/domains/clusters/feature'
import { SettingsHeading } from '@qovery/shared/console-shared'
import { type ClusterResourcesData, type SCWControlPlaneFeatureType } from '@qovery/shared/interfaces'
import { Button, STICKY_FORM_ACTIONS_CLASS_NAME, Section, useModal } from '@qovery/shared/ui'

export const Route = createFileRoute(
  '/_authenticated/organization/$organizationId/cluster/$clusterId/settings/resources'
)({
  component: RouteComponent,
})

const toOptionalNumber = (value: unknown) =>
  value === undefined || value === null || value === '' ? undefined : Number(value)

const karpenterDiskPerformance = (karpenter: FieldValues) => {
  const diskIops = toOptionalNumber(karpenter.disk_iops)
  const diskThroughput = toOptionalNumber(karpenter.disk_throughput)

  return {
    ...(diskIops !== undefined && { disk_iops: diskIops }),
    ...(diskThroughput !== undefined && { disk_throughput: diskThroughput }),
  }
}

const handleSubmit = (data: FieldValues, cluster: Cluster): Cluster => {
  const payload = {
    ...cluster,
    max_running_nodes: data['nodes'][1],
    min_running_nodes: data['nodes'][0],
    disk_size: data['disk_size'],
    instance_type: data['instance_type'],
  }

  const hasKarpenterFeature = cluster.features?.some((f) => f.id === 'KARPENTER')
  const qoveryNodePools = data['karpenter']?.qovery_node_pools

  if (data['karpenter']?.enabled && !hasKarpenterFeature) {
    payload.features = [
      ...(cluster.features || []),
      {
        id: 'KARPENTER',
        value: {
          spot_enabled: deriveGlobalSpotEnabled(qoveryNodePools),
          disk_size_in_gib: data['karpenter'].disk_size_in_gib,
          ...karpenterDiskPerformance(data['karpenter']),
          default_service_architecture: data['karpenter'].default_service_architecture,
          qovery_node_pools: qoveryNodePools,
        },
      } as ClusterRequestFeaturesInner,
    ]
  } else {
    payload.features = cluster.features?.map((feature) => {
      if (feature.id === 'KARPENTER') {
        return {
          ...feature,
          value: {
            spot_enabled: deriveGlobalSpotEnabled(qoveryNodePools),
            disk_size_in_gib: data['karpenter'].disk_size_in_gib,
            ...karpenterDiskPerformance(data['karpenter']),
            default_service_architecture: data['karpenter'].default_service_architecture,
            qovery_node_pools: qoveryNodePools,
          },
        }
      }

      return feature
    })
  }

  if (cluster.cloud_provider === 'SCW') {
    payload.features = cluster.features?.map((feature) => {
      if (feature.id === SCW_CONTROL_PLANE_FEATURE_ID) {
        return {
          ...feature,
          value: data['scw_control_plane'],
        }
      }

      return feature
    })
  }

  return payload
}

function ClusterResourcesSettingsForm({ cluster }: { cluster: Cluster }) {
  const karpenterFeature = cluster.features?.find(
    (feature) => feature.id === 'KARPENTER'
  ) as ClusterFeatureKarpenterParametersResponse
  const scwFeature = cluster.features?.find(
    (feature) => feature.id === SCW_CONTROL_PLANE_FEATURE_ID
  ) as ClusterFeatureStringResponse

  const { openModal, closeModal } = useModal()

  const methods = useForm<ClusterResourcesData>({
    mode: 'onChange',
    defaultValues: {
      cluster_type: cluster.kubernetes,
      instance_type: cluster.instance_type,
      nodes: [cluster.min_running_nodes || 1, cluster.max_running_nodes || 1],
      disk_size: cluster.disk_size || 0,
      karpenter: karpenterFeature
        ? {
            enabled: true,
            spot_enabled: karpenterFeature.value.spot_enabled,
            disk_size_in_gib: karpenterFeature.value.disk_size_in_gib,
            disk_iops: karpenterFeature.value.disk_iops ?? undefined,
            disk_throughput: karpenterFeature.value.disk_throughput ?? undefined,
            default_service_architecture: karpenterFeature.value.default_service_architecture,
            qovery_node_pools: normalizeKarpenterSpot(karpenterFeature.value),
          }
        : {
            enabled: false,
          },
      scw_control_plane: scwFeature ? (scwFeature.value as SCWControlPlaneFeatureType) : undefined,
    },
  })
  const { mutate: editCluster, isLoading: isEditClusterLoading } = useEditCluster()

  const onSubmit = methods.handleSubmit((data) => {
    const updateCluster = () => {
      const cloneCluster = handleSubmit(data, cluster)
      editCluster({
        clusterId: cluster.id,
        organizationId: cluster.organization.id,
        clusterRequest: cloneCluster,
      })
    }

    if (data && cluster) {
      const hasKarpenterFeature = cluster.features?.some((f) => f.id === 'KARPENTER')
      if (data.karpenter?.enabled === !hasKarpenterFeature) {
        openModal({
          content: <ClusterMigrationModal onClose={closeModal} onSubmit={updateCluster} />,
        })
      } else {
        updateCluster()
      }
    }
  })

  const hasAlreadyKarpenter = cluster.features?.some((f) => f.id === 'KARPENTER')

  return (
    <FormProvider {...methods}>
      <div className="flex w-full flex-col justify-between">
        <Section className="px-4 py-8 md:p-8">
          <SettingsHeading title="Resources settings" />
          <form onSubmit={onSubmit} className="max-w-content-with-navigation-left">
            <ClusterResourcesSettings
              cluster={cluster}
              cloudProvider={cluster.cloud_provider}
              clusterRegion={cluster.region}
              isProduction={cluster.production}
              hasAlreadyKarpenter={hasAlreadyKarpenter}
              fromDetail
            />
            <div className={clsx('mt-10 flex justify-end', STICKY_FORM_ACTIONS_CLASS_NAME)}>
              <Button
                data-testid="submit-button"
                type="submit"
                size="lg"
                loading={isEditClusterLoading}
                disabled={hasAlreadyKarpenter && !methods.formState.isValid}
              >
                Save
              </Button>
            </div>
          </form>
        </Section>
      </div>
    </FormProvider>
  )
}

function RouteComponent() {
  const { organizationId = '', clusterId = '' } = useParams({ strict: false })
  const { data: cluster } = useCluster({ organizationId, clusterId })

  if (!cluster) {
    return null
  }

  return <ClusterResourcesSettingsForm cluster={cluster} />
}
