import { useParams } from '@tanstack/react-router'
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import cronstrue from 'cronstrue'
import { Controller, useFormContext } from 'react-hook-form'
import { useCluster } from '@qovery/domains/clusters/feature'
import { useEnvironment } from '@qovery/domains/environments/feature'
import { EntrypointCmdInputs, TimezoneSetting } from '@qovery/domains/services/feature'
import { type JobType, ServiceTypeEnum } from '@qovery/shared/enums'
import { type JobConfigureData } from '@qovery/shared/interfaces'
import { Callout, EnableBox, ExternalLink, Heading, Icon, InputSelect, InputText, Section } from '@qovery/shared/ui'
import { formatCronExpression } from '@qovery/shared/util-js'
import { JobKedaTriggerFields } from './job-keda-trigger-fields'

const TRIGGER_OPTIONS = [
  { label: 'Cron schedule', value: 'CRON' },
  { label: 'Event-driven (KEDA)', value: 'KEDA' },
]

export interface JobConfigurationFormProps {
  jobType: JobType
  // Set by the creation flows, where the trigger is chosen on the general step: it can't be changed here
  fixedTrigger?: 'CRON' | 'KEDA'
  // The trigger of the job as last saved. Leaving KEDA deletes its scalers, so the warning follows what is saved,
  // not what the form started with
  savedTrigger?: 'CRON' | 'KEDA'
}

export function JobConfigurationForm(props: JobConfigurationFormProps) {
  const { control, watch, trigger } = useFormContext<JobConfigureData>()
  const { organizationId = '', environmentId = '' } = useParams({ strict: false })
  const { data: environment } = useEnvironment({ environmentId })
  const { data: cluster } = useCluster({ organizationId, clusterId: environment?.cluster_id ?? '' })

  const watchSchedule = watch('schedule')
  const watchTimezone = watch('timezone') ?? 'Etc/UTC'
  const watchMaxDuration = watch('max_duration')
  const isKedaTrigger = watch('trigger') === 'KEDA'
  // A job already run by KEDA keeps the choice, so that its settings stay visible
  const canChooseTrigger = !props.fixedTrigger && (Boolean(cluster?.keda?.enabled) || props.savedTrigger === 'KEDA')

  return (
    <>
      {props.jobType === ServiceTypeEnum.CRON_JOB ? (
        <Section className="gap-4">
          <div className="flex justify-between">
            <Heading>{canChooseTrigger ? 'Trigger' : isKedaTrigger ? 'KEDA' : 'CRON'}</Heading>
            {isKedaTrigger ? (
              <ExternalLink href="https://keda.sh/docs/2.19/reference/scaledjob-spec/" size="sm">
                KEDA ScaledJob reference
              </ExternalLink>
            ) : (
              <ExternalLink href="https://crontab.guru" size="sm">
                CRON expression builder
              </ExternalLink>
            )}
          </div>
          {canChooseTrigger && (
            <Controller
              name="trigger"
              control={control}
              render={({ field }) => (
                <InputSelect
                  label="Run this job"
                  options={TRIGGER_OPTIONS}
                  value={field.value || 'CRON'}
                  onChange={(value) => {
                    field.onChange(value)
                    // The rules of the cron and KEDA fields depend on the trigger
                    trigger(['schedule', 'keda'])
                  }}
                  hint={
                    isKedaTrigger
                      ? 'KEDA polls the scalers and starts one job per pending event'
                      : 'Run the job at the times of a cron expression'
                  }
                />
              )}
            />
          )}
          {props.fixedTrigger === 'KEDA' && (
            <p className="text-sm text-neutral-subtle">KEDA polls the scalers and starts one job per pending event.</p>
          )}
          {props.savedTrigger === 'KEDA' && !isKedaTrigger && (
            <Callout.Root color="yellow">
              <Callout.Icon>
                <Icon iconName="triangle-exclamation" iconStyle="regular" />
              </Callout.Icon>
              <Callout.Text>Saving deletes the KEDA settings and scalers of this job.</Callout.Text>
            </Callout.Root>
          )}
          {isKedaTrigger ? (
            <JobKedaTriggerFields />
          ) : (
            <>
              <Controller
                name="schedule"
                control={control}
                rules={{
                  validate: (value, formValues) => {
                    if (formValues.trigger === 'KEDA') return true
                    if (!value) return 'Value required'
                    return (
                      cronstrue.toString(value, { throwExceptionOnParseError: false }).indexOf('An error') === -1 ||
                      'Invalid cron expression'
                    )
                  },
                }}
                render={({ field, fieldState: { error } }) => (
                  <InputText
                    name={field.name}
                    onChange={field.onChange}
                    value={field.value}
                    label="Schedule - Cron expression"
                    hint={
                      formatCronExpression(watchSchedule)
                        ? formatCronExpression(watchSchedule) + ` (${watchTimezone})`
                        : ''
                    }
                    error={error?.message}
                  />
                )}
              />
              <TimezoneSetting />
            </>
          )}
        </Section>
      ) : (
        <Section className="space-y-4">
          <div>
            <Heading>Events</Heading>
            <p className="text-sm text-neutral-subtle">
              Select one or more event where the job should be executed and the command to execute.
            </p>
          </div>

          <div className="space-y-4">
            <Controller
              name="on_start.enabled"
              control={control}
              render={({ field }) => (
                <EnableBox
                  className="flex flex-col gap-4"
                  checked={field.value}
                  title="Deploy"
                  name="on_start"
                  description="Execute this job when the environment/job is deployed or re-deployed"
                  setChecked={field.onChange}
                >
                  <EntrypointCmdInputs
                    cmdArgumentsFieldName="on_start.arguments_string"
                    imageEntryPointFieldName="on_start.entrypoint"
                  />
                </EnableBox>
              )}
            />

            <Controller
              name="on_stop.enabled"
              control={control}
              render={({ field }) => (
                <EnableBox
                  className="flex flex-col gap-4"
                  checked={field.value}
                  title="Stop"
                  name="on_stop"
                  description="Execute this job when the environment/job stops"
                  setChecked={field.onChange}
                >
                  <EntrypointCmdInputs
                    cmdArgumentsFieldName="on_stop.arguments_string"
                    imageEntryPointFieldName="on_stop.entrypoint"
                  />
                </EnableBox>
              )}
            />

            <Controller
              name="on_delete.enabled"
              control={control}
              render={({ field }) => (
                <EnableBox
                  className="flex flex-col gap-4"
                  checked={field.value}
                  title="Delete"
                  name="on_delete"
                  description="Execute this job when the environment/job is uninstalled or deleted"
                  setChecked={field.onChange}
                >
                  <EntrypointCmdInputs
                    cmdArgumentsFieldName="on_delete.arguments_string"
                    imageEntryPointFieldName="on_delete.entrypoint"
                  />
                </EnableBox>
              )}
            />
          </div>
        </Section>
      )}

      <Section className="gap-4">
        <Heading>Execution behaviour</Heading>
        <Controller
          name="nb_restarts"
          control={control}
          rules={{
            required: 'Value required',
          }}
          render={({ field, fieldState: { error } }) => (
            <InputText
              type="number"
              name={field.name}
              onChange={field.onChange}
              value={field.value}
              label="Number of restarts"
              hint="Maximum number of restarts allowed in case of job failure (0 means no failure). Restarts follow an exponential re-try policy (after 10s, 20s, 40s ... capped at six minutes)"
              error={error?.message}
            />
          )}
        />

        <Controller
          name="max_duration"
          control={control}
          rules={{
            required: 'Value required',
          }}
          render={({ field, fieldState: { error } }) => (
            <InputText
              type="number"
              name={field.name}
              onChange={field.onChange}
              value={field.value}
              label="Max duration in seconds"
              hint="Maximum duration allowed for the job to run before killing it and mark it as failed"
              error={error?.message}
            />
          )}
        />

        {watchMaxDuration && watchMaxDuration > 3600 && (
          <Callout.Root color="yellow">
            <Callout.Icon>
              <Icon iconName="triangle-exclamation" iconStyle="regular" />
            </Callout.Icon>
            <Callout.Text>
              If your job duration exceeds one hour, it may be forced shut down during the cloud provider's maintenance
              window.
            </Callout.Text>
          </Callout.Root>
        )}

        <Controller
          name="port"
          control={control}
          render={({ field, fieldState: { error } }) => (
            <InputText
              type="number"
              name={field.name}
              onChange={field.onChange}
              value={field.value}
              label="Port"
              hint="Port where to run readiness and liveliness probes checks. The port will not be exposed externally"
              error={error?.message}
            />
          )}
        />
      </Section>
    </>
  )
}
