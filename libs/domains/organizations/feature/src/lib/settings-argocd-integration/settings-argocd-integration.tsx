import * as AccordionPrimitive from '@radix-ui/react-accordion'
import { useParams } from '@tanstack/react-router'
import {
  type ArgoCdInstanceMappingResponse,
  type ArgoCdLinkedClusterDetails,
  type ArgoCdUnlinkedClusterDetails,
  type KubernetesEnum,
} from 'qovery-typescript-axios'
import { type ReactNode, Suspense, useEffect, useMemo, useState } from 'react'
import { useDeleteArgoCdCredentials } from '@qovery/domains/clusters/feature'
import { SettingsHeading } from '@qovery/shared/console-shared'
import {
  Badge,
  Button,
  EmptyState,
  Icon,
  Indicator,
  Link,
  ModalConfirmation,
  Section,
  SkeletonSuspense,
  Tooltip,
  useModal,
  useModalConfirmation,
} from '@qovery/shared/ui'
import { timeAgo } from '@qovery/shared/util-dates'
import { useDocumentTitle } from '@qovery/shared/util-hooks'
import { ArgoCdAssociatedServicesListModal } from '../argocd-associated-services-list-modal/argocd-associated-services-list-modal'
import { useOrganizationArgoCdIntegrations } from '../hooks/use-organization-argocd-integrations/use-organization-argocd-integrations'
import { useSaveArgoCdDestinationClusterMapping } from '../hooks/use-save-argocd-destination-cluster-mapping/use-save-argocd-destination-cluster-mapping'
import { useUnlinkArgoCdDestinationClusterMapping } from '../hooks/use-unlink-argocd-destination-cluster-mapping/use-unlink-argocd-destination-cluster-mapping'
import { ConnectArgoCdModal } from './connect-argocd-modal/connect-argocd-modal'
import { LinkClusterModal, type LinkClusterModalResponse } from './link-cluster-modal/link-cluster-modal'

type OrganizationArgoCdClusterType = 'Qovery managed' | 'Self managed' | 'Partially managed'

const getDestinationClusterName = (destinationCluster: string) =>
  destinationCluster.replace(/^https?:\/\//, '').replace(/\/$/, '')

const getClusterTypeLabel = (clusterType: KubernetesEnum): OrganizationArgoCdClusterType => {
  switch (clusterType) {
    case 'SELF_MANAGED':
      return 'Self managed'
    case 'PARTIALLY_MANAGED':
      return 'Partially managed'
    default:
      return 'Qovery managed'
  }
}

interface ArgoCdSectionProps {
  id: 'linked' | 'unlinked'
  title: string
  count: number
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  hasBottomBorder?: boolean
  children?: ReactNode
}

function ArgoCdSection({
  id,
  title,
  count,
  isOpen,
  onOpenChange,
  hasBottomBorder = true,
  children,
}: ArgoCdSectionProps) {
  return (
    <AccordionPrimitive.Root
      type="single"
      collapsible
      value={isOpen ? id : ''}
      onValueChange={(value) => onOpenChange(value === id)}
      className="w-full"
    >
      <AccordionPrimitive.Item value={id} className={hasBottomBorder ? 'w-full border-b border-neutral' : 'w-full'}>
        <AccordionPrimitive.Trigger className="group flex w-full items-center justify-between p-4 text-left">
          <span className={isOpen ? 'text-sm font-medium text-neutral' : 'text-sm font-medium text-neutral-subtle'}>
            {title} ({count})
          </span>
          <Icon
            iconName="angle-down"
            iconStyle="regular"
            className={
              isOpen
                ? 'rotate-180 text-sm text-neutral transition-transform duration-200'
                : 'text-sm text-neutral-subtle transition-transform duration-200'
            }
          />
        </AccordionPrimitive.Trigger>
        <AccordionPrimitive.Content className="data-[state=closed]:slidein-up-sm-faded overflow-hidden px-4 pb-4 data-[state=open]:animate-slidein-down-sm-faded">
          {children}
        </AccordionPrimitive.Content>
      </AccordionPrimitive.Item>
    </AccordionPrimitive.Root>
  )
}

interface ArgoCdIntegrationCardProps {
  integration: ArgoCdInstanceMappingResponse
  onEdit: (integration: ArgoCdInstanceMappingResponse) => void
  onDelete: (integration: ArgoCdInstanceMappingResponse) => void
  onLinkCluster: (
    integrationId: string,
    cluster: ArgoCdUnlinkedClusterDetails,
    response: LinkClusterModalResponse
  ) => void
  onUnlinkCluster: (integrationId: string, cluster: ArgoCdLinkedClusterDetails) => void
}

function ArgoCdIntegrationCard({
  integration,
  onEdit,
  onDelete,
  onLinkCluster,
  onUnlinkCluster,
}: ArgoCdIntegrationCardProps) {
  const { organizationId = '' } = useParams({ strict: false })
  const { openModal, closeModal } = useModal()
  const [isLinkedSectionOpen, setIsLinkedSectionOpen] = useState(true)
  const [isUnlinkedSectionOpen, setIsUnlinkedSectionOpen] = useState(false)

  const hasLinkedClusters = integration.linked_clusters.length > 0
  const hasUnlinkedClusters = integration.unlinked_clusters.length > 0
  const isImporting = integration.status === 'connected' && !hasLinkedClusters && !hasUnlinkedClusters
  const linkedClusterIds = integration.linked_clusters.map(({ qovery_cluster_id }) => qovery_cluster_id)

  const openLinkClusterModal = (cluster: ArgoCdUnlinkedClusterDetails) => {
    openModal({
      content: (
        <LinkClusterModal
          argoCdClusterName={cluster.argocd_cluster_name ?? getDestinationClusterName(cluster.argocd_cluster_url)}
          linkedClusterIds={linkedClusterIds}
          onClose={(response?: LinkClusterModalResponse) => {
            closeModal()
            if (response) {
              onLinkCluster(integration.credentials_id, cluster, response)
            }
          }}
        />
      ),
      options: {
        width: 488,
      },
    })
  }

  const openAssociatedServicesModal = (cluster: ArgoCdLinkedClusterDetails) => {
    openModal({
      content: (
        <ArgoCdAssociatedServicesListModal
          organizationId={organizationId}
          clusterId={cluster.qovery_cluster_id}
          associatedServicesCount={cluster.applications_count}
          onClose={closeModal}
        />
      ),
      options: {
        width: 680,
      },
    })
  }

  return (
    <div
      className="overflow-hidden rounded-lg bg-surface-neutral-subtle"
      data-testid={`argocd-integration-${integration.credentials_id}`}
    >
      <div className="relative overflow-hidden rounded-lg border border-neutral bg-surface-neutral shadow-[0px_0px_4px_0px_rgba(0,0,0,0.01),0px_2px_3px_0px_rgba(0,0,0,0.02)]">
        <div className="flex items-center justify-between px-4 pb-2 pt-4">
          <div className="flex items-center gap-2">
            <span className="text-base font-medium text-neutral">ArgoCD running on</span>
            <Link
              to="/organization/$organizationId/cluster/$clusterId/overview"
              params={{ organizationId, clusterId: integration.agent_cluster_id }}
              className="flex h-6 items-center gap-1 rounded-md border border-neutral bg-surface-neutral px-1.5 text-ssm font-normal text-neutral hover:bg-surface-neutral-subtle hover:text-neutral"
              data-testid="argocd-cluster-link"
            >
              {integration.agent_cluster_cloud_provider ? (
                <Icon name={integration.agent_cluster_cloud_provider} width="16" height="16" />
              ) : null}
              {integration.agent_cluster_name}
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="xs"
              variant="outline"
              color="neutral"
              iconOnly
              data-testid="edit-argocd-integration"
              disabled={isImporting}
              onClick={() => onEdit(integration)}
            >
              <Icon iconName="pencil" iconStyle="regular" />
            </Button>
            <Button
              size="xs"
              variant="outline"
              color="neutral"
              iconOnly
              data-testid="delete-argocd-integration"
              disabled={isImporting}
              onClick={() => onDelete(integration)}
            >
              <Icon iconName="trash-can" iconStyle="regular" />
            </Button>
          </div>
        </div>

        {isImporting ? (
          <div className="border-t border-neutral bg-surface-neutral-subtle px-4 py-3">
            <div className="flex items-center gap-2 text-ssm text-neutral">
              <Icon iconName="loader" iconStyle="regular" className="animate-spin text-brand" />
              <span>Importing ArgoCD…</span>
            </div>
          </div>
        ) : null}

        {!isImporting && hasLinkedClusters ? (
          <ArgoCdSection
            id="linked"
            title="Linked clusters"
            count={integration.linked_clusters.length}
            isOpen={isLinkedSectionOpen}
            onOpenChange={setIsLinkedSectionOpen}
            hasBottomBorder={hasUnlinkedClusters}
          >
            <div className="overflow-hidden rounded-md border border-neutral bg-surface-neutral-subtle">
              {integration.linked_clusters.map((cluster) => (
                <div
                  key={`${integration.credentials_id}-${cluster.qovery_cluster_id}`}
                  className="flex items-center justify-between border-b border-neutral px-4 py-3 last:border-b-0"
                >
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-1.5">
                      {cluster.qovery_cluster_cloud_provider ? (
                        <Icon name={cluster.qovery_cluster_cloud_provider} width="16" height="16" />
                      ) : null}
                      <span className="text-ssm font-medium text-neutral">{cluster.qovery_cluster_name}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-ssm text-neutral-subtle">
                      {cluster.argocd_cluster_name ? (
                        <span>
                          ArgoCD name: <span className="text-neutral">{cluster.argocd_cluster_name}</span>
                        </span>
                      ) : null}
                      <span>
                        Cluster type:{' '}
                        <span className="text-neutral">{getClusterTypeLabel(cluster.qovery_cluster_type)}</span>
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {cluster.applications_count > 0 && (
                      <Indicator
                        content={
                          <span className="relative right-1 top-1 flex h-3 w-3 items-center justify-center rounded-full bg-surface-brand-solid text-3xs font-bold leading-[0] text-neutralInvert">
                            {cluster.applications_count}
                          </span>
                        }
                      >
                        <Button
                          size="md"
                          variant="outline"
                          color="neutral"
                          iconOnly
                          className="relative"
                          onClick={() => openAssociatedServicesModal(cluster)}
                          data-testid={`argocd-associated-services-${cluster.qovery_cluster_id}`}
                        >
                          <Icon iconName="layer-group" iconStyle="regular" />
                        </Button>
                      </Indicator>
                    )}
                    <Tooltip content="Unlink cluster">
                      <Button
                        size="md"
                        variant="outline"
                        color="neutral"
                        iconOnly
                        onClick={() => onUnlinkCluster(integration.credentials_id, cluster)}
                        data-testid={`unlink-linked-cluster-${cluster.argocd_cluster_url}`}
                      >
                        <Icon iconName="link-broken" iconStyle="regular" />
                      </Button>
                    </Tooltip>
                  </div>
                </div>
              ))}
            </div>
          </ArgoCdSection>
        ) : null}

        {!isImporting && hasUnlinkedClusters ? (
          <ArgoCdSection
            id="unlinked"
            title="Unlinked clusters"
            count={integration.unlinked_clusters.length}
            isOpen={isUnlinkedSectionOpen}
            onOpenChange={setIsUnlinkedSectionOpen}
            hasBottomBorder={false}
          >
            <p className="mb-3 text-sm text-neutral-subtle">
              Unlinked clusters are clusters detected by ArgoCD that are not yet associated with a cluster in Qovery.
              Add the cluster to Qovery, then link it here to display the applications running on it.
            </p>
            <div className="overflow-hidden rounded-md border border-neutral bg-surface-neutral-subtle">
              {integration.unlinked_clusters.map((cluster) => (
                <div
                  key={`${integration.credentials_id}-${cluster.argocd_cluster_url}`}
                  className="flex items-center justify-between border-b border-neutral px-4 py-3 last:border-b-0"
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="text-ssm font-medium text-neutral">
                      {cluster.argocd_cluster_name ?? getDestinationClusterName(cluster.argocd_cluster_url)}
                    </span>
                    <div className="flex flex-wrap items-center gap-2 text-ssm text-neutral-subtle">
                      <span>
                        Destination:{' '}
                        <span className="text-neutral">{getDestinationClusterName(cluster.argocd_cluster_url)}</span>
                      </span>
                    </div>
                  </div>
                  <Button
                    size="md"
                    variant="outline"
                    color="neutral"
                    iconOnly
                    onClick={() => openLinkClusterModal(cluster)}
                    data-testid={`link-unlinked-cluster-${cluster.argocd_cluster_url}`}
                  >
                    <Icon iconName="link" iconStyle="regular" />
                  </Button>
                </div>
              ))}
            </div>
          </ArgoCdSection>
        ) : null}
      </div>

      {!isImporting ? (
        <div className="-mt-3 flex items-center gap-2 rounded-b-lg border border-t-0 border-neutral bg-surface-neutral-subtle px-4 pb-3 pt-6">
          <Badge size="base" color="green" variant="surface" className="gap-1 font-medium">
            <Icon iconName="circle-check" iconStyle="regular" className="text-xs text-positive" />
            {integration.status === 'connected' ? 'Connected' : 'Unknown'}
          </Badge>
          <p className="text-ssm text-neutral-subtle">
            Last update <span className="text-neutral">{timeAgo(new Date(integration.last_checked_at))} ago</span>
          </p>
        </div>
      ) : null}
    </div>
  )
}

function SettingsArgoCdIntegrationCreateButton() {
  const { organizationId = '' } = useParams({ strict: false })
  const { data: integrations = [] } = useOrganizationArgoCdIntegrations({
    organizationId,
    suspense: true,
  })
  const { openModal, closeModal } = useModal()
  const configuredClusterIds = useMemo(
    () => integrations.map(({ agent_cluster_id }) => agent_cluster_id),
    [integrations]
  )

  const openCreateModal = () => {
    openModal({
      content: (
        <ConnectArgoCdModal
          organizationId={organizationId}
          configuredClusterIds={configuredClusterIds}
          onClose={closeModal}
        />
      ),
      options: {
        fakeModal: true,
        width: 680,
      },
    })
  }

  return (
    <Button size="md" onClick={openCreateModal}>
      <Icon iconName="circle-plus" iconStyle="regular" />
      Add ArgoCD
    </Button>
  )
}

function SettingsArgoCdIntegrationContent() {
  const { organizationId = '' } = useParams({ strict: false })
  const { data: integrations = [], refetch } = useOrganizationArgoCdIntegrations({
    organizationId,
    suspense: true,
  })
  const { openModal, closeModal } = useModal()
  const { openModalConfirmation } = useModalConfirmation()
  const { mutateAsync: deleteArgoCdCredentials } = useDeleteArgoCdCredentials({ organizationId })
  const { mutateAsync: saveArgoCdDestinationClusterMapping } = useSaveArgoCdDestinationClusterMapping()
  const { mutateAsync: unlinkArgoCdDestinationClusterMapping } = useUnlinkArgoCdDestinationClusterMapping()
  const [integrationsState, setIntegrationsState] = useState<ArgoCdInstanceMappingResponse[]>([])

  useEffect(() => {
    setIntegrationsState(integrations)
  }, [integrations])

  const hasImportingIntegration = integrationsState.some(
    (integration) =>
      integration.status === 'connected' &&
      integration.linked_clusters.length === 0 &&
      integration.unlinked_clusters.length === 0
  )

  // ArgoCD cluster discovery runs asynchronously after credentials are saved, so keep polling until mappings appear
  useEffect(() => {
    if (!hasImportingIntegration) {
      return
    }

    const intervalId = setInterval(() => {
      refetch()
    }, 3000)

    return () => {
      clearInterval(intervalId)
    }
  }, [hasImportingIntegration, refetch])

  const configuredClusterIds = useMemo(
    () => integrationsState.map(({ agent_cluster_id }) => agent_cluster_id),
    [integrationsState]
  )

  const openCreateModal = () => {
    openModal({
      content: (
        <ConnectArgoCdModal
          organizationId={organizationId}
          configuredClusterIds={configuredClusterIds}
          onClose={closeModal}
        />
      ),
      options: {
        fakeModal: true,
        width: 680,
      },
    })
  }

  const openEditModal = (integration: ArgoCdInstanceMappingResponse) => {
    openModal({
      content: (
        <ConnectArgoCdModal
          organizationId={organizationId}
          configuredClusterIds={configuredClusterIds}
          integration={integration}
          onClose={closeModal}
        />
      ),
      options: {
        fakeModal: true,
        width: 680,
      },
    })
  }

  const openDeleteModal = (integration: ArgoCdInstanceMappingResponse) => {
    openModal({
      content: (
        <ModalConfirmation
          title="Remove ArgoCD integration"
          description={`To confirm the deletion of the integration, please type "delete"`}
          callback={async () => {
            await deleteArgoCdCredentials({ clusterId: integration.agent_cluster_id })
            setIntegrationsState((current) =>
              current.filter(({ credentials_id }) => credentials_id !== integration.credentials_id)
            )
          }}
          confirmationMethod="action"
          confirmationAction="delete"
          placeholder={`Enter "delete"`}
          warning="Related ArgoCD services will no longer be displayed in Qovery. Environments containing only these services will be removed."
        />
      ),
      options: {
        width: 488,
      },
    })
  }

  const linkCluster = async (
    integrationId: string,
    cluster: ArgoCdUnlinkedClusterDetails,
    response: LinkClusterModalResponse
  ) => {
    const integration = integrationsState.find(({ credentials_id }) => credentials_id === integrationId)

    if (!integration) {
      return
    }

    await saveArgoCdDestinationClusterMapping({
      organizationId,
      argoCdDestinationClusterMappingRequest: {
        agent_cluster_id: integration.agent_cluster_id,
        argocd_cluster_url: cluster.argocd_cluster_url,
        cluster_id: response.clusterId,
      },
    })
  }

  const unlinkCluster = (integrationId: string, cluster: ArgoCdLinkedClusterDetails) => {
    const integration = integrationsState.find(({ credentials_id }) => credentials_id === integrationId)

    if (!integration) {
      return
    }

    openModalConfirmation({
      title: 'Unlink ArgoCD cluster',
      description: `To confirm the unlink action, please type "unlink"`,
      action: () =>
        unlinkArgoCdDestinationClusterMapping({
          organizationId,
          agentClusterId: integration.agent_cluster_id,
          argocdClusterUrl: cluster.argocd_cluster_url,
        }),
      confirmationMethod: 'action',
      confirmationAction: 'unlink',
      placeholder: `Enter "unlink"`,
    })
  }

  if (integrationsState.length === 0) {
    return (
      <EmptyState
        title="No ArgoCD integration configured"
        description="Add your first ArgoCD instance to automatically visualize linked and unlinked clusters in Qovery."
        icon="link"
        className="h-auto min-h-[146px] w-full max-w-[648px] p-8"
      >
        <Button variant="outline" color="neutral" size="md" onClick={openCreateModal}>
          <Icon iconName="circle-plus" iconStyle="regular" />
          Add ArgoCD
        </Button>
      </EmptyState>
    )
  }

  return (
    <div className="flex w-full max-w-[648px] flex-col gap-4">
      {integrationsState.map((integration) => (
        <ArgoCdIntegrationCard
          key={integration.credentials_id}
          integration={integration}
          onEdit={openEditModal}
          onDelete={openDeleteModal}
          onLinkCluster={linkCluster}
          onUnlinkCluster={unlinkCluster}
        />
      ))}
    </div>
  )
}

const ignoreSampleInteraction = () => undefined

const sampleIntegration: ArgoCdInstanceMappingResponse = {
  agent_cluster_id: 'sample',
  agent_cluster_name: 'Production',
  agent_cluster_cloud_provider: 'AWS',
  credentials_id: 'sample',
  argocd_url: 'https://argocd.example.com',
  status: 'connected',
  last_checked_at: '2026-01-01T00:00:00Z',
  linked_clusters: [
    {
      argocd_cluster_url: 'https://kubernetes.default.svc',
      argocd_cluster_name: 'production',
      qovery_cluster_id: 'sample',
      qovery_cluster_name: 'Production',
      qovery_cluster_cloud_provider: 'AWS',
      qovery_cluster_type: 'MANAGED',
      applications_count: 4,
    },
  ],
  unlinked_clusters: [],
}

export function SettingsArgoCdIntegration() {
  useDocumentTitle('ArgoCD integration - Organization settings')

  return (
    <div className="w-full">
      <Section className="px-4 pb-8 pt-6 md:px-8">
        <div className="flex justify-between gap-2">
          <SettingsHeading
            title="ArgoCD integration"
            description="Connect your ArgoCD instances to discover and monitor its applications directly in Qovery."
            showNeedHelp={false}
          >
            <Suspense fallback={null}>
              <SettingsArgoCdIntegrationCreateButton />
            </Suspense>
          </SettingsHeading>
        </div>

        <div className="max-w-content-with-navigation-left">
          <SkeletonSuspense
            label="Loading ArgoCD integrations"
            skeleton={
              <div className="flex w-full max-w-[648px] flex-col gap-4">
                <ArgoCdIntegrationCard
                  integration={sampleIntegration}
                  onEdit={ignoreSampleInteraction}
                  onDelete={ignoreSampleInteraction}
                  onLinkCluster={ignoreSampleInteraction}
                  onUnlinkCluster={ignoreSampleInteraction}
                />
              </div>
            }
          >
            <SettingsArgoCdIntegrationContent />
          </SkeletonSuspense>
        </div>
      </Section>
    </div>
  )
}
