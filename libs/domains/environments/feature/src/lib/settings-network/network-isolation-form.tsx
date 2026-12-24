import { useQueryClient } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import clsx from 'clsx'
import { type Environment } from 'qovery-typescript-axios'
import { useState } from 'react'
import { Controller, FormProvider, useFieldArray, useForm, useFormContext } from 'react-hook-form'
import { match } from 'ts-pattern'
import { readAllowedTrafficSources } from '@qovery/domains/environments/data-access'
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
  toast,
  toastError,
  useModalConfirmation,
} from '@qovery/shared/ui'
import { twMerge } from '@qovery/shared/util-js'
import { queries } from '@qovery/state/util-queries'
import { useAllowedTrafficSources } from '../hooks/use-allowed-traffic-sources/use-allowed-traffic-sources'
import { useEditAllowedTrafficSources } from '../hooks/use-edit-allowed-traffic-sources/use-edit-allowed-traffic-sources'
import { useEditEnvironment } from '../hooks/use-edit-environment/use-edit-environment'
import {
  SOURCES_SAVE_UNCONFIRMED_DESCRIPTION,
  SOURCES_SAVE_UNCONFIRMED_TITLE,
  UNSAVED_LISTS_DISCARDED,
  getKeptListsLine,
} from './allowed-traffic-sources-copy'
import {
  AllowedTrafficSourcesEditor,
  type AllowedTrafficSourcesRefusal,
  toAllowedTrafficSourcesRefusal,
} from './allowed-traffic-sources-editor'
import {
  type AllowedTrafficSourcesDraft,
  EMPTY_SOURCES_DRAFT,
  MAX_OPEN_PORTS,
  NETWORK_ISOLATION_SUPPORTED_CLUSTERS,
  type NetworkIsolationFormValues,
  areSameOpenPorts,
  buildAllowedTrafficSourcesPayload,
  buildNetworkIsolationEditPayload,
  hasNetworkIsolationEditChanges,
  isDuplicateOpenPort,
  isSourcesDraftDirty,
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

const TURN_ON_BLOCKED_REASON_ID = 'network-isolation-turn-on-blocked-reason'

function OpenPortsEditor({ services, isLocked }: { services: AnyService[]; isLocked: boolean }) {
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
        Private container ports that stay reachable while the environment is isolated, such as an admission webhook
        port. Public ports are already open.
      </p>
      <Callout.Root color="sky">
        <Callout.Icon>
          <Icon iconName="circle-info" iconStyle="regular" />
        </Callout.Icon>
        <Callout.Text>
          <Callout.TextHeading>
            An open port accepts connections from any address that can reach the service's pods
          </Callout.TextHeading>
          <Callout.TextDescription>
            That includes every pod of the cluster. Protect it with TLS and authentication.
          </Callout.TextDescription>
        </Callout.Text>
      </Callout.Root>
      {fields.length === 0 ? (
        <EmptyState
          size="sm"
          icon="plug"
          iconStyle="regular"
          title="No open ports"
          description="Add a port that other workloads must reach."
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
                              ariaDescribedBy={error ? serviceErrorId(field.id) : undefined}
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
                          ref={(input) => describePortInput(input, error ? portErrorId(field.id) : undefined)}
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
                          disabled={isServiceMissing || isLocked}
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
                  <OpenPortRowMessage rowId={field.id} index={index} isServiceMissing={isServiceMissing} />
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

const serviceErrorId = (rowId: string) => `open-port-${rowId}-service-error`
const portErrorId = (rowId: string) => `open-port-${rowId}-port-error`

// InputTextSmall takes no aria props, so they go on its native input
function describePortInput(input: HTMLInputElement | null, errorId: string | undefined) {
  if (!input) return
  if (errorId) {
    input.setAttribute('aria-invalid', 'true')
    input.setAttribute('aria-describedby', errorId)
  } else {
    input.removeAttribute('aria-invalid')
    input.removeAttribute('aria-describedby')
  }
}

function OpenPortRowMessage({
  rowId,
  index,
  isServiceMissing,
}: {
  rowId: string
  index: number
  isServiceMissing: boolean
}) {
  const { getFieldState, formState } = useFormContext<NetworkIsolationFormValues>()
  const serviceError = getFieldState(`openPorts.${index}.service_id`, formState).error?.message
  const portError = getFieldState(`openPorts.${index}.port`, formState).error?.message

  if (serviceError || portError) {
    return (
      <>
        {serviceError && (
          <p id={serviceErrorId(rowId)} className="text-xs font-medium text-negative">
            {serviceError}
          </p>
        )}
        {portError && (
          <p id={portErrorId(rowId)} className="text-xs font-medium text-negative">
            {portError}
          </p>
        )}
      </>
    )
  }
  if (isServiceMissing) {
    return <p className="text-xs font-medium text-warning">This service no longer exists. You can remove this port.</p>
  }
  return null
}

export type NetworkIsolationClusterSupport = 'SUPPORTED' | 'UNSUPPORTED' | 'UNKNOWN'

export interface NetworkIsolationFormProps {
  environment: Environment
  services: AnyService[]
  clusterSupport: NetworkIsolationClusterSupport
  isServicesRefreshFailed: boolean
}

export function NetworkIsolationForm({
  environment,
  services,
  clusterSupport,
  isServicesRefreshFailed,
}: NetworkIsolationFormProps) {
  const { environmentId = '' } = useParams({ strict: false })
  const queryClient = useQueryClient()
  const { openModalConfirmation } = useModalConfirmation()
  const { mutateAsync: editEnvironment } = useEditEnvironment()
  const { mutateAsync: editAllowedTrafficSources } = useEditAllowedTrafficSources()
  const {
    data: allowedTrafficSources,
    isLoading: isSourcesLoading,
    isError: isSourcesReadFailed,
  } = useAllowedTrafficSources({ environmentId })
  const [loaded, setLoaded] = useState(() => toNetworkIsolationFormValues(environment))
  const [isSaving, setIsSaving] = useState(false)
  const [sourcesRefusal, setSourcesRefusal] = useState<AllowedTrafficSourcesRefusal>()
  // Only a save tells whether the caller may edit the list: once refused, it stays read-only on this page.
  const [isSourcesReadOnly, setIsSourcesReadOnly] = useState(false)
  const methods = useForm<NetworkIsolationFormValues>({ mode: 'onChange', defaultValues: loaded })
  const isolated = methods.watch('isolated')

  const turnOnBlockedReason = match({
    isStoredOn: loaded.isolated,
    hasArgoCdApps: services.some(isArgoCd),
    clusterSupport,
  })
    .returnType<{ text: string; isError: boolean } | undefined>()
    .with({ isStoredOn: true }, () => undefined)
    .with({ hasArgoCdApps: true }, () => ({
      text: "Not available: this environment has apps imported from ArgoCD, whose workloads can run outside its namespace, where isolation doesn't reach.",
      isError: false,
    }))
    .with({ clusterSupport: 'UNKNOWN' }, () => ({
      text: "Not available: this environment's cluster couldn't be read, so Qovery can't tell whether isolation works on it. Reload the page to try again.",
      isError: true,
    }))
    .with({ clusterSupport: 'UNSUPPORTED' }, () => ({
      text: `Not available: this environment's cluster kind doesn't support network isolation. It works on ${NETWORK_ISOLATION_SUPPORTED_CLUSTERS}; clone this environment onto one of them to use it.`,
      isError: false,
    }))
    .otherwise(() => undefined)
  const isEditingLocked = isSaving || isServicesRefreshFailed
  const keptListsLine = getKeptListsLine({
    openPorts: loaded.openPorts.length,
    sources: allowedTrafficSources?.sources.length ?? 0,
  })

  const saveSources = async (sources: AllowedTrafficSourcesDraft) => {
    let current
    try {
      current = await readAllowedTrafficSources({ environmentId })
    } catch (error) {
      toastError(error as Error, "Couldn't read the allowed traffic sources", 'Your changes were not saved. Try again.')
      throw error
    }
    try {
      await editAllowedTrafficSources({
        environmentId,
        payload: buildAllowedTrafficSourcesPayload({ current: current.sources, draft: sources }),
      })
    } catch (error) {
      const refusal = toAllowedTrafficSourcesRefusal(error)
      if (refusal) {
        setSourcesRefusal(refusal)
        if (refusal.kind === 'FORBIDDEN') setIsSourcesReadOnly(true)
      } else {
        // A 5xx, a timeout or a lost answer can follow a save that went through: read the list again, keep the draft.
        toastError(error as Error, SOURCES_SAVE_UNCONFIRMED_TITLE, SOURCES_SAVE_UNCONFIRMED_DESCRIPTION)
        queryClient.invalidateQueries({
          queryKey: queries.environments.allowedTrafficSources({ environmentId }).queryKey,
        })
      }
      throw error
    }
    // The rows now show the saved list: a failed environment edit after this retries only that edit.
    methods.setValue('sources', EMPTY_SOURCES_DRAFT)
  }

  // The list goes first: a refused list stops the save, so isolation never goes on without the sources picked.
  const save = async (draft: NetworkIsolationFormValues) => {
    setIsSaving(true)
    // The Manager sentence stays with the read-only lock it explains; any other refusal is about the last save.
    setSourcesRefusal((refusal) => (refusal?.kind === 'FORBIDDEN' ? refusal : undefined))
    try {
      const isSourcesChanged = draft.isolated && isSourcesDraftDirty(draft.sources)
      if (isSourcesChanged) {
        await saveSources(draft.sources)
        if (!hasNetworkIsolationEditChanges(loaded, draft)) {
          toast('success', 'Allowed traffic sources saved')
          return
        }
      }
      let current: Environment
      try {
        current = await queryClient.fetchQuery({
          ...queries.environments.details({ environmentId }),
          staleTime: 0,
        })
      } catch (error) {
        toastError(
          error as Error,
          "Couldn't read the environment",
          isSourcesChanged
            ? "The allowed traffic sources were saved, but the isolation changes weren't. Try again."
            : 'Your changes were not saved. Try again.'
        )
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

  const hasUnsavedListChanges = (draft: NetworkIsolationFormValues) =>
    !areSameOpenPorts(draft.openPorts, loaded.openPorts) || isSourcesDraftDirty(draft.sources)

  const onSubmit = methods.handleSubmit(async (draft) => {
    if (isTurningIsolationOff(loaded, draft)) {
      openModalConfirmation({
        title: 'Turn off network isolation',
        description: (
          <>
            From the next deploy or restart, services in other environments can open connections to this environment
            again. The open ports and allowed traffic sources lists are kept but unused.
            {hasUnsavedListChanges(draft) && ` ${UNSAVED_LISTS_DISCARDED}`} To confirm, type "turn off".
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
        {isServicesRefreshFailed && (
          <Callout.Root color="red" className="mb-5" role="alert">
            <Callout.Icon>
              <Icon iconName="circle-exclamation" iconStyle="regular" />
            </Callout.Icon>
            <Callout.Text>
              The environment's services couldn't be refreshed. Editing is paused until they load again; your unsaved
              changes stay on this page.
            </Callout.Text>
          </Callout.Root>
        )}
        <fieldset disabled={isEditingLocked} className="min-w-0">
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
                    description="Blocks new connections from other environments on this cluster. Public ports, Qovery's components and the cluster's allowed namespaces and IP ranges stay reachable. Outgoing traffic isn't affected. Takes effect at the next deploy or restart."
                    disabled={(Boolean(turnOnBlockedReason) && !field.value) || isEditingLocked}
                    ariaDescribedBy={turnOnBlockedReason ? TURN_ON_BLOCKED_REASON_ID : undefined}
                    align="top"
                    small
                  />
                )}
              />
              {turnOnBlockedReason && (
                <Callout.Root color={turnOnBlockedReason.isError ? 'red' : 'neutral'}>
                  <Callout.Icon>
                    <Icon
                      iconName={turnOnBlockedReason.isError ? 'circle-exclamation' : 'circle-info'}
                      iconStyle="regular"
                    />
                  </Callout.Icon>
                  <Callout.Text id={TURN_ON_BLOCKED_REASON_ID}>{turnOnBlockedReason.text}</Callout.Text>
                </Callout.Root>
              )}
              {!isolated && keptListsLine && <p className="text-neutral">{keptListsLine}</p>}
            </div>
          </BlockContent>
          {isolated && (
            <BlockContent title="Open ports">
              <OpenPortsEditor services={services} isLocked={isEditingLocked} />
            </BlockContent>
          )}
          {isolated && (
            <BlockContent title="Allowed traffic sources">
              <AllowedTrafficSourcesEditor
                environmentId={environmentId}
                ownProjectId={environment.project?.id}
                list={allowedTrafficSources}
                isListLoading={isSourcesLoading}
                isListRefreshFailed={isSourcesReadFailed && Boolean(allowedTrafficSources)}
                refusal={sourcesRefusal}
                isReadOnly={isSourcesReadOnly}
                isLocked={isEditingLocked}
              />
            </BlockContent>
          )}
        </fieldset>
        <div className={clsx('flex justify-end', STICKY_FORM_ACTIONS_CLASS_NAME)}>
          <Button
            type="submit"
            size="lg"
            loading={isSaving}
            disabled={isEditingLocked || (Boolean(turnOnBlockedReason) && isolated)}
          >
            Save
          </Button>
        </div>
      </form>
    </FormProvider>
  )
}
