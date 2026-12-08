import * as Collapsible from '@radix-ui/react-collapsible'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { type JobLifecycleTypeEnum, type Organization } from 'qovery-typescript-axios'
import { type FormEventHandler, useEffect, useId, useState } from 'react'
import { FormProvider, useForm, useFormContext } from 'react-hook-form'
import { match } from 'ts-pattern'
import {
  AnnotationSetting,
  ContainerRegistryCreateEditModal,
  GitRepositorySettings,
  LabelSetting,
  useOrganization,
} from '@qovery/domains/organizations/feature'
import { type Job } from '@qovery/domains/services/data-access'
import {
  AutoDeploySetting,
  BuildSettings,
  EntrypointCmdInputs,
  GeneralSetting,
  JobGeneralSettings,
} from '@qovery/domains/services/feature'
import { serviceTemplates } from '@qovery/domains/services/feature'
import { ServiceTypeEnum } from '@qovery/shared/enums'
import { type JobGeneralData } from '@qovery/shared/interfaces'
import { Button, FunnelFlowBody, Heading, Icon, RadioGroup, Section, useModal } from '@qovery/shared/ui'
import { parseCmd } from '@qovery/shared/util-js'
import { findTemplateData } from '../job-create-utils/job-create-utils'
import {
  type JobCreationType,
  getDefaultJobIconUri,
  hasDockerfileStep,
  toServiceJobType,
  useJobCreateContext,
} from '../job-creation-flow'

export interface StepGeneralContentProps {
  jobType: JobCreationType
  templateType?: JobLifecycleTypeEnum
  onSubmit: FormEventHandler<HTMLFormElement>
  organization?: Organization
  // Set when the user chooses when the job runs: templates set up lifecycle jobs
  jobTypeSetting?: JobTypeSettingProps
}

const JOB_TYPE_OPTIONS: { value: JobCreationType; label: string; description: string }[] = [
  {
    value: 'CRON',
    label: 'On a schedule (Cron)',
    description: 'Runs at the times set by a cron expression.',
  },
  {
    value: 'LIFECYCLE',
    label: 'On environment changes (Lifecycle)',
    description: 'Runs when the environment is deployed, stopped or deleted.',
  },
  {
    value: 'KEDA',
    label: 'On queue or metric activity (KEDA)',
    description: 'Runs for the messages of a queue or a stream, or when a metric crosses a threshold.',
  },
]

export interface JobTypeSettingProps {
  jobType: JobCreationType
  onChange: (jobType: JobCreationType) => void
  isKedaEnabled: boolean
}

// KEDA stays visible on a cluster without it, so that users find out that the option exists
export function JobTypeSetting({ jobType, onChange, isKedaEnabled }: JobTypeSettingProps) {
  const titleId = useId()
  const kedaHintId = useId()

  return (
    <Section className="gap-4">
      <Heading id={titleId}>When should this job run?</Heading>
      <RadioGroup.Root
        aria-labelledby={titleId}
        value={jobType}
        onValueChange={(value) => onChange(value as JobCreationType)}
        className="flex flex-col gap-3"
      >
        {JOB_TYPE_OPTIONS.map((option) => {
          const isDisabled = option.value === 'KEDA' && !isKedaEnabled
          return (
            <label
              key={option.value}
              className={`flex items-start gap-3 ${isDisabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
            >
              <RadioGroup.Item
                value={option.value}
                disabled={isDisabled}
                aria-describedby={isDisabled ? kedaHintId : undefined}
                className="mt-0.5 shrink-0"
              />
              <span className="flex flex-col gap-0.5 text-sm">
                <span className="font-medium text-neutral">{option.label}</span>
                <span className="text-neutral-subtle">{option.description}</span>
                {isDisabled && (
                  <span id={kedaHintId} className="text-neutral-subtle">
                    <Icon iconName="circle-info" iconStyle="regular" className="mr-1" />
                    Enable KEDA on this cluster to use this option.
                  </span>
                )}
              </span>
            </label>
          )
        })}
      </RadioGroup.Root>
    </Section>
  )
}

export function StepGeneral() {
  const {
    setGeneralData,
    generalData,
    dockerfileForm,
    setCurrentStep,
    jobType,
    setJobType,
    isJobTypeSelectable,
    isKedaEnabled,
    setSourceType,
    templateType,
    jobURL,
  } = useJobCreateContext()

  const { organizationId = '', projectId = '', environmentId = '' } = useParams({ strict: false })
  const navigate = useNavigate()

  const { data: organization } = useOrganization({ organizationId, suspense: true })

  useEffect(() => {
    setCurrentStep('general')
  }, [setCurrentStep])

  const methods = useForm<JobGeneralData>({
    defaultValues: {
      auto_deploy: true,
      template_type: templateType,
      ...generalData,
    },
    mode: 'onChange',
  })

  // The steps of the flow follow the source: a lifecycle job built from Git has a Dockerfile step
  const watchServiceType = methods.watch('serviceType')
  useEffect(() => {
    setSourceType(watchServiceType)
  }, [setSourceType, watchServiceType])

  const onSubmit = methods.handleSubmit(async (data) => {
    const cloneData = {
      ...data,
    }

    if (data.is_public_repository) {
      cloneData.auto_deploy = false
    }

    if (data.cmd_arguments) {
      cloneData.cmd = parseCmd(data.cmd_arguments)
    }

    if (data.serviceType === 'CONTAINER') {
      dockerfileForm.setValue('dockerfile_path', undefined)
      dockerfileForm.setValue('dockerfile_raw', undefined)
      dockerfileForm.setValue('docker_target_build_stage', undefined)
    }

    // A lifecycle job takes its Dockerfile from the next step and its commands from its triggers: drop what a
    // scheduled job asked for here, before the user switched to a lifecycle job
    if (jobType === 'LIFECYCLE') {
      cloneData.dockerfile_path = undefined
      cloneData.docker_target_build_stage = undefined
      cloneData.image_entry_point = undefined
      cloneData.cmd_arguments = undefined
      cloneData.cmd = undefined
    }
    setGeneralData(cloneData)

    if (hasDockerfileStep(jobType, data.serviceType)) {
      navigate({
        to: jobURL + '/dockerfile',
        params: { organizationId, projectId, environmentId },
      })
    } else {
      navigate({
        to: jobURL + '/configure',
        params: { organizationId, projectId, environmentId },
      })
    }
  })

  return (
    <FunnelFlowBody>
      <FormProvider {...methods}>
        <StepGeneralContent
          organization={organization}
          onSubmit={onSubmit}
          jobType={jobType}
          templateType={templateType}
          jobTypeSetting={isJobTypeSelectable ? { jobType, onChange: setJobType, isKedaEnabled } : undefined}
        />
      </FormProvider>
    </FunnelFlowBody>
  )
}

function StepGeneralContent(props: StepGeneralContentProps) {
  const { organizationId = '', environmentId = '', projectId = '' } = useParams({ strict: false })
  const { template, option } = useSearch({ strict: false })
  const [openExtraAttributes, setOpenExtraAttributes] = useState(false)
  const { openModal, closeModal } = useModal()
  const navigate = useNavigate()
  const { formState, watch } = useFormContext<JobGeneralData>()
  const watchServiceType = watch('serviceType')
  const watchIsPublicRepository = watch('is_public_repository')

  // NOTE: Validation corner case where git settings can be in loading state
  const isGitSettingsValid = watchServiceType === 'APPLICATION' ? watch('branch') : true

  const isTemplate = template !== undefined

  const dataTemplate = serviceTemplates.find((service) => service.slug === template)
  const dataOptionTemplate = option !== 'current' ? findTemplateData(template, option) : null

  return (
    <Section>
      {isTemplate ? (
        <div className="mb-10">
          <Heading className="mb-2">
            {dataTemplate?.title} {dataOptionTemplate?.title ? `- ${dataOptionTemplate?.title}` : ''}
          </Heading>
          <p className="text-sm text-neutral-subtle">
            {match(props.templateType)
              .with(
                'TERRAFORM',
                'CLOUDFORMATION',
                () =>
                  'These general settings allow you to set up the service name, its source and deployment parameters.'
              )
              .with(
                'GENERIC',
                undefined,
                () => 'General settings allow you to set up your lifecycle name with our git repository settings.'
              )
              .exhaustive()}
          </p>
        </div>
      ) : (
        <>
          <Heading className="mb-2">Job information</Heading>
          <p className="mb-10 text-sm text-neutral-subtle">
            General settings allow you to set up your job name, when it runs, and its git repository or container
            settings.
          </p>
        </>
      )}

      <form className="space-y-10" onSubmit={props.onSubmit}>
        {props.jobTypeSetting && <JobTypeSetting {...props.jobTypeSetting} />}

        <Section className="gap-4">
          <Heading>General</Heading>
          <GeneralSetting
            label="Service name"
            defaultIconUri={getDefaultJobIconUri(props.jobType)}
            service={match(toServiceJobType(props.jobType))
              .with(
                ServiceTypeEnum.LIFECYCLE_JOB,
                (): Job => ({
                  id: '',
                  name: '',
                  environment: {
                    id: '',
                  },
                  service_type: 'JOB',
                  serviceType: 'JOB',
                  job_type: 'LIFECYCLE',
                  auto_preview: false,
                  maximum_cpu: 0,
                  maximum_memory: 0,
                  maximum_gpu: 0,
                  cpu: 0,
                  memory: 0,
                  gpu: 0,
                  created_at: '',
                  healthchecks: {},
                  icon_uri: 'app://qovery-console/lifecycle-job',
                  source: { docker: {} },
                  schedule: { lifecycle_type: props.templateType },
                })
              )
              .with(
                ServiceTypeEnum.CRON_JOB,
                (): Job => ({
                  id: '',
                  name: '',
                  environment: {
                    id: '',
                  },
                  service_type: 'JOB',
                  serviceType: 'JOB',
                  job_type: 'CRON',
                  auto_preview: false,
                  maximum_cpu: 0,
                  maximum_memory: 0,
                  maximum_gpu: 0,
                  cpu: 0,
                  memory: 0,
                  gpu: 0,
                  created_at: '',
                  healthchecks: {},
                  icon_uri: 'app://qovery-console/cron-job',
                  source: { docker: {} },
                  schedule: { cronjob: { timezone: '', scheduled_at: '' } },
                })
              )
              .exhaustive()}
          />
        </Section>

        <Section className="gap-4">
          <Heading>Source</Heading>
          <JobGeneralSettings
            jobType={toServiceJobType(props.jobType)}
            organization={props.organization}
            isEdition={false}
            openContainerRegistryCreateEditModal={() =>
              openModal({
                content: (
                  <ContainerRegistryCreateEditModal
                    organizationId={props.organization?.id ?? ''}
                    onClose={() => {
                      closeModal()
                    }}
                  />
                ),
                options: {
                  fakeModal: true,
                  width: 680,
                },
              })
            }
            renderGitRepositorySettings={({ organizationId, rootPathLabel, rootPathHint }) => (
              <GitRepositorySettings
                gitDisabled={false}
                organizationId={organizationId}
                rootPathLabel={rootPathLabel}
                rootPathHint={rootPathHint}
              />
            )}
            rootPathLabel={match(props.templateType)
              .with('CLOUDFORMATION', () => 'Template folder path')
              .with('TERRAFORM', () => 'Manifest folder path')
              .with('GENERIC', undefined, () => undefined)
              .exhaustive()}
            rootPathHint={match(props.templateType)
              .with('CLOUDFORMATION', () => 'Provide the folder path in the repository where the template is located')
              .with('TERRAFORM', () => 'Provide the folder path in the repository where the manifest is located')
              .with('GENERIC', undefined, () => undefined)
              .exhaustive()}
          />
        </Section>

        {watchServiceType && (
          <Section className="gap-4">
            <Heading>{watchServiceType === ServiceTypeEnum.APPLICATION ? 'Build and deploy' : 'Deploy'}</Heading>
            {watchServiceType === ServiceTypeEnum.APPLICATION && props.jobType !== 'LIFECYCLE' && <BuildSettings />}
            {props.jobType !== 'LIFECYCLE' && <EntrypointCmdInputs />}
            {!watchIsPublicRepository && (
              <AutoDeploySetting
                source={watchServiceType === ServiceTypeEnum.CONTAINER ? 'CONTAINER_REGISTRY' : 'GIT'}
              />
            )}
          </Section>
        )}

        <Collapsible.Root open={openExtraAttributes} onOpenChange={setOpenExtraAttributes} asChild>
          <Section className="gap-4">
            <div className="flex justify-between">
              <Heading>Extra labels/annotations</Heading>
              <Collapsible.Trigger className="flex items-center gap-2 text-sm font-medium">
                {openExtraAttributes ? (
                  <>
                    Hide <Icon iconName="chevron-up" />
                  </>
                ) : (
                  <>
                    Show <Icon iconName="chevron-down" />
                  </>
                )}
              </Collapsible.Trigger>
            </div>{' '}
            <Collapsible.Content className="flex flex-col gap-4">
              <LabelSetting />
              <AnnotationSetting />
            </Collapsible.Content>
          </Section>
        </Collapsible.Root>

        <div className="flex justify-between">
          <Button
            onClick={() =>
              navigate({
                to: '/organization/$organizationId/project/$projectId/environment/$environmentId/service/new',
                params: { organizationId, projectId, environmentId },
              })
            }
            type="button"
            size="lg"
            variant="plain"
          >
            Cancel
          </Button>
          <Button
            data-testid="button-submit"
            type="submit"
            disabled={!(formState.isValid && isGitSettingsValid)}
            size="lg"
          >
            Continue
          </Button>
        </div>
      </form>
    </Section>
  )
}
