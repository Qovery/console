import { useQuery } from '@tanstack/react-query'
import { type CustomDomainErrorResponse } from 'qovery-typescript-axios'
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { match } from 'ts-pattern'
import { useCreateEnvironmentCustomDomain } from '@qovery/domains/custom-domains/feature'
import { Button, Heading, Icon, InputText, InputToggle, Section, Tooltip, useModal } from '@qovery/shared/ui'
import { queries } from '@qovery/state/util-queries'
import { getCustomDomainProblem } from '../utils/get-custom-domain-problem'
import { validateCustomDomain } from '../utils/validate-custom-domain'
import { OrganizationDomainCnameRecords } from './organization-domain-cname-records'
import {
  type DomainFormValues,
  type NewDomainRoute,
  OrganizationDomainRouteForm,
  routeLabel,
} from './organization-domain-route-form'
import { OrganizationDomainRouteItem } from './organization-domain-route-item'
import {
  OrganizationDomainRoutingMigration,
  OrganizationDomainRoutingMigrationCallout,
} from './organization-domain-routing-migration'

export interface OrganizationDomainCreateModalProps {
  onClose: () => void
}

export function OrganizationDomainCreateModal({ onClose }: OrganizationDomainCreateModalProps) {
  const { enableAlertClickOutside, setModalDismissible } = useModal()
  const [routes, setRoutes] = useState<NewDomainRoute[]>([])
  // `undefined`: domain view. A number: the route being edited. `null`: a new route.
  const [editedRoute, setEditedRoute] = useState<number | null>()
  const [migrating, setMigrating] = useState(false)
  const [conflicts, setConflicts] = useState<CustomDomainErrorResponse[]>([])
  const [createError, setCreateError] = useState<string>()
  // Any change to the domain or its routes starts a new attempt: the errors of the previous one no longer apply.
  const clearErrors = () => {
    setConflicts([])
    setCreateError(undefined)
  }
  const { control, formState, handleSubmit, setValue, watch, getValues } = useForm<DomainFormValues>({
    defaultValues: { domain: '', use_cdn: false, generate_certificate: true },
    // Do not flag a domain while it is first typed; recheck it on every change once it has been left.
    mode: 'onTouched',
  })
  const lockedTo = routes[0] ? { project: routes[0].project, environment: routes[0].environment } : undefined
  const environmentId = lockedTo?.environment.id ?? ''
  const {
    data: cnameTarget,
    isLoading: cnameTargetLoading,
    isError: cnameTargetFailed,
    refetch: refetchCnameTarget,
  } = useQuery({
    ...queries.customDomains.environmentCnameTarget({ environmentId }),
    enabled: Boolean(environmentId),
  })
  const cnameUnavailableMessage = match({ environmentId, cnameTargetFailed })
    .with({ environmentId: '' }, () => 'Add a route to get the target')
    .with({ cnameTargetFailed: true }, () => 'The CNAME target could not be loaded.')
    .otherwise(() => "Available after the environment's first deployment")
  const { data: canShare = true } = useQuery({
    ...queries.environments.list({ projectId: lockedTo?.project.id ?? '' }),
    enabled: Boolean(lockedTo),
    select: (environments) =>
      environments?.find(({ id }) => id === environmentId)?.routing_capabilities?.can_share ?? true,
  })
  const { mutateAsync: createDomain, isLoading: isCreating } = useCreateEnvironmentCustomDomain()
  const isDirty = formState.isDirty || routes.length > 0

  useEffect(() => {
    enableAlertClickOutside(isDirty)
  }, [isDirty, enableAlertClickOutside])

  const domain = watch('domain')
  const canAddRoute = !lockedTo || canShare
  const addRouteButton = (variant: 'outline' | 'solid') => (
    <Button
      type="button"
      size="sm"
      variant={variant}
      color="neutral"
      disabled={isCreating}
      onClick={() => setEditedRoute(null)}
    >
      <Icon iconName="circle-plus" iconStyle="regular" />
      Add route
    </Button>
  )

  const create = handleSubmit(async (values) => {
    clearErrors()
    // The modal must stay open to show the result of the request.
    setModalDismissible(false)
    try {
      await createDomain({
        environmentId,
        payload: { ...values, services: routes.map(({ service }) => ({ id: service.id, type: service.type })) },
      })
      onClose()
    } catch (error) {
      const problem = getCustomDomainProblem(error)
      if (problem?.errors?.length) setConflicts(problem.errors)
      else
        setCreateError(
          problem?.detail || (error as { message?: string }).message || 'Unable to create the domain. Try again.'
        )
    } finally {
      setModalDismissible(true)
    }
  })

  if (migrating && lockedTo) {
    return (
      <OrganizationDomainRoutingMigration
        project={lockedTo.project}
        environment={lockedTo.environment}
        onCancel={() => setMigrating(false)}
        onMigrated={() => {
          clearErrors()
          setMigrating(false)
        }}
      />
    )
  }

  if (editedRoute !== undefined) {
    const otherRoutes = routes.filter((_, index) => index !== editedRoute)
    return (
      <OrganizationDomainRouteForm
        title={editedRoute === null ? 'Add route' : 'Edit route'}
        submitLabel={editedRoute === null ? 'Add route' : 'Save route'}
        initialRoute={editedRoute === null ? undefined : routes[editedRoute]}
        // Editing the only route may move the domain to another environment.
        lockedTo={
          otherRoutes.length ? { project: otherRoutes[0].project, environment: otherRoutes[0].environment } : undefined
        }
        otherRoutes={otherRoutes}
        domain={getValues()}
        onCancel={() => setEditedRoute(undefined)}
        onSubmit={(route) => {
          setRoutes((current) =>
            editedRoute === null
              ? [...current, route]
              : current.map((item, index) => (index === editedRoute ? route : item))
          )
          clearErrors()
          setEditedRoute(undefined)
        }}
      />
    )
  }

  const unmatchedConflicts = conflicts.filter(
    ({ service_id }) => !routes.some(({ service }) => service.id === service_id)
  )

  return (
    <div className="flex flex-col gap-6 p-6">
      <Heading level={2} weight="bold" className="text-2xl">
        Add custom domain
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
              onBlur={field.onBlur}
              label="Domain"
              error={error?.message}
              autoFocus
            />
          )}
        />
        <OrganizationDomainCnameRecords
          domain={domain}
          target={cnameTarget}
          loading={Boolean(environmentId) && cnameTargetLoading}
          unavailableMessage={cnameUnavailableMessage}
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
          {routes.length && canAddRoute ? addRouteButton('outline') : null}
        </div>
        {routes.length ? (
          <ul className="overflow-hidden rounded-lg border border-neutral bg-surface-neutral-subtle">
            {routes.map((route, index) => (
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
                  <>
                    <Tooltip content="Edit route">
                      <Button
                        type="button"
                        aria-label={`Edit route / of ${route.service.name}`}
                        iconOnly
                        variant="outline"
                        color="neutral"
                        size="xs"
                        disabled={isCreating}
                        onClick={() => setEditedRoute(index)}
                      >
                        <Icon iconName="pencil" />
                      </Button>
                    </Tooltip>
                    <Tooltip content="Remove route">
                      <Button
                        type="button"
                        aria-label={`Remove route / of ${route.service.name}`}
                        iconOnly
                        variant="outline"
                        color="neutral"
                        size="xs"
                        disabled={isCreating}
                        onClick={() => {
                          setRoutes((current) => current.filter((_, routeIndex) => routeIndex !== index))
                          clearErrors()
                        }}
                      >
                        <Icon iconName="trash-can" iconStyle="regular" />
                      </Button>
                    </Tooltip>
                  </>
                }
              />
            ))}
          </ul>
        ) : (
          <div className="flex items-center gap-4 rounded-lg border border-neutral bg-surface-neutral-subtle p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-dashed border-neutral text-neutral-subtle">
              <Icon iconName="globe" iconStyle="regular" />
            </span>
            <p className="flex-1 text-sm font-medium text-neutral-subtle">No route added</p>
            {addRouteButton('solid')}
          </div>
        )}
        {canAddRoute ? null : (
          <OrganizationDomainRoutingMigrationCallout
            environmentId={environmentId}
            disabled={isCreating}
            onReview={() => setMigrating(true)}
            onContactSupport={onClose}
          />
        )}
        {[...unmatchedConflicts.map(({ message }) => message), ...(createError ? [createError] : [])].map((message) => (
          <p key={message} role="alert" className="text-xs text-negative">
            {message}
          </p>
        ))}
      </Section>
      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" color="neutral" size="md" disabled={isCreating} onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="button"
          size="md"
          // `loading` only blocks the pointer: keyboard activation must be disabled too.
          disabled={!formState.isValid || !routes.length || conflicts.length > 0 || isCreating}
          loading={isCreating}
          onClick={create}
        >
          Create
        </Button>
      </div>
    </div>
  )
}

export default OrganizationDomainCreateModal
