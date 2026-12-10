import { type ApplicationGitRepository, GitProviderEnum } from 'qovery-typescript-axios'
import { isContainerGitSource } from '@qovery/shared/enums'
import { applicationFactoryMock, gitContainerFactoryMock } from '@qovery/shared/factories'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import LastCommit from './last-commit'

const mockApplication = applicationFactoryMock(1)[0]
const mockUseCommits = jest.fn()
const mockDeployService = jest.fn()

jest.mock('../hooks/use-deploy-service/use-deploy-service', () => ({
  useDeployService: () => ({ mutate: mockDeployService }),
}))

jest.mock('../hooks/use-commits/use-commits', () => ({
  useCommits: (props: unknown) => {
    mockUseCommits(props)
    return {
      data: [
        {
          created_at: '2023-09-28T06:42:32Z',
          git_commit_id: 'ddd1cee35762e9b4bb95633c22193393ca3bb384',
          message: 'refactor(ui): rename legacy button props (#863)',
          tag: 'staging',
          author_name: 'GitHub',
          author_avatar_url: 'https://avatars.githubusercontent.com/u/19864447?v=4',
          commit_page_url: 'https://github.com/Qovery/console/commit/ddd1cee35762e9b4bb95633c22193393ca3bb384',
        },
        {
          created_at: '2023-09-27T14:58:59Z',
          git_commit_id: '136b77f8a57026d1f4760edc84dc8999a5334f97',
          message: 'refactor(ui): rename legacy button types (#862)',
          tag: 'staging',
          author_name: 'GitHub',
          author_avatar_url: 'https://avatars.githubusercontent.com/u/19864447?v=4',
          commit_page_url: 'https://github.com/Qovery/console/commit/136b77f8a57026d1f4760edc84dc8999a5334f97',
        },
      ],
      isLoading: false,
      error: null,
    }
  },
}))

const gitRepository: ApplicationGitRepository = {
  has_access: true,
  deployed_commit_id: 'ddd1cee35762e9b4bb95633c22193393ca3bb384',
  deployed_commit_date: '2023-09-28T06:42:35.688665Z',
  deployed_commit_contributor: 'TAGS_NOT_IMPLEMENTED',
  deployed_commit_tag: 'TAGS_NOT_IMPLEMENTED',
  provider: GitProviderEnum.GITHUB,
  owner: 'acarranoqovery',
  url: 'https://github.com/Qovery/console.git',
  name: 'Qovery/console',
  branch: 'staging',
  root_path: '/',
}

describe('LastCommit', () => {
  it('should match snapshot', () => {
    const { baseElement } = renderWithProviders(
      <LastCommit organizationId="1" projectId="2" gitRepository={gitRepository} service={mockApplication} />
    )
    expect(baseElement).toMatchSnapshot()
  })

  it('should hide the deploy from another version button when disabled', () => {
    renderWithProviders(
      <LastCommit
        organizationId="1"
        projectId="2"
        gitRepository={gitRepository}
        service={mockApplication}
        showDeployFromAnotherVersionButton={false}
      />
    )

    expect(screen.queryByRole('button', { name: /deploy from another version/i })).not.toBeInTheDocument()
  })

  it('should deploy the commit picked from the commit list of a Git container', async () => {
    const container = gitContainerFactoryMock(1)[0]
    if (!isContainerGitSource(container.source)) throw new Error('The Git container factory must have a Git source')

    const { userEvent } = renderWithProviders(
      <LastCommit
        organizationId="1"
        projectId="2"
        gitRepository={container.source.git_repository}
        service={container}
      />
    )

    // LastCommit already queries commits before the modal opens: drop those calls so only the modal's remain
    mockUseCommits.mockClear()
    await userEvent.click(screen.getByRole('button', { name: /deploy from another version/i }))

    expect(mockUseCommits).toHaveBeenCalled()
    mockUseCommits.mock.calls.forEach(([props]) => {
      expect(props).toEqual(expect.objectContaining({ serviceId: container.id, serviceType: 'CONTAINER' }))
    })

    await userEvent.click(screen.getByRole('radio', { name: /rename legacy button types/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Deploy' }))

    expect(mockDeployService).toHaveBeenCalledWith({
      serviceId: container.id,
      serviceType: 'CONTAINER',
      request: { git_commit_id: '136b77f8a57026d1f4760edc84dc8999a5334f97' },
    })
  })
})
