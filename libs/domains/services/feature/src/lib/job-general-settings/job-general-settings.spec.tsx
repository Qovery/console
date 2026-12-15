import { wrapWithReactHookForm } from '__tests__/utils/wrap-with-react-hook-form'
import selectEvent from 'react-select-event'
import { ServiceTypeEnum } from '@qovery/shared/enums'
import { organizationFactoryMock } from '@qovery/shared/factories'
import { type JobGeneralData } from '@qovery/shared/interfaces'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { JobGeneralSettings } from './job-general-settings'

jest.mock('../general-container-settings/general-container-settings', () => ({
  GeneralContainerSettings: () => <div>Container registry settings</div>,
}))

describe('JobGeneralSettings', () => {
  const organization = organizationFactoryMock(1)[0]

  const renderCreation = (defaultValues: Partial<JobGeneralData> = {}) =>
    renderWithProviders(
      wrapWithReactHookForm(
        <JobGeneralSettings
          jobType={ServiceTypeEnum.CRON_JOB}
          organization={organization}
          isEdition={false}
          renderGitRepositorySettings={() => <div>Git repository settings</div>}
        />,
        { defaultValues }
      )
    )

  it('should ask for a source before showing its settings', () => {
    renderCreation()

    expect(screen.getByLabelText('Application source')).toBeEnabled()
    expect(screen.queryByText('Git repository settings')).not.toBeInTheDocument()
    expect(screen.queryByText('Container registry settings')).not.toBeInTheDocument()
  })

  it('should show the settings of the selected source', async () => {
    renderCreation()

    await selectEvent.select(screen.getByLabelText('Application source'), 'Git provider', {
      container: document.body,
    })
    expect(screen.getByText('Git repository settings')).toBeInTheDocument()
    expect(screen.queryByText('Container registry settings')).not.toBeInTheDocument()

    await selectEvent.select(screen.getByLabelText('Application source'), 'Container Registry', {
      container: document.body,
    })
    expect(screen.getByText('Container registry settings')).toBeInTheDocument()
    expect(screen.queryByText('Git repository settings')).not.toBeInTheDocument()
  })

  it('should lock the source of a job created from a template', () => {
    renderCreation({ serviceType: 'APPLICATION', template_type: 'TERRAFORM' })

    expect(screen.getByLabelText('Application source')).toBeDisabled()
    expect(screen.getByText('Git repository settings')).toBeInTheDocument()
  })
})
