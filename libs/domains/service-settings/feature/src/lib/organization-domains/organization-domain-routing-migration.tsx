import { useQuery } from '@tanstack/react-query'
import { type RoutingModeMigrationBlocker, type RoutingModeMigrationProblemResponse } from 'qovery-typescript-axios'
import { useState } from 'react'
import { match } from 'ts-pattern'
import { useMigrateEnvironmentRoutingMode } from '@qovery/domains/environments/feature'
import { Button, Callout, Heading, Icon, LoaderSpinner, Section, useModal } from '@qovery/shared/ui'
import { useSupportChat } from '@qovery/shared/util-hooks'
import { queries } from '@qovery/state/util-queries'

// The API may add blockers: an unknown one still blocks the migration.
export function getRoutingMigrationBlockerMessage(blocker: RoutingModeMigrationBlocker | string) {
  return match(blocker)
    .with('BETA_FEATURE_NOT_ENABLED', () => 'Migrating is in beta. Contact Qovery support to enable it.')
    .with('ALREADY_MIGRATED', () => 'The environment is already migrated.')
    .with('CLUSTER_WITHOUT_GATEWAY_API', () => "The environment's cluster does not use the Gateway API.")
    .with('CLUSTER_NOT_READY', () => "The environment's cluster is not ready for a deployment.")
    .with('ENVIRONMENT_STOPPED', () => 'The environment is stopped. Start it first.')
    .with('DEPLOYMENT_IN_PROGRESS', () => 'A deployment is queued or running. Wait for it to finish.')
    .with(
      'PUBLIC_REGEX_HTTP_PATH',
      () => 'A public HTTP port uses a regex path. The environment router only matches path prefixes.'
    )
    .with('SEVERAL_PUBLIC_PORTS_NOT_SUPPORTED_YET', () => 'A service has more than one public port.')
    .with('EXPOSED_HELM_NOT_SUPPORTED_YET', () => 'A Helm service has a public port.')
    .with(
      'PUBLIC_PORT_NOT_DEFAULT_NOT_SUPPORTED_YET',
      () => 'A service with a public port has a private port as its default port. Make the public port the default.'
    )
    .otherwise((value) => `The migration is blocked (${value}).`)
}

function getMigrationErrorMessage(error: unknown) {
  // The console's HTTP interceptor rejects with `{ message, response }` instead of an AxiosError.
  const response = (error as { response?: { status?: number; data?: RoutingModeMigrationProblemResponse } })?.response
  return match(response?.status)
    .with(403, () => 'You need the permission to deploy this environment to migrate it.')
    .otherwise(
      () => response?.data?.detail || (error as { message?: string })?.message || 'The migration failed. Try again.'
    )
}

interface CalloutProps {
  environmentId: string
  disabled?: boolean
  onReview: () => void
}

// Shown when the domain's environment gives each service its own router: one service per domain.
export function OrganizationDomainRoutingMigrationCallout({ environmentId, disabled = false, onReview }: CalloutProps) {
  const { showChat } = useSupportChat()
  const { data: plan, isLoading } = useQuery({
    ...queries.environments.routingModeMigrationPlan({ environmentId }),
    retry: false,
  })
  const betaDisabled = plan?.blockers.includes('BETA_FEATURE_NOT_ENABLED') ?? false

  return (
    <Callout.Root color="sky" className="items-center" data-testid="routing-migration-callout">
      <Callout.Icon>
        <Icon iconName="circle-info" iconStyle="regular" />
      </Callout.Icon>
      <Callout.Text>
        <Callout.TextHeading>Only one service can use this domain</Callout.TextHeading>
        <Callout.TextDescription>
          {betaDisabled
            ? 'This environment has one router per service. Moving it to one router per environment is in beta: contact us to enable it.'
            : 'This environment has one router per service. Migrate it to one router per environment to route several services under this domain.'}
        </Callout.TextDescription>
      </Callout.Text>
      {betaDisabled ? (
        <Button type="button" size="sm" variant="outline" color="neutral" onClick={() => showChat()}>
          Contact us
        </Button>
      ) : (
        <Button
          type="button"
          size="sm"
          variant="outline"
          color="neutral"
          disabled={isLoading || disabled}
          loading={isLoading}
          onClick={onReview}
        >
          Migrate environment
        </Button>
      )}
    </Callout.Root>
  )
}

interface MigrationProps {
  project: { id: string; name: string }
  environment: { id: string; name: string }
  onCancel: () => void
  onMigrated: () => void
}

export function OrganizationDomainRoutingMigration({ project, environment, onCancel, onMigrated }: MigrationProps) {
  const { setModalDismissible } = useModal()
  const [error, setError] = useState<string>()
  const {
    data: plan,
    status,
    isLoading,
    isError,
    error: planError,
    refetch,
    isFetching,
    fetchStatus,
  } = useQuery({
    ...queries.environments.routingModeMigrationPlan({ environmentId: environment.id }),
    retry: false,
    // The callout's plan may predate changes the redeploy would apply: confirm on a fresh one.
    refetchOnMount: 'always',
  })
  const { data: services = [] } = useQuery(queries.services.list(environment.id))
  const { mutateAsync: migrate, isLoading: isMigrating } = useMigrateEnvironmentRoutingMode({ projectId: project.id })
  const serviceName = (id: string) => services.find((service) => service.id === id)?.name ?? id
  const blockers = plan?.blockers ?? []
  // A failed refresh keeps the previous plan: only a successful one allows the migration.
  // A refresh paused offline is not fetching but has not run either: wait for it to settle.
  const canMigrate = status === 'success' && fetchStatus === 'idle' && !blockers.length

  const submit = async () => {
    setError(undefined)
    // The modal must stay open to show the result of the request.
    setModalDismissible(false)
    try {
      await migrate({ environmentId: environment.id })
      onMigrated()
    } catch (migrationError) {
      setError(getMigrationErrorMessage(migrationError))
      // A refused migration may come from a blocker that appeared since the plan was read.
      refetch()
    } finally {
      setModalDismissible(true)
    }
  }

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex flex-col gap-2">
        <Heading level={2} weight="bold" className="text-2xl">
          Migrate environment routing
        </Heading>
        <p className="text-sm text-neutral-subtle">
          {environment.name} moves from one router per service to one router for the environment, so several services
          can share a domain by path.
        </p>
      </div>
      {isLoading ? (
        <div className="flex justify-center py-6">
          <LoaderSpinner />
        </div>
      ) : isError ? (
        <Callout.Root color="red" className="items-center">
          <Callout.Icon>
            <Icon iconName="circle-exclamation" iconStyle="regular" />
          </Callout.Icon>
          <Callout.Text>{getMigrationErrorMessage(planError)}</Callout.Text>
          <Button
            type="button"
            size="sm"
            variant="outline"
            color="neutral"
            disabled={isFetching}
            loading={isFetching}
            onClick={() => refetch()}
          >
            Retry
          </Button>
        </Callout.Root>
      ) : blockers.length ? (
        <Callout.Root color="yellow">
          <Callout.Icon>
            <Icon iconName="triangle-exclamation" iconStyle="regular" />
          </Callout.Icon>
          <Callout.Text>
            <Callout.TextHeading>The environment can't be migrated now</Callout.TextHeading>
            <ul className="list-disc pl-4 text-neutral-subtle">
              {blockers.map((blocker) => (
                <li key={blocker}>{getRoutingMigrationBlockerMessage(blocker)}</li>
              ))}
            </ul>
          </Callout.Text>
        </Callout.Root>
      ) : plan ? (
        <>
          {plan.services.length ? (
            <Section className="gap-3">
              <Heading level={3} className="text-neutral-subtle">
                New Qovery hostnames
              </Heading>
              <ul className="overflow-hidden rounded-lg border border-neutral bg-surface-neutral-subtle text-sm">
                {plan.services.map((change) => (
                  <li key={change.service_id} className="border-b border-neutral px-4 py-3 last:border-b-0">
                    <p className="truncate font-medium text-neutral">{serviceName(change.service_id)}</p>
                    <p className="break-all text-neutral-subtle">{change.new_hostname}</p>
                  </li>
                ))}
              </ul>
              <p className="text-sm text-neutral-subtle">
                HOST_EXTERNAL and HOSTS_EXTERNAL point to the new hostnames. The current hostnames keep working until
                the service is deleted, except those of ports renamed since the last deployment.
              </p>
            </Section>
          ) : null}
          {plan.unrouted_services.length ? (
            <p className="text-sm text-neutral-subtle">
              Without a public port,{' '}
              {plan.unrouted_services.map(({ service_id }) => serviceName(service_id)).join(', ')}{' '}
              {plan.unrouted_services.length > 1 ? 'lose their' : 'loses its'} host variables.
            </p>
          ) : null}
          <Callout.Root color="yellow">
            <Callout.Icon>
              <Icon iconName="triangle-exclamation" iconStyle="regular" />
            </Callout.Icon>
            <Callout.Text>
              <Callout.TextHeading>The whole environment is redeployed</Callout.TextHeading>
              <Callout.TextDescription>
                {plan.services_with_pending_changes.length
                  ? `This also deploys the pending changes of ${plan.services_with_pending_changes.length} service${
                      plan.services_with_pending_changes.length > 1 ? 's' : ''
                    }. `
                  : ''}
                The migration can't be undone.
              </Callout.TextDescription>
            </Callout.Text>
          </Callout.Root>
        </>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-negative">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" color="neutral" size="md" disabled={isMigrating} onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="button"
          size="md"
          // `loading` only blocks the pointer: keyboard activation must be disabled too.
          disabled={!canMigrate || isMigrating}
          loading={isMigrating}
          onClick={submit}
        >
          Migrate and redeploy
        </Button>
      </div>
    </div>
  )
}

export default OrganizationDomainRoutingMigration
