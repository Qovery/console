import posthog from 'posthog-js'
import { useEffect } from 'react'
import { type Control, Controller, type FieldValues, type UseFieldArrayReturn, useFormContext } from 'react-hook-form'
import { Button, CodeEditor, ExternalLink, Icon, InputText, InputToggle } from '@qovery/shared/ui'
import { parseScalerJsonConfig, validateInitialCooldownPeriod } from '@qovery/shared/util-services'

export interface KedaScalersFieldsProps {
  control: Control
  scalersFieldArray: UseFieldArrayReturn
  disabled?: boolean
  pollingInterval?: number
  cooldownPeriod?: number
}

export function KedaScalersFields({
  control,
  scalersFieldArray,
  disabled = false,
  pollingInterval,
  cooldownPeriod,
}: KedaScalersFieldsProps) {
  const { watch, trigger } = useFormContext()

  const minRunningInstances = watch('min_running_instances')
  const maxRunningInstances = watch('max_running_instances')
  const idleScaleToZero = watch('autoscaling_idle_scale_to_zero')
  const advancedEnabled = watch('autoscaling_advanced_enabled')

  // Scaling to 0 when idle depends on the minimum instances, which is set in another field
  useEffect(() => {
    if (idleScaleToZero) {
      trigger('autoscaling_idle_scale_to_zero')
    }
  }, [minRunningInstances, idleScaleToZero, trigger])

  return (
    <>
      {/* Polling interval and cooldown period */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Controller
          name="autoscaling_polling_interval"
          control={control}
          render={({ field, fieldState: { error } }) => (
            <InputText
              type="number"
              name={field.name}
              label="Polling Interval (seconds)"
              value={field.value ?? pollingInterval ?? ''}
              onChange={field.onChange}
              disabled={disabled}
              hint="Default: 30 seconds"
              error={error?.message}
            />
          )}
        />
        <Controller
          name="autoscaling_cooldown_period"
          control={control}
          render={({ field, fieldState: { error } }) => (
            <InputText
              type="number"
              name={field.name}
              label="Cooldown Period (seconds)"
              value={field.value ?? cooldownPeriod ?? ''}
              onChange={field.onChange}
              disabled={disabled}
              hint="Default: 300 seconds"
              error={error?.message}
            />
          )}
        />
        <Controller
          name="autoscaling_initial_cooldown_period"
          control={control}
          rules={{ validate: validateInitialCooldownPeriod }}
          render={({ field, fieldState: { error } }) => (
            <InputText
              type="number"
              name={field.name}
              label="Initial Cooldown Period (seconds)"
              value={field.value ?? ''}
              onChange={field.onChange}
              disabled={disabled}
              hint="Delay after creation before scaling to 0. Default: 0 seconds"
              error={error?.message}
            />
          )}
        />
      </div>

      <Controller
        name="autoscaling_idle_scale_to_zero"
        control={control}
        rules={{
          validate: (value, formValues) =>
            !value ||
            Number(formValues['min_running_instances']) > 0 ||
            'Scaling to 0 when idle requires a minimum of at least 1 instance',
        }}
        render={({ field, fieldState: { error } }) => (
          <div className="flex flex-col gap-1">
            <InputToggle
              small
              align="top"
              name={field.name}
              value={Boolean(field.value)}
              onChange={field.onChange}
              disabled={disabled}
              title="Scale to 0 when idle"
              description="When no scaler is active, scale down to 0 instances instead of the minimum (KEDA idleReplicaCount)."
            />
            {error?.message && <p className="ml-11 text-xs text-negative">{error.message}</p>}
          </div>
        )}
      />

      {/* Advanced ScaledObject settings, hidden unless enabled */}
      <div className="mt-6 flex flex-col gap-3">
        <Controller
          name="autoscaling_advanced_enabled"
          control={control}
          render={({ field }) => (
            <InputToggle
              small
              align="top"
              name={field.name}
              value={Boolean(field.value)}
              onChange={field.onChange}
              disabled={disabled}
              title="Advanced configuration"
              description="Set the KEDA ScaledObject advanced field in YAML, e.g. horizontalPodAutoscalerConfig.behavior to tune how fast instances scale down."
            />
          )}
        />

        {advancedEnabled && (
          <Controller
            name="autoscaling_advanced_yaml"
            control={control}
            render={({ field }) => {
              const lineCount = (field.value ?? '').split('\n').length
              const displayLines = Math.min(Math.max(lineCount, 5), 15)
              const height = `${displayLines * 19 + 10}px`

              return (
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-neutral" htmlFor={field.name}>
                    Advanced configuration (YAML)
                  </label>
                  <CodeEditor
                    height={height}
                    language="yaml"
                    value={field.value ?? ''}
                    onChange={(value) => field.onChange(value ?? '')}
                    options={{
                      readOnly: disabled,
                    }}
                  />
                  <p className="text-xs text-neutral-subtle">
                    Allowed keys: horizontalPodAutoscalerConfig, restoreToOriginalReplicaCount and scalingModifiers.{' '}
                    <ExternalLink size="xs" href="https://keda.sh/docs/2.19/reference/scaledobject-spec/#advanced">
                      Learn more about advanced settings
                    </ExternalLink>
                  </p>
                </div>
              )
            }}
          />
        )}
      </div>

      <KedaScalerListFields
        control={control}
        scalersFieldArray={scalersFieldArray}
        disabled={disabled}
        onScalerAdded={(scalerCount) =>
          posthog.capture('service-keda-scaler-added', {
            min_running_instances: minRunningInstances,
            max_running_instances: maxRunningInstances,
            scaler_count: scalerCount,
          })
        }
        onScalerTypeSet={(scalerType) =>
          posthog.capture('service-keda-scaler-type-set', {
            scaler_type: scalerType,
            min_running_instances: minRunningInstances,
            max_running_instances: maxRunningInstances,
          })
        }
      />
    </>
  )
}

export interface KedaScalerListFieldsProps {
  control: Control
  scalersFieldArray: UseFieldArrayReturn
  disabled?: boolean
  onScalerAdded?: (scalerCount: number) => void
  onScalerTypeSet?: (scalerType: string) => void
  // When it returns true, each row needs a type and a configuration: the row shows the error and the form is invalid
  isCompleteRowRequired?: (formValues: FieldValues) => boolean
}

const REQUIRED_SCALER_TYPE = 'A scaler type is required.'
const REQUIRED_SCALER_CONFIG = 'A configuration is required.'

/**
 * The KEDA scalers of a service, in the `scalers` field array: their type, configuration and trigger authentication.
 */
export function KedaScalerListFields({
  control,
  scalersFieldArray,
  disabled = false,
  onScalerAdded,
  onScalerTypeSet,
  isCompleteRowRequired,
}: KedaScalerListFieldsProps) {
  const { fields: scalers, append, remove } = scalersFieldArray
  const { watch } = useFormContext()
  const requiredRule = (message: string) =>
    isCompleteRowRequired
      ? {
          validate: (value: string | undefined, formValues: FieldValues) =>
            !isCompleteRowRequired(formValues) || Boolean(value?.trim()) || message,
        }
      : undefined

  const handleAddScaler = () => {
    append({ type: '', config: '', configFormat: 'yaml', triggerAuthentication: '' })
    onScalerAdded?.(scalers.length + 1)
  }

  const handleRemoveScaler = (index: number) => {
    remove(index)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="mt-6 space-y-1">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-medium text-neutral">Scalers</h3>
          <Button size="md" type="button" onClick={handleAddScaler} disabled={disabled}>
            Add scaler
            <Icon iconName="circle-plus" iconStyle="regular" />
          </Button>
        </div>
        <p className="text-sm text-neutral-subtle">
          Choose which events or metrics trigger scaling.{' '}
          <ExternalLink size="sm" href="https://www.qovery.com/docs/configuration/application#scaler-configuration">
            Documentation
          </ExternalLink>
        </p>
      </div>

      {scalers.map((scaler, index) => (
        <div
          key={scaler.id}
          className="flex flex-col gap-3 rounded border border-neutral bg-surface-neutral-subtle p-4"
          data-testid="scaler-row"
        >
          <div className="flex min-h-6 items-center justify-between">
            <span className="text-sm font-medium text-neutral">Scaler #{index + 1}</span>
            {scalers.length > 1 && (
              <Button
                size="xs"
                type="button"
                variant="surface"
                color="red"
                className="transition-colors active:scale-100"
                onClick={() => handleRemoveScaler(index)}
                disabled={disabled}
              >
                Remove
              </Button>
            )}
          </div>

          <Controller
            name={`scalers.${index}.type`}
            control={control}
            rules={requiredRule(REQUIRED_SCALER_TYPE)}
            render={({ field, fieldState: { error } }) => (
              <InputText
                name={field.name}
                label="Scaler Type"
                value={field.value ?? ''}
                onChange={(e) => {
                  field.onChange(e)
                  if (e.target.value) {
                    onScalerTypeSet?.(e.target.value)
                  }
                }}
                disabled={disabled}
                hint="Type: 'cpu', 'memory', 'prometheus', 'aws-sqs', etc."
                error={error?.message}
              />
            )}
          />

          <Controller
            name={`scalers.${index}.config`}
            control={control}
            rules={requiredRule(REQUIRED_SCALER_CONFIG)}
            render={({ field, fieldState: { error } }) => {
              const lineCount = (field.value ?? '').split('\n').length
              const displayLines = Math.min(Math.max(lineCount, 3), 5)
              const height = `${displayLines * 19 + 10}px`
              const isJson = watch(`scalers.${index}.configFormat`) === 'json'
              const isInvalidJson = isJson && !!field.value?.trim() && !parseScalerJsonConfig(field.value)

              return (
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-neutral" htmlFor={field.name}>
                    Configuration ({isJson ? 'JSON' : 'YAML'})
                  </label>
                  <CodeEditor
                    height={height}
                    language={isJson ? 'json' : 'yaml'}
                    value={field.value ?? ''}
                    onChange={(value) => field.onChange(value ?? '')}
                    options={{
                      readOnly: disabled,
                    }}
                  />
                  {error?.message ? (
                    <p className="px-3 text-xs text-negative">{error.message}</p>
                  ) : isInvalidJson ? (
                    <p className="px-3 text-xs text-warning">
                      Not a valid JSON object: this configuration will be saved as YAML
                    </p>
                  ) : (
                    <p className="px-3 text-xs text-neutral-subtle">
                      Paste raw {isJson ? 'JSON' : 'YAML'} for this scaler
                    </p>
                  )}
                </div>
              )
            }}
          />

          <Controller
            name={`scalers.${index}.triggerAuthentication`}
            control={control}
            render={({ field }) => {
              const lineCount = (field.value ?? '').split('\n').length
              const displayLines = Math.min(Math.max(lineCount, 3), 5)
              const height = `${displayLines * 19 + 10}px`

              return (
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-neutral">Trigger Authentication (YAML)</label>
                  <CodeEditor
                    height={height}
                    language="yaml"
                    value={field.value ?? ''}
                    onChange={(value) => field.onChange(value ?? '')}
                    options={{
                      readOnly: disabled,
                    }}
                  />
                  <p className="px-3 text-xs text-neutral-subtle">
                    Paste raw YAML for the trigger authentication (optional)
                  </p>
                </div>
              )
            }}
          />
        </div>
      ))}
    </div>
  )
}
