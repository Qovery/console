import { useQuery } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { type EnvironmentCustomDomainRequest } from 'qovery-typescript-axios'
import { type SyntheticEvent, useState } from 'react'
import { mutations } from '@qovery/domains/custom-domains/data-access'
import { useLinks } from '@qovery/domains/services/feature'
import { Button, Heading, InputSelect } from '@qovery/shared/ui'
import { queries } from '@qovery/state/util-queries'
import { validateCustomDomain } from '../utils/validate-custom-domain'

// The selects render their menus outside the modal, and the modal cancels wheel and touch moves that reach the document
// from outside itself. React events of a portalled menu still bubble through its React parents: stop those here.
const keepPortalledMenuScroll = (event: SyntheticEvent) => {
  if (!event.currentTarget.contains(event.target as Node)) event.stopPropagation()
}

type RouteServiceType = 'APPLICATION' | 'CONTAINER' | 'HELM'
const ROUTE_SERVICE_TYPES: string[] = ['APPLICATION', 'CONTAINER', 'HELM']

export interface NewDomainRoute {
  project: { id: string; name: string }
  environment: { id: string; name: string }
  service: { id: string; name: string; type: RouteServiceType }
  port: number | null
}

export type DomainFormValues = Pick<EnvironmentCustomDomainRequest, 'domain' | 'use_cdn' | 'generate_certificate'>

export const routeLabel = ({ project, environment, service }: NewDomainRoute) =>
  `${project.name}/${environment.name}/${service.name}`

interface RouteFormProps {
  title: string
  submitLabel: string
  initialRoute?: NewDomainRoute
  // Every route of a domain belongs to one environment: later routes are locked to it.
  lockedTo?: Pick<NewDomainRoute, 'project' | 'environment'>
  otherRoutes: NewDomainRoute[]
  // Services left out of the picker without being part of the domain, such as ones being removed from it.
  hiddenServiceIds?: string[]
  domain: DomainFormValues
  // The current name of an edited domain: the pre-check ignores the routes it already has.
  originalDomain?: string
  onCancel: () => void
  onSubmit: (route: NewDomainRoute) => void
}

export function OrganizationDomainRouteForm({
  title,
  submitLabel,
  initialRoute,
  lockedTo,
  otherRoutes,
  hiddenServiceIds = [],
  domain,
  originalDomain,
  onCancel,
  onSubmit,
}: RouteFormProps) {
  const { organizationId = '' } = useParams({ strict: false })
  const [projectId, setProjectId] = useState(lockedTo?.project.id ?? initialRoute?.project.id ?? '')
  const [environmentId, setEnvironmentId] = useState(lockedTo?.environment.id ?? initialRoute?.environment.id ?? '')
  const [serviceId, setServiceId] = useState(initialRoute?.service.id ?? '')
  const [conflict, setConflict] = useState<string>()
  const [validating, setValidating] = useState(false)
  const { data: projects = [] } = useQuery(queries.projects.list({ organizationId }))
  const { data: environments = [] } = useQuery({
    ...queries.environments.list({ projectId }),
    enabled: Boolean(projectId),
  })
  const { data: services = [] } = useQuery({ ...queries.services.list(environmentId), enabled: Boolean(environmentId) })
  const availableServices = services.filter(
    ({ id, serviceType }) =>
      ROUTE_SERVICE_TYPES.includes(serviceType) &&
      !otherRoutes.some((route) => route.service.id === id) &&
      !hiddenServiceIds.includes(id)
  )
  const service = availableServices.find(({ id }) => id === serviceId)
  const {
    data: links = [],
    isLoading: linksLoading,
    isFetching: linksFetching,
    isError: linksFailed,
    refetch: refetchLinks,
  } = useLinks({
    serviceId,
    serviceType: service?.serviceType,
  })
  const port = (links.find(({ is_default }) => is_default) ?? links[0])?.internal_port ?? null
  // A failed request says nothing about the ports of the service.
  const noPublicPort = Boolean(service) && !linksLoading && !linksFailed && !links.length
  // A locked route already knows its project and environment: it does not wait for their lists.
  const project = projects.find(({ id }) => id === projectId) ?? lockedTo?.project
  const environment = environments.find(({ id }) => id === environmentId) ?? lockedTo?.environment

  const submit = async () => {
    if (!service || !project || !environment) return
    const route: NewDomainRoute = {
      project: { id: project.id, name: project.name },
      environment: { id: environment.id, name: environment.name },
      service: { id: service.id, name: service.name, type: service.serviceType as RouteServiceType },
      port,
    }
    // Check the route against existing domains before adding it, when there is a valid domain to check.
    if (validateCustomDomain(domain.domain) === true) {
      setValidating(true)
      try {
        const errors = await mutations.validateEnvironmentCustomDomain({
          environmentId: environment.id,
          payload: {
            ...domain,
            original_domain: originalDomain,
            services: [...otherRoutes, route].map(({ service }) => ({ id: service.id, type: service.type })),
          },
        })
        const serviceConflict = errors.find((error) => error.service_id === service.id)
        if (serviceConflict) {
          setConflict(serviceConflict.message)
          return
        }
      } catch {
        // The creation runs the same checks; do not block on a failed pre-check.
      } finally {
        setValidating(false)
      }
    }
    onSubmit(route)
  }

  return (
    <div className="flex flex-col gap-6 p-6" onWheel={keepPortalledMenuScroll} onTouchMove={keepPortalledMenuScroll}>
      <Heading level={2} weight="bold" className="text-2xl">
        {title}
      </Heading>
      <div className="flex flex-col gap-3">
        <InputSelect
          label="Project"
          // Render the menu outside the modal so it is not clipped by it.
          portal
          value={projectId}
          disabled={Boolean(lockedTo) || validating}
          options={projects.map(({ id, name }) => ({ label: name, value: id }))}
          onChange={(value) => {
            setProjectId(String(value))
            setEnvironmentId('')
            setServiceId('')
            setConflict(undefined)
          }}
        />
        <InputSelect
          label="Environment"
          portal
          value={environmentId}
          disabled={!projectId || Boolean(lockedTo) || validating}
          options={environments.map(({ id, name }) => ({ label: name, value: id }))}
          onChange={(value) => {
            setEnvironmentId(String(value))
            setServiceId('')
            setConflict(undefined)
          }}
        />
        <InputSelect
          label="Service"
          portal
          value={serviceId}
          disabled={!environmentId || validating}
          options={availableServices.map(({ id, name }) => ({ label: name, value: id }))}
          error={
            conflict ?? (noPublicPort ? 'Configure a public port on this service before adding a domain.' : undefined)
          }
          onChange={(value) => {
            setServiceId(String(value))
            setConflict(undefined)
          }}
        />
        {service && linksFailed ? (
          <div className="flex items-center justify-between gap-3">
            <p role="alert" className="text-xs text-negative">
              The ports of this service could not be loaded.
            </p>
            <Button
              type="button"
              variant="outline"
              color="neutral"
              size="xs"
              disabled={linksFetching}
              loading={linksFetching}
              onClick={() => refetchLinks()}
            >
              Retry
            </Button>
          </div>
        ) : service && port !== null ? (
          <p className="text-xs text-neutral-subtle">
            Requests to / go to port {port} of {service.name}.
          </p>
        ) : null}
      </div>
      {/* Frozen while the route is checked: the check adds the route it started with when it ends. */}
      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" color="neutral" size="md" disabled={validating} onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="button"
          size="md"
          // `loading` only blocks the pointer: keyboard activation must be disabled too.
          // A refetch may drop the public port: wait for it rather than submit the cached one.
          disabled={
            !service || linksLoading || linksFetching || linksFailed || noPublicPort || Boolean(conflict) || validating
          }
          loading={validating}
          onClick={submit}
        >
          {submitLabel}
        </Button>
      </div>
    </div>
  )
}

export default OrganizationDomainRouteForm
