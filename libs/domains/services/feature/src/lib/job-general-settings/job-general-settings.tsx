import { type Organization } from 'qovery-typescript-axios'
import { type ReactNode } from 'react'
import { useFormContext } from 'react-hook-form'
import { type JobType } from '@qovery/shared/enums'
import { type JobGeneralData } from '@qovery/shared/interfaces'
import { BlockContent, InputSelect } from '@qovery/shared/ui'
import { GeneralContainerSettings } from '../general-container-settings/general-container-settings'
import { ServiceSourceSetting } from '../service-source-setting/service-source-setting'

export interface JobGeneralSettingProps {
  organization?: Organization
  jobType: JobType
  isEdition?: boolean
  rootPathLabel?: string
  rootPathHint?: string
  openContainerRegistryCreateEditModal?: () => void
  renderEditGitSettings?: () => ReactNode
  renderGitRepositorySettings?: (options: {
    organizationId: string
    rootPathLabel?: string
    rootPathHint?: string
  }) => ReactNode
}

export function JobGeneralSettings(props: JobGeneralSettingProps) {
  const { watch } = useFormContext<JobGeneralData>()
  const watchServiceType = watch('serviceType')
  const watchTemplateType = watch('template_type')
  const organizationId = props.organization?.id

  return (
    <>
      {!props.isEdition && <ServiceSourceSetting disabled={!!watchTemplateType} />}
      {watchServiceType && (
        <>
          {watchServiceType === 'APPLICATION' &&
            (props.isEdition ? (
              <div data-testid="git-fields">
                {props.renderEditGitSettings?.()}
                <BlockContent title="Build & deploy">
                  <InputSelect
                    dataTestId="input-select-mode"
                    label="Mode"
                    options={[{ label: 'Docker', value: 'DOCKER' }]}
                    value="DOCKER"
                    disabled
                  />
                </BlockContent>
              </div>
            ) : (
              props.renderGitRepositorySettings?.({
                organizationId: props.organization?.id ?? '',
                rootPathLabel: props.rootPathLabel,
                rootPathHint: props.rootPathHint,
              })
            ))}

          {watchServiceType === 'CONTAINER' &&
            (props.isEdition ? (
              <div data-testid="container-fields">
                <BlockContent title="Container Settings" classNameContent="space-y-4">
                  {organizationId ? (
                    <GeneralContainerSettings
                      organizationId={organizationId}
                      isSetting
                      openContainerRegistryCreateEditModal={
                        props.openContainerRegistryCreateEditModal ?? (() => undefined)
                      }
                    />
                  ) : null}
                </BlockContent>
              </div>
            ) : (
              <div data-testid="container-fields" className="space-y-4">
                {organizationId ? (
                  <GeneralContainerSettings
                    organizationId={organizationId}
                    isSetting={props.isEdition}
                    openContainerRegistryCreateEditModal={
                      props.openContainerRegistryCreateEditModal ?? (() => undefined)
                    }
                  />
                ) : null}
              </div>
            ))}
        </>
      )}
    </>
  )
}

export default JobGeneralSettings
