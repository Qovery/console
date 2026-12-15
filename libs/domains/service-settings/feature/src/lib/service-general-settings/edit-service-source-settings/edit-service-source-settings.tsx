import { type ApplicationGitRepository } from 'qovery-typescript-axios'
import { useFormContext } from 'react-hook-form'
import { P, match } from 'ts-pattern'
import { EditGitRepositorySettings, GitRepositorySettings } from '@qovery/domains/organizations/feature'
import { GeneralContainerSettings, ServiceSourceSetting } from '@qovery/domains/services/feature'

// A Git draft kept across a source change would be saved with the stored repository, or with the image
const GIT_DRAFT_FIELDS = [
  'is_public_repository',
  'provider',
  'repository',
  'branch',
  'root_path',
  'git_token_id',
  'git_token_name',
  'git_repository',
]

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
  const clearGitDraft = () => GIT_DRAFT_FIELDS.forEach((field) => setValue(field, undefined))

  return (
    <>
      <ServiceSourceSetting disabled={disabled} onChange={clearGitDraft} />
      {match({ isGitSelected, storedGitRepository })
        .with({ isGitSelected: false }, () => (
          <GeneralContainerSettings
            organizationId={organizationId}
            isSetting
            openContainerRegistryCreateEditModal={openContainerRegistryCreateEditModal}
          />
        ))
        .with({ storedGitRepository: P.not(P.nullish) }, ({ storedGitRepository: gitRepository }) => (
          <EditGitRepositorySettings
            organizationId={organizationId}
            gitRepository={gitRepository}
            rootPathLabel={rootPathLabel}
            rootPathHint={rootPathHint}
          />
        ))
        .otherwise(() => (
          <GitRepositorySettings
            gitDisabled={false}
            organizationId={organizationId}
            rootPathLabel={rootPathLabel}
            rootPathHint={rootPathHint}
          />
        ))}
    </>
  )
}
