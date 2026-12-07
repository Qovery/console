import { Controller, useFieldArray, useFormContext } from 'react-hook-form'
import { KedaScalerListFields } from '@qovery/domains/services/feature'
import { type JobConfigureData } from '@qovery/shared/interfaces'
import { InputSelect, InputText } from '@qovery/shared/ui'
import {
  validateJobKedaHistoryLimit,
  validateJobKedaMaxReplicaCount,
  validateJobKedaMinReplicaCount,
  validateJobKedaPollingInterval,
} from '@qovery/shared/util-services'

const SCALING_STRATEGY_OPTIONS = [
  { label: 'Default', value: 'DEFAULT' },
  { label: 'Accurate', value: 'ACCURATE' },
  { label: 'Eager', value: 'EAGER' },
]

const MULTIPLE_SCALERS_CALCULATION_OPTIONS = [
  { label: 'Max', value: 'MAX' },
  { label: 'Min', value: 'MIN' },
  { label: 'Average', value: 'AVG' },
  { label: 'Sum', value: 'SUM' },
]

// The KEDA fields are only validated while KEDA triggers the job
const isKedaTrigger = (formValues: JobConfigureData) => formValues.trigger === 'KEDA'

/**
 * The KEDA ScaledJob settings of a job run by KEDA: how many jobs run, how often KEDA polls, and the scalers.
 */
export function JobKedaTriggerFields() {
  const { control, trigger } = useFormContext<JobConfigureData>()
  // KedaScalerListFields is shared with application and container autoscaling, whose forms are untyped
  const { control: scalersControl } = useFormContext()
  const scalersFieldArray = useFieldArray({ control: scalersControl, name: 'scalers' })

  return (
    <>
      <Controller
        name="keda.polling_interval_seconds"
        control={control}
        rules={{
          validate: (value, formValues) => !isKedaTrigger(formValues) || validateJobKedaPollingInterval(value),
        }}
        render={({ field, fieldState: { error } }) => (
          <InputText
            type="number"
            name={field.name}
            label="Polling interval (seconds)"
            value={field.value ?? ''}
            onChange={field.onChange}
            hint="How often KEDA checks the scalers for pending events. Default: 30 seconds"
            error={error?.message}
          />
        )}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Controller
          name="keda.max_replica_count"
          control={control}
          rules={{
            validate: (value, formValues) => !isKedaTrigger(formValues) || validateJobKedaMaxReplicaCount(value),
          }}
          render={({ field, fieldState: { error } }) => (
            <InputText
              type="number"
              name={field.name}
              label="Max parallel jobs"
              value={field.value ?? ''}
              onChange={(e) => {
                field.onChange(e)
                // The minimum must not exceed the new maximum
                trigger('keda.min_replica_count')
              }}
              hint="Maximum number of jobs running at the same time. KEDA starts one job per pending event."
              error={error?.message}
            />
          )}
        />
        <Controller
          name="keda.min_replica_count"
          control={control}
          rules={{
            validate: (value, formValues) =>
              !isKedaTrigger(formValues) || validateJobKedaMinReplicaCount(value, formValues.keda?.max_replica_count),
          }}
          render={({ field, fieldState: { error } }) => (
            <InputText
              type="number"
              name={field.name}
              label="Min jobs kept running (optional)"
              value={field.value ?? ''}
              onChange={field.onChange}
              hint="Jobs kept running even without events: the job must then wait for work instead of exiting. Default: 0"
              error={error?.message}
            />
          )}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Controller
          name="keda.successful_jobs_history_limit"
          control={control}
          rules={{
            validate: (value, formValues) => !isKedaTrigger(formValues) || validateJobKedaHistoryLimit(value),
          }}
          render={({ field, fieldState: { error } }) => (
            <InputText
              type="number"
              name={field.name}
              label="Successful jobs kept (optional)"
              value={field.value ?? ''}
              onChange={field.onChange}
              hint="Finished successful jobs kept for inspection. Default: 1"
              error={error?.message}
            />
          )}
        />
        <Controller
          name="keda.failed_jobs_history_limit"
          control={control}
          rules={{
            validate: (value, formValues) => !isKedaTrigger(formValues) || validateJobKedaHistoryLimit(value),
          }}
          render={({ field, fieldState: { error } }) => (
            <InputText
              type="number"
              name={field.name}
              label="Failed jobs kept (optional)"
              value={field.value ?? ''}
              onChange={field.onChange}
              hint="Failed jobs kept for inspection. Default: 1"
              error={error?.message}
            />
          )}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Controller
          name="keda.scaling_strategy"
          control={control}
          render={({ field }) => (
            <InputSelect
              label="Scaling strategy"
              options={SCALING_STRATEGY_OPTIONS}
              value={field.value || 'DEFAULT'}
              onChange={field.onChange}
              hint="How KEDA counts the jobs to start from the pending events and the jobs already running"
            />
          )}
        />
        <Controller
          name="keda.multiple_scalers_calculation"
          control={control}
          render={({ field }) => (
            <InputSelect
              label="Multiple scalers calculation"
              options={MULTIPLE_SCALERS_CALCULATION_OPTIONS}
              value={field.value || 'MAX'}
              onChange={field.onChange}
              hint="How the pending events of several scalers are combined. Default: Max"
            />
          )}
        />
      </div>

      <KedaScalerListFields
        control={scalersControl}
        scalersFieldArray={scalersFieldArray}
        // Only while KEDA runs the job: the scalers are not sent with a cron schedule
        isCompleteRowRequired={(formValues) => formValues['trigger'] === 'KEDA'}
      />
    </>
  )
}

export default JobKedaTriggerFields
