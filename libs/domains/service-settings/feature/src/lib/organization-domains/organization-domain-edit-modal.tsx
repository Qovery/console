import { useQuery } from '@tanstack/react-query'
import {
  type CustomDomainErrorResponse,
  type CustomDomainRequest,
  type OrganizationCustomDomainResponse,
} from 'qovery-typescript-axios'
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useEditOrganizationCustomDomain } from '@qovery/domains/custom-domains/feature'
import { Button, Heading, Icon, InputText, InputToggle, Section, Tooltip, useModal } from '@qovery/shared/ui'
import { queries } from '@qovery/state/util-queries'
import { getCustomDomainProblem } from '../utils/get-custom-domain-problem'
import { getDomainTargets } from '../utils/organization-domain-targets'
import { validateCustomDomain } from '../utils/validate-custom-domain'
import { OrganizationDomainCnameRecords } from './organization-domain-cname-records'
import { type NewDomainRoute, OrganizationDomainRouteForm, routeLabel } from './organization-domain-route-form'
import { OrganizationDomainRouteItem } from './organization-domain-route-item'
import {
  OrganizationDomainRoutingMigration,
  OrganizationDomainRoutingMigrationCallout,
} from './organization-domain-routing-migration'

export interface OrganizationDomainEditModalProps {
  domain: OrganizationCustomDomainResponse
  onClose: () => void
}

export function OrganizationDomainEditModal({ domain, onClose }: OrganizationDomainEditModalProps) {
  const { enableAlertClickOutside, setModalDismissible } = useModal()
  const targets = getDomainTargets(domain)
  const services = [...new Map(targets.map(({ service }) => [service.id, service])).values()]
  // The API edits a domain per service: a service and all its paths are removed together, so they are listed together.
  const serviceRoutes = [...new Map(domain.routes.map(({ service }) => [service.id, service])).values()].map(
    (service) => ({ service, routes: domain.routes.filter((route) => route.service.id === service.id) })
  )
  const [removedServiceIds, setRemovedServiceIds] = useState<string[]>([])
  const [addedRoutes, setAddedRoutes] = useState<NewDomainRoute[]>([])
  const [addingRoute, setAddingRoute] = useState(false)
  const [migrating, setMigrating] = useState(false)
  const [conflicts, setConflicts] = useState<CustomDomainErrorResponse[]>([])
  const [saveError, setSaveError] = useState<string>()
  // Any change to the domain or its routes starts a new attempt: the errors of the previous one no longer apply.
  const clearErrors = () => {
    setConflicts([])
    setSaveError(undefined)
  }
  const { control, formState, handleSubmit, setValue, watch, getValues } = useForm<CustomDomainRequest>({
    defaultValues: {
      domain: domain.domain,
      use_cdn: domain.use_cdn,
      generate_certificate: domain.generate_certificate,
    },
    mode: 'onChange',
  })
  const { mutateAsync: editDomain, isLoading: isSaving, variables } = useEditOrganizationCustomDomain()
  // Every service of the environment shares the CNAME target: one request, as in the New domain modal.
  const {
    data: cnameTarget,
    isLoading: cnameTargetLoading,
    isError: cnameTargetFailed,
    refetch: refetchCnameTarget,
  } = useQuery(queries.customDomains.environmentCnameTarget({ environmentId: domain.environment_id }))
  // Unknown while loading: neither the button nor the migration callout is shown until it is known.
  const {
    data: canShare,
    isError: canShareFailed,
    isFetching: canShareFetching,
    refetch: refetchCanShare,
  } = useQuery({
    ...queries.environments.list({ projectId: domain.project.id }),
    select: (environments) =>
      environments?.find(({ id }) => id === domain.environment_id)?.routing_capabilities?.can_share ?? true,
  })
  const isDirty = formState.isDirty || removedServiceIds.length > 0 || addedRoutes.length > 0
  const keptServices = services.filter(({ id }) => !removedServiceIds.includes(id))
  const servedCount = keptServices.length + addedRoutes.length
  // The API accepts at most 50 services per domain.
  const atServiceLimit = servedCount >= 50
  // An edit sends the services to keep, and none means deleting the domain: only allow it when routes were removed.
  const canSave =
    formState.isValid &&
    !isSaving &&
    conflicts.length === 0 &&
    services.length + addedRoutes.length > 0 &&
    servedCount <= 50
  // An environment that gives each service its own router serves one service per domain.
  const shareable = canShare === true || servedCount === 0
  // Saving only sends services the API can edit: a route on another service type would be dropped without being removed.
  const hasUneditableRoutes = serviceRoutes.length > services.length
  const canAddRoute = shareable && canShare !== undefined && !hasUneditableRoutes
  const showMigrationCallout = canShare === false && !shareable
  const lockedTo = { project: domain.project, environment: domain.environment }

  useEffect(() => {
    enableAlertClickOutside(isDirty)
  }, [isDirty, enableAlertClickOutside])

  const watchDomain = watch('domain')

  const save = (redeploy: boolean) =>
    handleSubmit(async (payload) => {
      clearErrors()
      // The modal must stay open to show the result of the request.
      setModalDismissible(false)
      try {
        await editDomain({
          environmentId: domain.environment_id,
          domainName: domain.domain,
          payload: {
            ...payload,
            services: [
              ...keptServices.map(({ id, type }) => ({ id, type })),
              ...addedRoutes.map(({ service: { id, type } }) => ({ id, type })),
            ],
          },
          redeploy,
        })
        onClose()
      } catch (error) {
        // Nothing was changed: show why and keep the modal open.
        const problem = getCustomDomainProblem(error)
        if (problem?.errors?.length) setConflicts(problem.errors)
        else
          setSaveError(
            problem?.detail || (error as { message?: string }).message || 'Unable to save the domain. Try again.'
          )
      } finally {
        setModalDismissible(true)
      }
    })()

  if (migrating) {
    return (
      <OrganizationDomainRoutingMigration
        project={domain.project}
        environment={domain.environment}
        onCancel={() => setMigrating(false)}
        onMigrated={() => {
          clearErrors()
          setMigrating(false)
        }}
      />
    )
  }

  if (addingRoute) {
    return (
      <OrganizationDomainRouteForm
        title="Add route"
        submitLabel="Add route"
        lockedTo={lockedTo}
        // Checked together with the services Save would send. Removed ones stay out of the picker: their removal can be undone.
        otherRoutes={[...keptServices.map((service) => ({ ...lockedTo, service, port: null })), ...addedRoutes]}
        hiddenServiceIds={removedServiceIds}
        domain={getValues()}
        originalDomain={domain.domain}
        onCancel={() => setAddingRoute(false)}
        onSubmit={(route) => {
          setAddedRoutes((current) => [...current, route])
          clearErrors()
          setAddingRoute(false)
        }}
      />
    )
  }

  const unmatchedConflicts = conflicts.filter(
    ({ service_id }) =>
      !services.some(({ id }) => id === service_id) && !addedRoutes.some(({ service }) => service.id === service_id)
  )

  return (
    <div className="flex flex-col gap-6 p-6">
      <Heading level={2} weight="bold" className="text-2xl">
        Edit custom domain
      </Heading>
      <Section className="gap-3">
        <Heading level={3} className="text-neutral-subtle">
          Domain configuration
        </Heading>
        <Controller
          name="domain"
          control={control}
          rules={{ required: 'Please enter a domain', validate: validateCustomDomain }}
          render={({ field, fieldState: { error } }) => (
            <InputText
              name={field.name}
              value={field.value}
              onChange={(event) => {
                clearErrors()
                field.onChange(event)
              }}
              label="Domain"
              error={error?.message}
            />
          )}
        />
        <OrganizationDomainCnameRecords
          domain={watchDomain}
          target={cnameTarget}
          loading={cnameTargetLoading}
          unavailableMessage={
            cnameTargetFailed
              ? 'The CNAME target could not be loaded.'
              : "Available after the environment's first deployment"
          }
          onRetry={cnameTargetFailed ? () => refetchCnameTarget() : undefined}
        />
        <Controller
          name="use_cdn"
          control={control}
          render={({ field }) => (
            <InputToggle
              className="py-1"
              small
              title="Domain behind a CDN or DNS proxy"
              value={field.value}
              onChange={(value) => {
                if (value) setValue('generate_certificate', false, { shouldDirty: true })
                field.onChange(value)
              }}
            />
          )}
        />
        <Controller
          name="generate_certificate"
          control={control}
          render={({ field }) => (
            <InputToggle
              className="py-1"
              small
              title="Generate certificate"
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
      </Section>
      <Section className="gap-3">
        <div className="flex min-h-7 items-center justify-between">
          <Heading level={3} className="text-neutral-subtle">
            Routes
          </Heading>
          {canAddRoute ? (
            <Tooltip
              content="A domain serves at most 50 services. Remove one to add another."
              disabled={!atServiceLimit}
            >
              <span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  color="neutral"
                  disabled={isSaving || atServiceLimit}
                  onClick={() => setAddingRoute(true)}
                >
                  <Icon iconName="circle-plus" iconStyle="regular" />
                  Add route
                </Button>
              </span>
            </Tooltip>
          ) : null}
        </div>
        <ul className="overflow-hidden rounded-lg border border-neutral bg-surface-neutral-subtle">
          {serviceRoutes.map(({ service, routes }) => {
            const removable = services.some(({ id }) => id === service.id)
            const removed = removedServiceIds.includes(service.id)
            // On an environment that serves one service per domain, a replacement must go before the original comes back.
            const restoreBlocked = removed && ((canShare !== true && servedCount > 0) || atServiceLimit)
            return (
              <OrganizationDomainRouteItem
                key={service.id}
                paths={routes.map(({ path }) => path)}
                service={`${domain.project.name}/${domain.environment.name}/${service.name}`}
                ports={routes.map(({ port }) => port?.internal_port ?? null)}
                removed={removed}
                error={conflicts
                  .filter(({ service_id }) => service_id === service.id)
                  .map(({ message }) => message)
                  .join(' ')}
                actions={
                  removable ? (
                    <Tooltip
                      content={
                        restoreBlocked
                          ? atServiceLimit
                            ? 'A domain serves at most 50 services. Remove one to keep this one.'
                            : canShare === undefined
                              ? 'Available once the routing options of the environment are loaded.'
                              : 'Remove the added service first: this environment serves one service per domain.'
                          : removed
                            ? 'Keep domain on service'
                            : 'Remove domain from service'
                      }
                    >
                      {/* A disabled button gets no pointer events: the wrapper keeps the tooltip. */}
                      <span>
                        <Button
                          type="button"
                          aria-label={removed ? `Keep domain on ${service.name}` : `Remove domain from ${service.name}`}
                          iconOnly
                          variant="outline"
                          color="neutral"
                          size="xs"
                          disabled={isSaving || restoreBlocked}
                          onClick={() => {
                            clearErrors()
                            setRemovedServiceIds((ids) =>
                              removed ? ids.filter((id) => id !== service.id) : [...ids, service.id]
                            )
                          }}
                        >
                          <Icon iconName={removed ? 'arrow-rotate-left' : 'trash-can'} iconStyle="regular" />
                        </Button>
                      </span>
                    </Tooltip>
                  ) : null
                }
              />
            )
          })}
          {addedRoutes.map((route) => (
            <OrganizationDomainRouteItem
              key={route.service.id}
              paths={['/']}
              service={routeLabel(route)}
              ports={[route.port]}
              error={conflicts
                .filter(({ service_id }) => service_id === route.service.id)
                .map(({ message }) => message)
                .join(' ')}
              actions={
                <Tooltip content="Remove route">
                  <Button
                    type="button"
                    aria-label={`Remove route / of ${route.service.name}`}
                    iconOnly
                    variant="outline"
                    color="neutral"
                    size="xs"
                    disabled={isSaving}
                    onClick={() => {
                      clearErrors()
                      setAddedRoutes((current) => current.filter(({ service }) => service.id !== route.service.id))
                    }}
                  >
                    <Icon iconName="trash-can" iconStyle="regular" />
                  </Button>
                </Tooltip>
              }
            />
          ))}
        </ul>
        {canShare === undefined && canShareFailed ? (
          <div className="flex items-center justify-between gap-3">
            <p role="alert" className="text-xs text-negative">
              The routing options of the environment could not be loaded.
            </p>
            <Button
              type="button"
              variant="outline"
              color="neutral"
              size="xs"
              disabled={canShareFetching}
              loading={canShareFetching}
              onClick={() => refetchCanShare()}
            >
              Retry
            </Button>
          </div>
        ) : null}
        {showMigrationCallout ? (
          <OrganizationDomainRoutingMigrationCallout
            environmentId={domain.environment_id}
            disabled={isSaving}
            onReview={() => setMigrating(true)}
            onContactSupport={onClose}
          />
        ) : null}
        {services.length > 0 && removedServiceIds.length === services.length && addedRoutes.length === 0 ? (
          <p className="text-xs text-warning">Saving removes this domain from every service.</p>
        ) : null}
        {[...unmatchedConflicts.map(({ message }) => message), ...(saveError ? [saveError] : [])].map((message) => (
          <p key={message} role="alert" className="text-xs text-negative">
            {message}
          </p>
        ))}
      </Section>
      <div className="flex justify-end gap-3">
        <Button
          type="button"
          variant="outline"
          color="neutral"
          size="md"
          disabled={!isDirty || !canSave}
          loading={isSaving && variables?.redeploy === false}
          onClick={() => save(false)}
        >
          Save
        </Button>
        <Button
          type="button"
          size="md"
          disabled={!canSave}
          loading={isSaving && variables?.redeploy === true}
          onClick={() => save(true)}
        >
          Save and redeploy
        </Button>
      </div>
    </div>
  )
}

export default OrganizationDomainEditModal
