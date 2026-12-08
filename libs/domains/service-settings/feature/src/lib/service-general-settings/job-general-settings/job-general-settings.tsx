import { BuildModeEnum, type Organization } from 'qovery-typescript-axios'
import { Controller, useFormContext } from 'react-hook-form'
import { match } from 'ts-pattern'
import { AnnotationSetting, LabelSetting } from '@qovery/domains/organizations/feature'
import { type Job } from '@qovery/domains/services/data-access'
import { AutoDeploySection, BuildSettings, EntrypointCmdInputs, GeneralSetting } from '@qovery/domains/services/feature'
import { isJobGitSource } from '@qovery/shared/enums'
import { Heading, InputSelect, InputText, Section } from '@qovery/shared/ui'
import { upperCaseFirstLetter } from '@qovery/shared/util-js'
import { EditServiceSourceSettings } from '../edit-service-source-settings/edit-service-source-settings'

const buildModeItems = Object.values(BuildModeEnum).map((value) => ({
  label: upperCaseFirstLetter(value),
  value,
}))

export interface JobGeneralSettingsProps {
  service: Job
  organization: Organization
  openContainerRegistryCreateEditModal: () => void
}

export function JobGeneralSettings({
  service,
  organization,
  openContainerRegistryCreateEditModal,
}: JobGeneralSettingsProps) {
  const { control, watch } = useFormContext()
  const isLifecycleJob = service.job_type === 'LIFECYCLE'
  const lifecycleType = service.job_type === 'LIFECYCLE' ? service.schedule.lifecycle_type : undefined
  const isGitSelected = watch('serviceType') === 'APPLICATION'
  const isGitStored = isJobGitSource(service.source)
  // As at creation, a job built from a template keeps its Git source
  const isSourceLocked = lifecycleType === 'CLOUDFORMATION' || lifecycleType === 'TERRAFORM'

  const buildContent = (
    <>
      {!isLifecycleJob && (
        <Controller
          name="build_mode"
          control={control}
          render={({ field, fieldState: { error } }) => (
            <InputSelect
              dataTestId="input-select-mode"
              label="Mode"
              options={buildModeItems}
              onChange={field.onChange}
              value={field.value}
              error={error?.message}
              disabled
            />
          )}
        />
      )}

      {!isLifecycleJob && (
        <>
          <Controller
            name="dockerfile_path"
            control={control}
            render={({ field, fieldState: { error } }) => (
              <InputText
                dataTestId="input-text-dockerfile"
                name={field.name}
                onChange={field.onChange}
                value={field.value}
                label="Dockerfile path"
                error={error?.message}
              />
            )}
          />
          <Controller
            name="docker_target_build_stage"
            control={control}
            render={({ field, fieldState: { error } }) => (
              <InputText
                name={field.name}
                onChange={field.onChange}
                value={field.value}
                label="Dockerfile stage (optional)"
                error={error?.message}
                hint="Specify the target stage to build in a multi-stage Dockerfile"
              />
            )}
          />
        </>
      )}
    </>
  )

  return (
    <>
      <Section className="gap-4">
        <Heading>General</Heading>
        <GeneralSetting label="Service name" service={service} />
      </Section>

      <Section className="gap-4">
        <Heading>Source</Heading>
        <EditServiceSourceSettings
          organizationId={organization.id}
          storedGitRepository={isJobGitSource(service.source) ? service.source.docker?.git_repository : undefined}
          rootPathLabel={match(lifecycleType)
            .with('CLOUDFORMATION', () => 'Template folder path')
            .with('TERRAFORM', () => 'Manifest folder path')
            .with('GENERIC', undefined, () => undefined)
            .exhaustive()}
          rootPathHint={match(lifecycleType)
            .with('CLOUDFORMATION', () => 'Provide the folder path in the repository where the template is located')
            .with('TERRAFORM', () => 'Provide the folder path in the repository where the manifest is located')
            .with('GENERIC', undefined, () => undefined)
            .exhaustive()}
          disabled={isSourceLocked}
          openContainerRegistryCreateEditModal={openContainerRegistryCreateEditModal}
        />
      </Section>

      <Section className="gap-4">
        <Heading>{isGitSelected ? 'Build and deploy' : 'Deploy'}</Heading>
        {isGitSelected && (isGitStored ? buildContent : <BuildSettings />)}
        {service.job_type === 'CRON' && <EntrypointCmdInputs />}
        {isGitSelected === isGitStored && (
          <AutoDeploySection serviceId={service.id} source={isGitStored ? 'GIT' : 'CONTAINER_REGISTRY'} />
        )}
      </Section>

      <Section className="gap-4">
        <Heading>Extra labels/annotations</Heading>
        <LabelSetting />
        <AnnotationSetting />
      </Section>
    </>
  )
}

export default JobGeneralSettings
