import { type ApplicationGitRepository } from 'qovery-typescript-axios'
import { useFormContext } from 'react-hook-form'
import { EditGitRepositorySettings, GitRepositorySettings } from '@qovery/domains/organizations/feature'
import { GeneralContainerSettings, ServiceSourceSetting } from '@qovery/domains/services/feature'

export interface EditServiceSourceSettingsProps {
  organizationId: string
  storedGitRepository?: ApplicationGitRepository
  rootPathLabel?: string
  rootPathHint?: string
  disabled?: boolean
  openContainerRegistryCreateEditModal: () => void
}

export function EditServiceSourceSettings({
  organizationId,
  storedGitRepository,
  rootPathLabel,
  rootPathHint,
  disabled,
  openContainerRegistryCreateEditModal,
}: EditServiceSourceSettingsProps) {
  const { watch, setValue } = useFormContext()
  const isGitSelected = watch('serviceType') === 'APPLICATION'
  // A Git draft kept across a source change would be saved with the stored repository, or with the image
  const clearGitDraft = () =>
    [
      'is_public_repository',
      'provider',
      'repository',
      'branch',
      'git_token_id',
      'git_token_name',
      'git_repository',
    ].forEach((field) => setValue(field, undefined))

  return (
    <>
      <ServiceSourceSetting disabled={disabled} onChange={clearGitDraft} />
      {!isGitSelected ? (
        <GeneralContainerSettings
          organizationId={organizationId}
          isSetting
          openContainerRegistryCreateEditModal={openContainerRegistryCreateEditModal}
        />
      ) : storedGitRepository ? (
        <EditGitRepositorySettings
          organizationId={organizationId}
          gitRepository={storedGitRepository}
          rootPathLabel={rootPathLabel}
          rootPathHint={rootPathHint}
        />
      ) : (
        <GitRepositorySettings
          gitDisabled={false}
          organizationId={organizationId}
          rootPathLabel={rootPathLabel}
          rootPathHint={rootPathHint}
        />
      )}
    </>
  )
}
