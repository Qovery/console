import { useFormContext } from 'react-hook-form'
import { mutations } from '@qovery/domains/services/data-access'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { StaticFrontendCreationFlow } from './static-frontend-creation-flow'

const mockEnvironment = jest.fn()

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-1', projectId: 'project-1', environmentId: 'env-1' }),
}))

// Stands in for the shared Git fields: one click fills them the way picking an account, a repository and a branch does.
function MockGitRepositorySettings() {
  const { register, setValue } = useFormContext()
  const fillGitSettings = () =>
    Object.entries({
      provider: 'GITHUB',
      git_token_id: 'token-1',
      repository: 'acme/portfolio',
      git_repository: { url: 'https://github.com/acme/portfolio.git' },
      branch: 'main',
    }).forEach(([name, value]) => {
      register(name)
      setValue(name, value, { shouldValidate: true })
    })
  return (
    <button type="button" onClick={fillGitSettings}>
      Pick acme/portfolio
    </button>
  )
}

jest.mock('@qovery/domains/organizations/feature', () => ({
  GitRepositorySettings: () => MockGitRepositorySettings(),
}))

jest.mock('../../hooks/use-environment/use-environment', () => ({ useEnvironment: () => mockEnvironment() }))
describe('StaticFrontendCreationFlow', () => {
  beforeEach(() => {
    mockEnvironment.mockReturnValue({
      data: { cluster_id: 'cluster', mode: 'DEVELOPMENT', cloud_provider: { provider: 'AWS' } },
    })
    jest
      .spyOn(mutations, 'createProjectBuild')
      .mockResolvedValue({ id: 'build' } as Awaited<ReturnType<typeof mutations.createProjectBuild>>)
    jest
      .spyOn(mutations, 'createBlueprintDeployment')
      .mockResolvedValue({ id: 'stack', deployment_id: 'dispatch' } as Awaited<
        ReturnType<typeof mutations.createBlueprintDeployment>
      >)
  })
  afterEach(() => jest.restoreAllMocks())

  async function setup() {
    const onExit = jest.fn()
    const { userEvent: user } = renderWithProviders(<StaticFrontendCreationFlow onExit={onExit} />)
    await user.click(screen.getByRole('button', { name: 'Pick acme/portfolio' }))
    const next = screen.getByRole('button', { name: /Continue/ })
    await waitFor(() => expect(next).toBeEnabled())
    await user.click(next)
    await user.click(screen.getByRole('button', { name: /Continue/ }))
    const deploy = screen.getByRole('button', { name: 'Deploy' })
    const folder = screen.getByLabelText('Output directory')
    return { user, folder, deploy, onExit }
  }
  it('returns to the services list as soon as the deployment is accepted', async () => {
    const { user, folder, deploy, onExit } = await setup()
    expect(deploy).toBeDisabled()
    await user.type(folder, '/../dist')
    expect(deploy).toBeDisabled()
    await user.clear(folder)
    await user.type(folder, '/app/dist')
    await user.click(screen.getByText(/Dockerfile path ·/))
    const path = screen.getByLabelText('Dockerfile path')
    await user.clear(path)
    expect(deploy).toBeDisabled()
    await user.type(path, 'web/Dockerfile')
    await user.click(deploy)
    await waitFor(() => expect(onExit).toHaveBeenCalledTimes(1))
    expect(screen.queryByText('Deploying frontend')).not.toBeInTheDocument()
    expect(mutations.createProjectBuild).toHaveBeenCalledWith('project-1', {
      kind: 'BUILD',
      cluster_id: 'cluster',
      name: 'portfolio',
      git_repository: {
        url: 'https://github.com/acme/portfolio.git',
        branch: 'main',
        provider: 'GITHUB',
        root_path: '/',
        git_token_id: 'token-1',
        dockerfile_path: 'web/Dockerfile',
      },
    })
  })
  it('keeps the form open if the stack request is rejected', async () => {
    jest
      .mocked(mutations.createBlueprintDeployment)
      .mockRejectedValue({ response: { status: 400 }, message: 'Invalid stack' })
    jest.spyOn(mutations, 'deleteProjectBuild').mockResolvedValue(undefined)
    const { user, folder, deploy, onExit } = await setup()
    await user.type(folder, '/dist')
    await user.click(deploy)
    expect(await screen.findByText('Invalid stack')).toBeInTheDocument()
    expect(onExit).not.toHaveBeenCalled()
    expect(folder).toHaveValue('/dist')
  })
  it('keeps the form open after a Build rejection', async () => {
    jest.mocked(mutations.createProjectBuild).mockRejectedValue(new Error('Missing Dockerfile'))
    const { user, folder, deploy, onExit } = await setup()
    await user.type(folder, '/dist')
    await user.click(deploy)
    expect(await screen.findByText('Missing Dockerfile')).toBeInTheDocument()
    expect(onExit).not.toHaveBeenCalled()
    expect(folder).toHaveValue('/dist')
  })
  it.each([
    ['AWS', 'PRODUCTION'],
    ['GCP', 'DEVELOPMENT'],
  ])('blocks %s %s even via direct navigation', (provider, mode) => {
    mockEnvironment.mockReturnValue({ data: { cluster_id: 'cluster', mode, cloud_provider: { provider } } })
    renderWithProviders(<StaticFrontendCreationFlow onExit={jest.fn()} />)
    expect(screen.queryByRole('button', { name: 'Deploy' })).not.toBeInTheDocument()
  })
})
