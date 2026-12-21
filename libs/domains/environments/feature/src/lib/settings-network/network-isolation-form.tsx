import { useQueryClient } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import clsx from 'clsx'
import { type Environment } from 'qovery-typescript-axios'
import { useState } from 'react'
import { Controller, FormProvider, useFieldArray, useForm, useFormContext } from 'react-hook-form'
import { type AnyService, isArgoCd } from '@qovery/domains/services/data-access'
import { ServiceAvatar } from '@qovery/domains/services/feature'
import {
  BlockContent,
  Button,
  Callout,
  EmptyState,
  Icon,
  InputSelectSmall,
  InputTextSmall,
  InputToggle,
  STICKY_FORM_ACTIONS_CLASS_NAME,
  toastError,
  useModalConfirmation,
} from '@qovery/shared/ui'
import { twMerge } from '@qovery/shared/util-js'
import { queries } from '@qovery/state/util-queries'
import { useEditEnvironment } from '../hooks/use-edit-environment/use-edit-environment'
import {
  MAX_OPEN_PORTS,
  type NetworkIsolationFormValues,
  buildNetworkIsolationEditPayload,
  isDuplicateOpenPort,
  isTurningIsolationOff,
  isValidPort,
  toNetworkIsolationFormValues,
} from './network-isolation-form-values'

const PROTOCOL_ITEMS = [
  { label: 'TCP', value: 'TCP' },
  { label: 'UDP', value: 'UDP' },
]

const OPEN_PORT_ROW_CLASS_NAME =
  'grid grid-cols-[minmax(0,1fr)_6rem_2rem] items-center gap-2 md:grid-cols-[minmax(0,1fr)_7rem_6rem_2rem] md:gap-y-0'

const STAYS_REACHABLE = [
  "This environment's own services",
  "Qovery's gateway and metrics",
  "The cluster's allowed namespaces and IP ranges",
  "The services' public ports: HTTP and gRPC through the gateway, public TCP and UDP ports directly",
  'The open ports listed below',
]

function OpenPortsEditor({ services }: { services: AnyService[] }) {
  const { control, getValues, trigger, watch } = useFormContext<NetworkIsolationFormValues>()
  const { fields, append, remove } = useFieldArray({ control, name: 'openPorts' })
  const openPorts = watch('openPorts')

  const selectableServices = services.filter((service) => !isArgoCd(service))
  const serviceItems = [
    { label: 'Select a service', value: '' },
    ...selectableServices.map(({ id, name }) => ({ label: name, value: id })),
  ]
  const findService = (serviceId: string) => selectableServices.find(({ id }) => id === serviceId)
  const isAtLimit = fields.length >= MAX_OPEN_PORTS
  const addButton = (
    <Button
      type="button"
      variant="outline"
      color="neutral"
      size="md"
      disabled={isAtLimit}
      onClick={() => append({ service_id: '', port: '', protocol: 'TCP' })}
    >
      <Icon iconName="plus" iconStyle="regular" />
      Add port
    </Button>
  )

  const revalidatePorts = () => {
    const names = getValues('openPorts').flatMap(({ port }, index) =>
      port ? [`openPorts.${index}.port` as const] : []
    )
    if (names.length > 0) trigger(names)
  }

  return (
    <div className="flex flex-col gap-4 text-sm">
      <p className="text-neutral-subtle">
        Ports of this environment's services that accept connections from outside the environment while it is isolated
        (at most 10). Public TCP and UDP ports are already open: list only ports that must accept connections without
        being public, such as an admission webhook's container port.
      </p>
      <Callout.Root color="neutral">
        <Callout.Icon>
          <Icon iconName="circle-info" iconStyle="regular" />
        </Callout.Icon>
        <Callout.Text>
          <Callout.TextDescription>
            An open port lets in connections to one container port of one service, not to the rest of the environment.
            It accepts connections from every pod of the cluster and from any address that can reach the service's pods,
            not only from the caller you have in mind. Use TLS and check the caller on that port. For an agent that runs
            on the cluster, such as monitoring, ask a cluster admin to allow its namespace instead.
          </Callout.TextDescription>
        </Callout.Text>
      </Callout.Root>
      <ul className="flex list-disc flex-col gap-1 pl-5 text-neutral-subtle">
        <li>
          A service whose public and open ports add up to more than 24 port and protocol pairs fails its isolated
          deploy.
        </li>
        <li>
          Preview environments and clones copy the setting and the open ports when they are created. A later change here
          doesn't reach them.
        </li>
      </ul>
      {fields.length === 0 ? (
        <EmptyState
          size="sm"
          icon="plug"
          iconStyle="regular"
          title="No open ports"
          description="Add a port when a service must accept connections from outside the environment without being public."
        >
          {addButton}
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-2">
          <div className={twMerge(OPEN_PORT_ROW_CLASS_NAME, 'hidden font-medium text-neutral-subtle md:grid')}>
            <span>Service</span>
            <span>Container port</span>
            <span>Protocol</span>
          </div>
          <ul className="flex flex-col gap-3" aria-label="Open ports">
            {fields.map((field, index) => {
              const openPort = openPorts[index] ?? field
              const service = findService(openPort.service_id)
              const isServiceMissing = Boolean(openPort.service_id) && !service
              const serviceLabel = service?.name ?? (isServiceMissing ? 'Service not found' : 'no service')
              const removeLabel = openPort.port
                ? `Remove port ${openPort.port}/${openPort.protocol} of ${serviceLabel}`
                : 'Remove this port'

              return (
                <li key={field.id} className="flex flex-col gap-1">
                  <div className={OPEN_PORT_ROW_CLASS_NAME}>
                    <Controller
                      name={`openPorts.${index}.service_id`}
                      control={control}
                      rules={{ required: 'Select a service.' }}
                      render={({ field: serviceField, fieldState: { error } }) => (
                        <div className="col-span-3 flex min-w-0 items-center gap-2 md:col-span-1">
                          {service ? (
                            <ServiceAvatar
                              service={service}
                              size="custom"
                              className="h-5 w-5 shrink-0"
                              serviceAvatarRadius="sm"
                              radius="none"
                            />
                          ) : (
                            <span className="h-5 w-5 shrink-0" aria-hidden="true" />
                          )}
                          {isServiceMissing ? (
                            <span className="flex h-9 min-w-0 items-center truncate text-neutral-subtle">
                              Service not found
                            </span>
                          ) : (
                            <InputSelectSmall
                              className="min-w-0 flex-1"
                              name={serviceField.name}
                              ariaLabel="Service"
                              ariaInvalid={Boolean(error)}
                              items={serviceItems}
                              defaultValue={serviceField.value}
                              onChange={(value) => {
                                serviceField.onChange(value ?? '')
                                revalidatePorts()
                              }}
                            />
                          )}
                        </div>
                      )}
                    />
                    <Controller
                      name={`openPorts.${index}.port`}
                      control={control}
                      rules={{
                        validate: (value, values) => {
                          if (!isValidPort(value)) return 'Enter a port between 1 and 65535.'
                          if (isDuplicateOpenPort(values.openPorts, index))
                            return 'This port is already open for this service.'
                          return true
                        },
                      }}
                      render={({ field: portField, fieldState: { error } }) => (
                        <InputTextSmall
                          id={`open-port-${field.id}`}
                          name={portField.name}
                          label="Container port"
                          placeholder="Container port"
                          value={portField.value}
                          onChange={(event) => {
                            portField.onChange(event.currentTarget.value)
                            revalidatePorts()
                          }}
                          error={error?.message}
                          errorMessagePosition="none"
                          disabled={isServiceMissing}
                        />
                      )}
                    />
                    <Controller
                      name={`openPorts.${index}.protocol`}
                      control={control}
                      render={({ field: protocolField }) => (
                        <InputSelectSmall
                          name={protocolField.name}
                          ariaLabel="Protocol"
                          items={PROTOCOL_ITEMS}
                          defaultValue={protocolField.value}
                          onChange={(value) => {
                            protocolField.onChange(value)
                            revalidatePorts()
                          }}
                          disabled={isServiceMissing}
                        />
                      )}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      color="neutral"
                      size="md"
                      iconOnly
                      aria-label={removeLabel}
                      onClick={() => {
                        remove(index)
                        revalidatePorts()
                      }}
                    >
                      <Icon iconName="trash-can" iconStyle="regular" />
                    </Button>
                  </div>
                  <OpenPortRowMessage index={index} isServiceMissing={isServiceMissing} />
                </li>
              )
            })}
          </ul>
        </div>
      )}
      {fields.length > 0 && (
        <div className="flex items-center gap-3">
          {addButton}
          {isAtLimit && <span className="text-neutral-subtle">At most 10 open ports per environment.</span>}
        </div>
      )}
    </div>
  )
}

function OpenPortRowMessage({ index, isServiceMissing }: { index: number; isServiceMissing: boolean }) {
  const { getFieldState, formState } = useFormContext<NetworkIsolationFormValues>()
  const error =
    getFieldState(`openPorts.${index}.service_id`, formState).error ??
    getFieldState(`openPorts.${index}.port`, formState).error

  if (error?.message) {
    return <p className="text-xs font-medium text-negative">{error.message}</p>
  }
  if (isServiceMissing) {
    return <p className="text-xs font-medium text-warning">This service no longer exists. You can remove this port.</p>
  }
  return null
}

export interface NetworkIsolationFormProps {
  environment: Environment
  services: AnyService[]
}

export function NetworkIsolationForm({ environment, services }: NetworkIsolationFormProps) {
  const { environmentId = '' } = useParams({ strict: false })
  const queryClient = useQueryClient()
  const { openModalConfirmation } = useModalConfirmation()
  const { mutateAsync: editEnvironment } = useEditEnvironment()
  const [loaded, setLoaded] = useState(() => toNetworkIsolationFormValues(environment))
  const [isSaving, setIsSaving] = useState(false)
  const methods = useForm<NetworkIsolationFormValues>({ mode: 'onChange', defaultValues: loaded })
  const isolated = methods.watch('isolated')

  const isToggleBlockedByArgoCd = !loaded.isolated && services.some(isArgoCd)

  const save = async (draft: NetworkIsolationFormValues) => {
    setIsSaving(true)
    try {
      let current: Environment
      try {
        current = await queryClient.fetchQuery({
          ...queries.environments.details({ environmentId }),
          staleTime: 0,
        })
      } catch (error) {
        toastError(error as Error, "Couldn't read the environment", 'Your changes were not saved. Try again.')
        throw error
      }
      const updated = await editEnvironment({
        environmentId,
        payload: buildNetworkIsolationEditPayload({ current, loaded, draft }),
      })
      const saved = toNetworkIsolationFormValues(updated)
      setLoaded(saved)
      methods.reset(saved)
    } finally {
      setIsSaving(false)
    }
  }

  const onSubmit = methods.handleSubmit(async (draft) => {
    if (isTurningIsolationOff(loaded, draft)) {
      openModalConfirmation({
        title: 'Turn off network isolation',
        description: (
          <>
            From the next deploy or restart, services in other environments can open connections to this environment
            again. The open ports list is kept but unused. To confirm, type "turn off".
          </>
        ),
        confirmationMethod: 'action',
        confirmationAction: 'turn off',
        action: () => save(draft),
      })
      return
    }
    try {
      await save(draft)
    } catch {
      // The toast says why; the draft stays for another try
    }
  })

  return (
    <FormProvider {...methods}>
      <form onSubmit={onSubmit}>
        <BlockContent title="Isolation">
          <div className="flex flex-col gap-4 text-sm">
            <Controller
              name="isolated"
              control={methods.control}
              render={({ field }) => (
                <InputToggle
                  dataTestId="toggle-isolated"
                  value={field.value}
                  onChange={field.onChange}
                  title="Isolate this environment"
                  description="Blocks new connections from other environments on this cluster. This environment's services, Qovery's components and the cluster's allowed namespaces and IP ranges can still connect, and public ports stay reachable. Outgoing connections aren't affected. Takes effect at the next deploy or restart."
                  disabled={isToggleBlockedByArgoCd}
                  align="top"
                  small
                />
              )}
            />
            {isToggleBlockedByArgoCd && (
              <Callout.Root color="neutral">
                <Callout.Icon>
                  <Icon iconName="circle-info" iconStyle="regular" />
                </Callout.Icon>
                <Callout.Text>
                  Not available: this environment has apps imported from ArgoCD, whose workloads can run outside its
                  namespace, where isolation doesn't reach.
                </Callout.Text>
              </Callout.Root>
            )}
            <div className="flex flex-col gap-1 text-neutral-subtle">
              <p>While isolated, these can still open connections to this environment's services:</p>
              <ul className="list-disc pl-5" aria-label="Still reachable while isolated">
                {STAYS_REACHABLE.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            {!isolated && loaded.openPorts.length > 0 && (
              <p className="text-neutral">
                {loaded.openPorts.length} open port(s) are kept and apply again when isolation is turned on.
              </p>
            )}
          </div>
        </BlockContent>
        {isolated && (
          <BlockContent title="Open ports">
            <OpenPortsEditor services={services} />
          </BlockContent>
        )}
        <div className={clsx('flex justify-end', STICKY_FORM_ACTIONS_CLASS_NAME)}>
          <Button type="submit" size="lg" loading={isSaving}>
            Save
          </Button>
        </div>
      </form>
    </FormProvider>
  )
}
