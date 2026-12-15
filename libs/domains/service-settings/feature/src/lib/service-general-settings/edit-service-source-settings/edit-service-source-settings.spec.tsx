import { wrapWithReactHookForm } from '__tests__/utils/wrap-with-react-hook-form'
import { useFormContext } from 'react-hook-form'
import selectEvent from 'react-select-event'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { EditServiceSourceSettings } from './edit-service-source-settings'

jest.mock('@qovery/domains/organizations/feature', () => ({
  EditGitRepositorySettings: () => <div>Stored Git repository</div>,
  GitRepositorySettings: () => <div>Git repository picker</div>,
}))

jest.mock('@qovery/domains/services/feature', () => ({
  ...jest.requireActual('@qovery/domains/services/feature'),
  GeneralContainerSettings: () => <div>Container registry settings</div>,
}))

const gitDraft = {
  is_public_repository: true,
  provider: 'GITHUB',
  repository: 'https://github.com/qovery/public.git',
  branch: 'main',
  root_path: '/apps/api',
  git_token_id: 'token-id',
  git_token_name: 'Deploy token',
  git_repository: { url: 'https://github.com/qovery/api.git' },
}

function GitDraftProbe() {
  const values = useFormContext().watch()

  return (
    <output>
      {Object.keys(gitDraft)
        .filter((field) => values[field] !== undefined)
        .join(' ')}
    </output>
  )
}

describe('EditServiceSourceSettings', () => {
  const renderSettings = () =>
    renderWithProviders(
      wrapWithReactHookForm(
        <>
          <EditServiceSourceSettings organizationId="org-1" openContainerRegistryCreateEditModal={jest.fn()} />
          <GitDraftProbe />
        </>,
        { defaultValues: { serviceType: 'APPLICATION', ...gitDraft } }
      )
    )

  it('should drop every Git draft field when the source changes', async () => {
    renderSettings()
    expect(screen.getByRole('status')).toHaveTextContent(Object.keys(gitDraft).join(' '))

    await selectEvent.select(screen.getByLabelText('Application source'), 'Container Registry', {
      container: document.body,
    })

    expect(screen.getByText('Container registry settings')).toBeInTheDocument()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })
})
