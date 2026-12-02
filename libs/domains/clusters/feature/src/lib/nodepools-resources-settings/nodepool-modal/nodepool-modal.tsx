import { differenceInMinutes, isValid } from 'date-fns'
import { useFeatureFlagEnabled } from 'posthog-js/react'
import { type Cluster, WeekdayEnum } from 'qovery-typescript-axios'
import { Controller, FormProvider, useForm, useFormContext } from 'react-hook-form'
import { P, match } from 'ts-pattern'
import { type KarpenterData } from '@qovery/shared/interfaces'
import {
  Callout,
  ExternalLink,
  Icon,
  InputSelect,
  InputText,
  InputToggle,
  ModalCrud,
  Tooltip,
  useModal,
} from '@qovery/shared/ui'
import { upperCaseFirstLetter } from '@qovery/shared/util-js'

type OverridePrefix = 'stable_override' | 'default_override' | 'gpu_override' | 'cronjob_override'

type KarpenterNodePools = KarpenterData['qovery_node_pools']
type NodepoolOverrides = Omit<KarpenterNodePools, 'requirements'>

function LimitsFields({ prefix }: { prefix: OverridePrefix }) {
  const { control, watch } = useFormContext()

  const name = `${prefix}.limits`
  const watchLimitsEnabled = watch(`${name}.enabled`)

  return (
    <>
      <div className="flex justify-between">
        <Controller
          name={`${name}.enabled`}
          control={control}
          render={({ field }) => (
            <div className="flex gap-2">
              <InputToggle
                value={field.value}
                onChange={field.onChange}
                title="Nodepool resources limits"
                description="Limit resources to control usage and avoid unexpected costs."
                align="top"
                small
              />
              <Tooltip
                classNameContent="w-80"
                content={`This section is dedicated to configuring the ${prefix === 'gpu_override' ? 'CPU, GPU and memory' : 'CPU and memory'} limits for the Nodepool. Nodes can be deployed within these limits, ensuring that their total resources do not exceed the defined maximum. This configuration helps prevent unlimited resource allocation, avoiding excessive costs.`}
              >
                <span className="text-neutral-subtle">
                  <Icon iconName="circle-info" iconStyle="regular" />
                </span>
              </Tooltip>
            </div>
          )}
        />
      </div>
      {watchLimitsEnabled && (
        <div className="ml-11 flex flex-col gap-4">
          <Controller
            name={`${name}.max_cpu_in_vcpu`}
            control={control}
            rules={{
              min: CPU_MIN,
              required: 'Please enter a value.',
            }}
            render={({ field, fieldState: { error } }) => (
              <InputText
                type="number"
                name={field.name}
                label="vCPU"
                value={field.value}
                onChange={field.onChange}
                hint={`Minimum value is ${CPU_MIN} vCPU`}
                error={error?.type === 'min' ? `Minimum allowed is: ${CPU_MIN} vCPU.` : undefined}
              />
            )}
          />
          <Controller
            name={`${name}.max_memory_in_gibibytes`}
            control={control}
            rules={{
              min: MEMORY_MIN,
              required: 'Please enter a value.',
            }}
            render={({ field, fieldState: { error } }) => (
              <InputText
                type="number"
                name={field.name}
                label="Memory (GiB)"
                value={field.value}
                onChange={field.onChange}
                hint={`Minimum value is ${MEMORY_MIN} GiB`}
                error={error?.type === 'min' ? `Minimum allowed is: ${MEMORY_MIN} GiB.` : undefined}
              />
            )}
          />
          {prefix === 'gpu_override' && (
            <Controller
              name={`${name}.max_gpu`}
              control={control}
              render={({ field }) => (
                <InputText
                  type="number"
                  name={field.name}
                  label="GPU (units)"
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          )}
        </div>
      )}
    </>
  )
}

export interface NodepoolModalProps {
  type: 'stable' | 'default' | 'gpu' | 'cronjob'
  cluster: Cluster
  onChange: (data: NodepoolOverrides) => void
  defaultValues?:
    | KarpenterNodePools['stable_override']
    | KarpenterNodePools['default_override']
    | KarpenterNodePools['gpu_override']
    | KarpenterNodePools['cronjob_override']
}

const CPU_MIN = 6
const MEMORY_MIN = 10
const GPU_MIN = 0
const ALL_WEEKDAYS = Object.values(WeekdayEnum)
const CAPACITY_RESERVATIONS_SPOT_REASON =
  'Spot instances cannot run in capacity reservations: remove the capacity reservation ids to enable them.'

function validateDriftBlockingDuration(value: string): true | string {
  const duration = value.toUpperCase()
  const match = /^(?:(\d{1,2})H(?:([0-5]?\d)M)?|(\d{1,4})M)$/.exec(duration)

  if (!match) {
    return 'Please enter a duration in hours and minutes (e.g., 2H10M, 1H, or 10M).'
  }

  const totalMinutes = Number(match[1] ?? 0) * 60 + Number(match[2] ?? match[3] ?? 0)

  if (totalMinutes < 1 || totalMinutes > 23 * 60) {
    return 'Duration must be between 1 minute and 23 hours to allow drift every day.'
  }

  return true
}

export function NodepoolModal({ type, cluster, onChange, defaultValues }: NodepoolModalProps) {
  const { closeModal } = useModal()
  const showDriftBlocking = useFeatureFlagEnabled('stable-nodepool-drift-blocking') === true
  const initialDriftBlocking =
    defaultValues && 'drift_blocking' in defaultValues ? defaultValues.drift_blocking : undefined
  const hasCapacityReservations =
    type === 'gpu' &&
    !!defaultValues &&
    'capacity_reservation_ids' in defaultValues &&
    Array.from(defaultValues.capacity_reservation_ids ?? []).length > 0

  const methods = useForm<NodepoolOverrides>({
    mode: 'onChange',
    defaultValues: {
      default_override: {
        limits: defaultValues?.limits,
        consolidate_after: defaultValues?.consolidate_after,
        spot_enabled: defaultValues?.spot_enabled ?? false,
      },
      stable_override: {
        ...defaultValues,
        spot_enabled: defaultValues?.spot_enabled ?? false,
        drift_blocking: initialDriftBlocking
          ? {
              ...initialDriftBlocking,
              start_time: initialDriftBlocking.start_time.replace('PT', ''),
              duration: initialDriftBlocking.duration.replace('PT', ''),
            }
          : { enabled: false, days: ALL_WEEKDAYS, start_time: '', duration: '' },
        ...{
          consolidation: match(defaultValues)
            .with({ consolidation: P.not(P.nullish) }, ({ consolidation }) => ({
              ...consolidation,
              start_time: consolidation.start_time.replace('PT', ''),
              duration: consolidation.duration.replace('PT', ''),
            }))
            .otherwise(() => ({
              start_time: '',
              duration: '',
            })),
        },
      },
      gpu_override: {
        limits: defaultValues?.limits,
        consolidate_after: defaultValues?.consolidate_after,
        spot_enabled: defaultValues?.spot_enabled ?? false,
      },
      cronjob_override: {
        ...defaultValues,
        spot_enabled: defaultValues?.spot_enabled ?? false,
        ...{
          consolidation: match(defaultValues)
            .with({ consolidation: P.not(P.nullish) }, ({ consolidation }) => ({
              ...consolidation,
              start_time: consolidation.start_time.replace('PT', ''),
              duration: consolidation.duration.replace('PT', ''),
            }))
            .otherwise(() => ({
              start_time: '',
              duration: '',
            })),
        },
      },
    },
  })

  const prefix: OverridePrefix = match(type)
    .with('default', () => 'default_override' as const)
    .with('stable', () => 'stable_override' as const)
    .with('gpu', () => 'gpu_override' as const)
    .with('cronjob', () => 'cronjob_override' as const)
    .exhaustive()
  const watchConsolidation = methods.watch(
    `${prefix === 'default_override' ? 'stable_override' : prefix}.consolidation.enabled`
  )
  const watchDriftBlocking = methods.watch('stable_override.drift_blocking.enabled')

  const spotDescription = match(prefix)
    .with(
      'default_override',
      () =>
        'Run workloads on spot instances to reduce costs. Interrupted pods are automatically rescheduled on a new node.'
    )
    .with(
      'stable_override',
      () =>
        'Run this nodepool on spot instances. Not recommended: it hosts single-instance applications and containerized databases that cannot tolerate interruptions.'
    )
    .with(
      'cronjob_override',
      () =>
        'Run jobs on spot instances to reduce costs. A job interrupted by a spot reclaim is rescheduled on a new node.'
    )
    .with(
      'gpu_override',
      () =>
        'Run GPU workloads on spot instances to reduce costs. Spot capacity for GPU instance types can be limited in some regions.'
    )
    .exhaustive()

  const spotWarning = match(prefix)
    .with('stable_override', () => (
      <Callout.Root color="yellow">
        <Callout.Icon>
          <Icon iconName="info-circle" iconStyle="regular" />
        </Callout.Icon>
        <Callout.Text>
          <Callout.TextDescription>
            The stable nodepool hosts interruption-sensitive workloads, such as single-instance applications and
            containerized databases. Spot instances can be reclaimed by AWS with only a 2-minute notice, which may cause
            downtime. You can still force the use of on-demand instances for a given service in its advanced settings.{' '}
            <ExternalLink
              size="sm"
              href="https://www.qovery.com/docs/configuration/integrations/kubernetes/eks/managed#define-if-your-service-can-run-on-an-on-demand-instance"
            >
              See documentation
            </ExternalLink>
          </Callout.TextDescription>
        </Callout.Text>
      </Callout.Root>
    ))
    .with('gpu_override', () =>
      cluster.production ? (
        <Callout.Root color="yellow">
          <Callout.Icon>
            <Icon iconName="info-circle" iconStyle="regular" />
          </Callout.Icon>
          <Callout.Text>
            <Callout.TextDescription>
              Activating spot instances on a production cluster may lead to potential downtime for applications deployed
              to the GPU node pool. However, you can specify in the advanced settings to force the use of on-demand
              instances for your service to avoid this.{' '}
              <ExternalLink
                size="sm"
                href="https://www.qovery.com/docs/configuration/integrations/kubernetes/eks/managed#define-if-your-service-can-run-on-an-on-demand-instance"
              >
                See documentation
              </ExternalLink>
            </Callout.TextDescription>
          </Callout.Text>
        </Callout.Root>
      ) : null
    )
    .with('default_override', 'cronjob_override', () => null)
    .exhaustive()

  const onSubmit = methods.handleSubmit(async (data) => {
    const driftBlocking =
      showDriftBlocking && data.stable_override?.drift_blocking?.enabled
        ? {
            enabled: true,
            days: ALL_WEEKDAYS,
            start_time: data.stable_override.drift_blocking.start_time
              ? `PT${data.stable_override.drift_blocking.start_time}`
              : '',
            duration: data.stable_override.drift_blocking.duration
              ? `PT${data.stable_override.drift_blocking.duration.toUpperCase()}`
              : '',
          }
        : initialDriftBlocking
          ? { ...initialDriftBlocking, enabled: showDriftBlocking ? false : initialDriftBlocking.enabled }
          : undefined

    const payload: NodepoolOverrides = match(type)
      .with('default', () => ({
        default_override: {
          limits: {
            enabled: data.default_override?.limits?.enabled ?? false,
            max_cpu_in_vcpu: data.default_override?.limits?.max_cpu_in_vcpu ?? CPU_MIN,
            max_memory_in_gibibytes: data.default_override?.limits?.max_memory_in_gibibytes ?? MEMORY_MIN,
            max_gpu: data.default_override?.limits?.max_gpu ?? GPU_MIN,
          },
          consolidate_after: data.default_override?.consolidate_after,
          spot_enabled: data.default_override?.spot_enabled ?? false,
        },
      }))
      .with('stable', () => ({
        stable_override: {
          limits: {
            enabled: data.stable_override?.limits?.enabled ?? false,
            max_cpu_in_vcpu: data.stable_override?.limits?.max_cpu_in_vcpu ?? CPU_MIN,
            max_memory_in_gibibytes: data.stable_override?.limits?.max_memory_in_gibibytes ?? MEMORY_MIN,
            max_gpu: data.stable_override?.limits?.max_gpu ?? GPU_MIN,
          },
          consolidation: {
            enabled: data.stable_override?.consolidation?.enabled ?? false,
            days: data.stable_override?.consolidation?.days ?? [],
            start_time: data.stable_override?.consolidation?.start_time
              ? `PT${data.stable_override.consolidation.start_time}`
              : '',
            duration: data.stable_override?.consolidation?.duration
              ? `PT${data.stable_override.consolidation.duration.toUpperCase()}`
              : '',
          },
          ...(driftBlocking ? { drift_blocking: driftBlocking } : {}),
          consolidate_after: data.stable_override?.consolidate_after,
          spot_enabled: data.stable_override?.spot_enabled ?? false,
        },
      }))
      .with('gpu', () => ({
        gpu_override: {
          limits: {
            enabled: data.gpu_override?.limits?.enabled ?? false,
            max_cpu_in_vcpu: data.gpu_override?.limits?.max_cpu_in_vcpu ?? CPU_MIN,
            max_memory_in_gibibytes: data.gpu_override?.limits?.max_memory_in_gibibytes ?? MEMORY_MIN,
            max_gpu: data.gpu_override?.limits?.max_gpu ?? GPU_MIN,
          },
          consolidation: {
            enabled: data.gpu_override?.consolidation?.enabled ?? false,
            days: data.gpu_override?.consolidation?.days ?? [],
            start_time: data.gpu_override?.consolidation?.start_time
              ? `PT${data.gpu_override.consolidation.start_time}`
              : '',
            duration: data.gpu_override?.consolidation?.duration
              ? `PT${data.gpu_override.consolidation.duration.toUpperCase()}`
              : '',
          },
          consolidate_after: data.gpu_override?.consolidate_after,
          spot_enabled: data.gpu_override?.spot_enabled ?? false,
        },
      }))
      .with('cronjob', () => ({
        cronjob_override: {
          limits: {
            enabled: data.cronjob_override?.limits?.enabled ?? false,
            max_cpu_in_vcpu: data.cronjob_override?.limits?.max_cpu_in_vcpu ?? CPU_MIN,
            max_memory_in_gibibytes: data.cronjob_override?.limits?.max_memory_in_gibibytes ?? MEMORY_MIN,
            max_gpu: data.cronjob_override?.limits?.max_gpu ?? GPU_MIN,
          },
          consolidation: {
            enabled: data.cronjob_override?.consolidation?.enabled ?? false,
            days: data.cronjob_override?.consolidation?.days ?? [],
            start_time: data.cronjob_override?.consolidation?.start_time
              ? `PT${data.cronjob_override.consolidation.start_time}`
              : '',
            duration: data.cronjob_override?.consolidation?.duration
              ? `PT${data.cronjob_override.consolidation.duration.toUpperCase()}`
              : '',
          },
          consolidate_after: data.cronjob_override?.consolidate_after,
          spot_enabled: data.cronjob_override?.spot_enabled ?? false,
        },
      }))
      .exhaustive()

    onChange(payload)

    closeModal()
  })

  const daysOptions = Object.keys(WeekdayEnum).map((key) => ({
    label: upperCaseFirstLetter(key),
    value: key,
  }))

  return (
    <FormProvider {...methods}>
      <ModalCrud
        title={match(type)
          .with('stable', () => 'Nodepool stable')
          .with('default', () => 'Nodepool default')
          .with('gpu', () => 'Nodepool gpu')
          .with('cronjob', () => 'Nodepool cronjob')
          .exhaustive()}
        description={match(type)
          .with(
            'stable',
            () =>
              'Used for single instances and internal Qovery applications, such as containerized databases, to maintain stability.'
          )
          .with(
            'default',
            () => 'Designed to handle general workloads and serves as the foundation for deploying most applications.'
          )
          .with('gpu', () => 'Used for GPU workloads, such as machine learning and data processing.')
          .with('cronjob', () => 'Dedicated to cronjob workloads, providing isolated nodes for scheduled tasks.')
          .exhaustive()}
        onSubmit={onSubmit}
        onClose={closeModal}
        submitLabel="Confirm"
      >
        <div className="mb-6 flex flex-col gap-4 rounded border border-neutral bg-surface-neutral p-4">
          <LimitsFields prefix={prefix} />
        </div>
        {match(prefix)
          .with('default_override', () => (
            <div className="flex flex-col gap-4 rounded border border-neutral bg-surface-neutral p-4">
              <div className="flex gap-3">
                <Tooltip content="Consolidation cannot be disabled on this NodePool">
                  <span>
                    <InputToggle value={true} align="top" disabled small />
                  </span>
                </Tooltip>
                <div className="relative -top-0.5 text-sm">
                  <p className="font-medium text-neutral">Operates every day, 24 hours a day</p>
                  <span className="text-neutral-subtle">
                    Define when consolidation occurs to optimize resource usage by reducing the number of active nodes.
                  </span>
                </div>
              </div>
              <div className="ml-11">
                <Controller
                  name={`${prefix}.consolidate_after`}
                  control={methods.control}
                  rules={{
                    pattern: {
                      value: /^\d+(s|m|h)$/,
                      message: 'Please enter a valid duration (e.g., 1m, 10m, 1h)',
                    },
                  }}
                  render={({ field, fieldState: { error } }) => (
                    <InputText
                      label="Consolidate after"
                      name={field.name}
                      value={field.value}
                      onChange={field.onChange}
                      hint="Time to wait before consolidating empty/underutilized nodes (e.g., 1m, 10m, 1h). Maximum: 24h"
                      placeholder="Default: 1m"
                      error={error?.message}
                    />
                  )}
                />
              </div>
            </div>
          ))
          .with('stable_override', 'gpu_override', 'cronjob_override', (prefix) => (
            <div className="flex flex-col gap-4 rounded border border-neutral bg-surface-neutral p-4">
              <Controller
                name={`${prefix}.consolidation.enabled`}
                control={methods.control}
                render={({ field }) => (
                  <div className="flex gap-2">
                    <InputToggle
                      value={field.value}
                      onChange={field.onChange}
                      title="Consolidation schedule"
                      description="Define when consolidation occurs to optimize resource usage by reducing the number of active nodes."
                      align="top"
                      small
                    />
                    <Tooltip
                      classNameContent="w-80"
                      content="Consolidation optimizes resource usage by consolidating workloads onto fewer nodes. This schedule applies to Nodepools used by Qovery’s internal applications and single-instance applications (like container databases)"
                    >
                      <span className="text-neutral-subtle">
                        <Icon iconName="circle-info" iconStyle="regular" />
                      </span>
                    </Tooltip>
                  </div>
                )}
              />
              {watchConsolidation && (
                <div className="ml-11 flex flex-col gap-4">
                  <Callout.Root className="items-center" color="yellow">
                    <Callout.Text>Some downtime may occur during this process.</Callout.Text>
                  </Callout.Root>
                  <Controller
                    name={`${prefix}.consolidate_after`}
                    control={methods.control}
                    rules={{
                      pattern: {
                        value: /^\d+(s|m|h)$/,
                        message: 'Please enter a valid duration (e.g., 1m, 10m, 1h)',
                      },
                    }}
                    render={({ field, fieldState: { error } }) => (
                      <InputText
                        label="Consolidate after"
                        name={field.name}
                        value={field.value}
                        onChange={field.onChange}
                        hint="Time to wait before consolidating empty/underutilized nodes (e.g., 1m, 10m, 1h). Maximum: 24h"
                        placeholder="Default: 30s"
                        error={error?.message}
                      />
                    )}
                  />
                  <Controller
                    name={`${prefix}.consolidation.start_time`}
                    control={methods.control}
                    rules={{ required: 'Please enter a start time.' }}
                    render={({ field, fieldState: { error } }) => (
                      <InputText
                        label="Start time (UTC)"
                        name={field.name}
                        type="time"
                        onChange={field.onChange}
                        value={field.value}
                        error={error?.message}
                      />
                    )}
                  />
                  <Controller
                    name={`${prefix}.consolidation.duration`}
                    control={methods.control}
                    rules={{
                      required: 'Please enter a duration.',
                      validate: (value) => {
                        const upperValue = value.toUpperCase()

                        if (!/^(\d{1,2}H(\d{1,2}M)?|\d{1,3}M?|\d{1,4}M)$/i.test(upperValue)) {
                          return 'Please enter the duration in the correct format (e.g., 2H10M, 1H, or 10M).'
                        }

                        // Extract hours and minutes
                        let hours = 0
                        let minutes = 0

                        if (upperValue.includes('H')) {
                          const [hoursStr, minutesStr] = upperValue.split('H')
                          hours = parseInt(hoursStr, 10)
                          if (minutesStr) {
                            minutes = parseInt(minutesStr.replace('M', ''), 10)
                          }
                        } else {
                          minutes = parseInt(upperValue.replace('M', ''), 10)
                        }

                        // Create two dates for comparison
                        const baseDate = new Date(2000, 0, 1, 0, 0, 0)
                        const durationDate = new Date(2000, 0, 1, hours, minutes, 0)

                        // Validate using date-fns
                        if (!isValid(durationDate)) {
                          return 'Invalid duration.'
                        }

                        const totalMinutes = differenceInMinutes(durationDate, baseDate)

                        if (totalMinutes <= 0) {
                          return 'Duration must be greater than 0 minutes.'
                        }

                        if (totalMinutes >= 1440) {
                          return 'Duration must be less than 24 hours (1440 minutes).'
                        }

                        if (minutes >= 60 && hours > 0) {
                          return 'Minutes must be less than 60.'
                        }

                        if (hours >= 24) {
                          return 'Hours must be less than 24.'
                        }

                        return true
                      },
                    }}
                    render={({ field, fieldState: { error } }) => (
                      <InputText
                        name={field.name}
                        label="Duration"
                        value={field.value}
                        onChange={(e) => field.onChange(e.target.value.toUpperCase())}
                        hint="The duration format uses 'H' for hours and 'M' for minutes, so '2H10M' represents 2 hours and 10 minutes."
                        error={error?.message}
                      />
                    )}
                  />
                  <Controller
                    name={`${prefix}.consolidation.days`}
                    control={methods.control}
                    rules={{ required: 'Please select at least one day.' }}
                    render={({ field, fieldState: { error } }) => (
                      <InputSelect
                        label="Days"
                        value={field.value}
                        options={daysOptions}
                        onChange={field.onChange}
                        error={error?.message}
                        isMulti
                        portal
                      />
                    )}
                  />
                </div>
              )}
            </div>
          ))
          .exhaustive()}
        {prefix === 'stable_override' && showDriftBlocking && (
          <div className="mt-6 flex flex-col gap-4 rounded border border-neutral bg-surface-neutral p-4">
            <Controller
              name="stable_override.drift_blocking.enabled"
              control={methods.control}
              render={({ field }) => (
                <div className="flex gap-2">
                  <InputToggle
                    value={field.value ?? false}
                    onChange={field.onChange}
                    title="Block node drift"
                    description="Set one daily UTC window when Karpenter pauses drift-based replacement of stable nodes. At least one hour remains available for drift each day."
                    align="top"
                    small
                  />
                  <Tooltip
                    classNameContent="w-80"
                    content="Changes to node configuration can mark existing nodes as drifted: instance type requirements, AMI updates (including security fixes), and Kubernetes upgrades are examples. During this window, Karpenter pauses voluntary replacement of stable nodes for drift. Changes can still be saved, and new nodes may use the updated settings. This option does not control consolidation, expiration, Spot interruptions, repair, or manual deletion."
                  >
                    <span className="text-neutral-subtle">
                      <Icon iconName="circle-info" iconStyle="regular" />
                    </span>
                  </Tooltip>
                </div>
              )}
            />
            {watchDriftBlocking && (
              <div className="ml-11 flex flex-col gap-4">
                <p className="text-sm font-medium text-neutral">Repeats every day (UTC)</p>
                <Callout.Root className="items-center" color="yellow">
                  <Callout.Text>
                    Replacements caused by drift after instance type changes, Kubernetes upgrades, or AMI security
                    updates wait until outside this window. New nodes may use the updated settings sooner.
                  </Callout.Text>
                </Callout.Root>
                <Controller
                  name="stable_override.drift_blocking.start_time"
                  control={methods.control}
                  rules={{ required: 'Please enter a start time.' }}
                  render={({ field, fieldState: { error } }) => (
                    <InputText
                      label="Drift blocking start time (UTC)"
                      name={field.name}
                      type="time"
                      onChange={field.onChange}
                      value={field.value}
                      error={error?.message}
                    />
                  )}
                />
                <Controller
                  name="stable_override.drift_blocking.duration"
                  control={methods.control}
                  rules={{
                    required: 'Please enter a duration.',
                    validate: validateDriftBlockingDuration,
                  }}
                  render={({ field, fieldState: { error } }) => (
                    <InputText
                      name={field.name}
                      label="Drift blocking duration"
                      value={field.value}
                      onChange={(e) => field.onChange(e.target.value.toUpperCase())}
                      hint="Use 'H' for hours and 'M' for minutes (e.g., 2H10M). Maximum: 23H. Applies every day."
                      error={error?.message}
                    />
                  )}
                />
              </div>
            )}
          </div>
        )}
        <div className="mt-6 flex flex-col gap-4 rounded border border-neutral bg-surface-neutral p-4">
          <Controller
            name={`${prefix}.spot_enabled`}
            control={methods.control}
            render={({ field }) => (
              <>
                <Tooltip content={CAPACITY_RESERVATIONS_SPOT_REASON} disabled={!hasCapacityReservations}>
                  <div>
                    <InputToggle
                      value={field.value ?? false}
                      onChange={field.onChange}
                      title="Enable spot instances"
                      description={hasCapacityReservations ? CAPACITY_RESERVATIONS_SPOT_REASON : spotDescription}
                      align="top"
                      disabled={hasCapacityReservations && !field.value}
                      small
                    />
                  </div>
                </Tooltip>
                {field.value && spotWarning}
              </>
            )}
          />
        </div>
      </ModalCrud>
    </FormProvider>
  )
}

export default NodepoolModal
