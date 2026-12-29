import { useParams } from '@tanstack/react-router'
import { type Cluster, type Environment } from 'qovery-typescript-axios'
import { type PropsWithChildren } from 'react'
import { match } from 'ts-pattern'
import { supportsNetworkIsolation, useClusters } from '@qovery/domains/clusters/feature'
import { SettingsHeading } from '@qovery/shared/console-shared'
import {
  Badge,
  BlockContent,
  Button,
  Callout,
  Heading,
  Icon,
  Link,
  LoaderSpinner,
  Section,
  Skeleton,
} from '@qovery/shared/ui'
import { useDocumentTitle } from '@qovery/shared/util-hooks'
import { useDeployEnvironment } from '../hooks/use-deploy-environment/use-deploy-environment'
import { useEnvironmentServices } from '../hooks/use-environment-services/use-environment-services'
import { useEnvironment } from '../hooks/use-environment/use-environment'
import { useNetworkIsolationDeploymentEnd } from '../hooks/use-network-isolation-deployment-end/use-network-isolation-deployment-end'
import { useNetworkIsolationStatus } from '../hooks/use-network-isolation-status/use-network-isolation-status'
import { type NetworkIsolationClusterSupport, NetworkIsolationForm } from './network-isolation-form'
import { NETWORK_ISOLATION_SUPPORTED_CLUSTERS } from './network-isolation-form-values'
import { type NetworkIsolationStatusAction, getNetworkIsolationStatusCopy } from './network-isolation-status-copy'

function UnavailableCallout({ children }: PropsWithChildren) {
  return (
    <Callout.Root color="neutral">
      <Callout.Icon>
        <Icon iconName="circle-info" iconStyle="regular" />
      </Callout.Icon>
      <Callout.Text>{children}</Callout.Text>
    </Callout.Root>
  )
}

function NetworkIsolationStatus({
  environment,
  isDeploymentRunning,
  isRefreshingAfterDeployment,
}: {
  environment: Environment
  isDeploymentRunning: boolean
  isRefreshingAfterDeployment: boolean
}) {
  const { organizationId = '', projectId = '', environmentId = '' } = useParams({ strict: false })
  const { data: status, isLoading, isError } = useNetworkIsolationStatus({ environmentId })
  const { mutate: deployEnvironment, isLoading: isDeploying } = useDeployEnvironment({
    organizationId,
    projectId,
    environmentId,
  })

  if (isError) {
    return <UnavailableCallout>Status unavailable. Reload the page to try again.</UnavailableCallout>
  }

  if (isLoading || isRefreshingAfterDeployment || !status) {
    return (
      <div className="flex flex-col gap-2" data-testid="network-isolation-status-loading">
        <Skeleton width={96} height={24} />
        <Skeleton width="100%" height={20} />
      </div>
    )
  }

  const copy = getNetworkIsolationStatusCopy(status)

  const renderAction = (action: NetworkIsolationStatusAction) =>
    match(action)
      .with('REDEPLOY', 'DEPLOY', (action) => (
        <Button
          key={action}
          type="button"
          variant="outline"
          color="neutral"
          size="md"
          loading={isDeploying}
          onClick={() => deployEnvironment({ environmentId })}
        >
          {action === 'DEPLOY' ? 'Deploy now' : 'Redeploy now'}
        </Button>
      ))
      .with('DEPLOYMENT_LOGS', (action) => (
        <Link
          key={action}
          as="button"
          variant="outline"
          color="neutral"
          size="md"
          to="/organization/$organizationId/project/$projectId/environment/$environmentId/deployments"
          params={{ organizationId, projectId, environmentId }}
        >
          See deployment logs
        </Link>
      ))
      .with('CLUSTER_ADVANCED_SETTINGS', (action) => (
        <Link
          key={action}
          as="button"
          variant="outline"
          color="neutral"
          size="md"
          to="/organization/$organizationId/cluster/$clusterId/settings/advanced-settings"
          params={{ organizationId, clusterId: environment.cluster_id }}
        >
          Cluster advanced settings
        </Link>
      ))
      .exhaustive()

  return (
    <div className="flex flex-col items-start gap-3">
      <div className="flex items-center gap-2">
        <Badge color={copy.badgeColor} className="shrink-0 font-medium">
          {copy.badgeLabel}
        </Badge>
        {copy.sentence && <p className="min-w-0 break-words text-sm text-neutral">{copy.sentence}</p>}
      </div>
      {isDeploymentRunning ? (
        <Callout.Root color="neutral" className="w-full">
          <Callout.Icon>
            <LoaderSpinner className="w-4" />
          </Callout.Icon>
          <Callout.Text>A deployment is running. The status updates when it ends.</Callout.Text>
        </Callout.Root>
      ) : (
        <>
          {copy.callout && (
            <Callout.Root color={copy.callout.color} className="w-full">
              <Callout.Icon>
                <Icon
                  iconName={copy.callout.color === 'yellow' ? 'triangle-exclamation' : 'circle-info'}
                  iconStyle="regular"
                />
              </Callout.Icon>
              <Callout.Text>{copy.callout.text}</Callout.Text>
            </Callout.Root>
          )}
          {copy.actions.length > 0 && <div className="flex flex-wrap gap-2">{copy.actions.map(renderAction)}</div>}
        </>
      )}
    </div>
  )
}

function RequestedIsolationSummary({ environment }: { environment: Environment }) {
  const openPorts = environment.isolation_open_ports ?? []

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-neutral">{environment.isolated ? 'Isolation is requested.' : "Isolation isn't requested."}</p>
      {openPorts.length > 0 && (
        <div className="flex flex-col gap-1">
          <Heading level={3}>Open ports</Heading>
          <ul className="flex flex-col gap-1 text-neutral-subtle" aria-label="Open ports">
            {openPorts.map(({ service_id, port, protocol }) => (
              <li key={`${service_id}-${port}-${protocol}`}>
                {port}/{protocol}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function toClusterSupport(cluster?: Cluster): NetworkIsolationClusterSupport {
  if (!cluster) return 'UNKNOWN'
  return supportsNetworkIsolation(cluster) ? 'SUPPORTED' : 'UNSUPPORTED'
}

function SettingsNetworkContent() {
  const { organizationId = '', environmentId = '' } = useParams({ strict: false })
  const { data: environment, isLoading: isEnvironmentLoading } = useEnvironment({ environmentId })
  const { data: clusters, isLoading: isClustersLoading } = useClusters({ organizationId })
  const { isDeploymentRunning, isRefreshingAfterDeployment } = useNetworkIsolationDeploymentEnd({ environmentId })

  if (isEnvironmentLoading || isClustersLoading) {
    return (
      <div data-testid="settings-network-loading">
        <Skeleton width="100%" height={120} />
      </div>
    )
  }

  if (!environment) {
    return <UnavailableCallout>Environment unavailable. Reload the page to try again.</UnavailableCallout>
  }

  const cluster = clusters?.find(({ id }) => id === environment.cluster_id)

  if (cluster && !supportsNetworkIsolation(cluster) && !environment.isolated) {
    return (
      <p className="text-sm text-neutral-subtle">
        Network isolation isn't available on this cluster kind. It works on {NETWORK_ISOLATION_SUPPORTED_CLUSTERS}.
      </p>
    )
  }

  return (
    <>
      <BlockContent title="Isolation status">
        <div role="status">
          <NetworkIsolationStatus
            environment={environment}
            isDeploymentRunning={isDeploymentRunning}
            isRefreshingAfterDeployment={isRefreshingAfterDeployment}
          />
        </div>
      </BlockContent>
      <EditableIsolation environment={environment} clusterSupport={toClusterSupport(cluster)} />
    </>
  )
}

function EditableIsolation({
  environment,
  clusterSupport,
}: {
  environment: Environment
  clusterSupport: NetworkIsolationClusterSupport
}) {
  const { data: services, isLoading, isError } = useEnvironmentServices({ environmentId: environment.id })

  if (isError && !services) {
    return (
      <BlockContent title="Isolation">
        <div className="flex flex-col gap-4">
          <Callout.Root color="red">
            <Callout.Icon>
              <Icon iconName="circle-exclamation" iconStyle="regular" />
            </Callout.Icon>
            <Callout.Text>
              The environment's services couldn't be loaded, so these settings can't be edited. Reload the page to try
              again.
            </Callout.Text>
          </Callout.Root>
          <RequestedIsolationSummary environment={environment} />
        </div>
      </BlockContent>
    )
  }

  if (isLoading || !services) {
    return (
      <div data-testid="network-isolation-form-loading">
        <Skeleton width="100%" height={120} />
      </div>
    )
  }

  return (
    <NetworkIsolationForm
      key={environment.id}
      environment={environment}
      services={services}
      clusterSupport={clusterSupport}
      isServicesRefreshFailed={isError}
    />
  )
}

export function SettingsNetwork() {
  useDocumentTitle('Environment - Network settings')

  return (
    <div className="flex w-full flex-col justify-between">
      <Section className="px-4 pb-8 pt-6 md:px-8">
        <SettingsHeading
          title="Network"
          description="Choose which connections can reach this environment's services from outside the environment."
        />
        <div className="max-w-content-with-navigation-left">
          <SettingsNetworkContent />
        </div>
      </Section>
    </div>
  )
}
