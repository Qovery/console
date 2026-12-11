import { useFormContext } from 'react-hook-form'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { STATIC_FRONTEND_API_UNAVAILABLE_MESSAGE } from '../../hooks/use-deploy-static-frontend/use-deploy-static-frontend'
import { StaticFrontendCreationFlow } from './static-frontend-creation-flow'

const mockNavigate = jest.fn()
const mockDeployStaticFrontend = jest.fn()
const mockUseDeployStaticFrontend = jest.fn()

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useNavigate: () => mockNavigate,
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
      branch: 'main',
    }).forEach(([name, value]) => {
      register(name)
      setValue(name, value)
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

jest.mock('../../hooks/use-detect-static-frontend/use-detect-static-frontend', () => ({
  useDetectStaticFrontend: ({ repositoryFullName }: { repositoryFullName?: string }) => ({
    data: repositoryFullName
      ? jest
          .requireActual('./static-frontend-utils/static-frontend-utils')
          .getMockStaticFrontendDetection({ repositoryName: repositoryFullName, rootPath: '' })
      : undefined,
    isFetching: false,
  }),
}))

jest.mock('../../hooks/use-deploy-static-frontend/use-deploy-static-frontend', () => ({
  ...jest.requireActual('../../hooks/use-deploy-static-frontend/use-deploy-static-frontend'),
  useDeployStaticFrontend: () => mockUseDeployStaticFrontend(),
}))

describe('StaticFrontendCreationFlow', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockUseDeployStaticFrontend.mockReturnValue({
      mutateAsync: mockDeployStaticFrontend,
      isLoading: false,
      error: null,
    })
  })

  it('opens the deployment logs of the created service after Deploy', async () => {
    mockDeployStaticFrontend.mockResolvedValue({ serviceId: 'service-1', executionId: 'execution-1' })
    const { userEvent } = renderWithProviders(<StaticFrontendCreationFlow onExit={jest.fn()} />)

    await userEvent.click(screen.getByRole('button', { name: 'Pick acme/portfolio' }))
    const deployButton = await screen.findByRole('button', { name: /Deploy/ })
    await waitFor(() => expect(deployButton).toBeEnabled())
    await userEvent.click(deployButton)

    expect(mockDeployStaticFrontend).toHaveBeenCalledWith(
      expect.objectContaining({
        environmentId: 'env-1',
        serviceName: 'portfolio',
        git: { provider: 'GITHUB', gitTokenId: 'token-1', repository: 'acme/portfolio', branch: 'main', rootPath: '/' },
        build: expect.objectContaining({ framework: 'nextjs', outputDirectory: 'out' }),
      })
    )
    expect(mockNavigate).toHaveBeenCalledWith({
      to: '/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/deployments/logs/$executionId',
      params: {
        organizationId: 'org-1',
        projectId: 'project-1',
        environmentId: 'env-1',
        serviceId: 'service-1',
        executionId: 'execution-1',
      },
    })
  })

  it('stays on the page and explains why when the deploy fails', async () => {
    // The real hook: its mutation fails until the static frontend API exists.
    mockUseDeployStaticFrontend.mockImplementation(() =>
      jest.requireActual('../../hooks/use-deploy-static-frontend/use-deploy-static-frontend').useDeployStaticFrontend()
    )
    const { userEvent } = renderWithProviders(<StaticFrontendCreationFlow onExit={jest.fn()} />)

    await userEvent.click(screen.getByRole('button', { name: 'Pick acme/portfolio' }))
    const deployButton = await screen.findByRole('button', { name: /Deploy/ })
    await waitFor(() => expect(deployButton).toBeEnabled())
    expect(screen.queryByText('Not deployed')).not.toBeInTheDocument()
    await userEvent.click(deployButton)

    expect(await screen.findByText('Not deployed')).toBeInTheDocument()
    expect(screen.getByText(new RegExp(STATIC_FRONTEND_API_UNAVAILABLE_MESSAGE))).toBeInTheDocument()
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it('keeps Deploy disabled while the custom domain is not a bare hostname', async () => {
    const { userEvent } = renderWithProviders(<StaticFrontendCreationFlow onExit={jest.fn()} />)

    await userEvent.click(screen.getByRole('button', { name: 'Pick acme/portfolio' }))
    const deployButton = await screen.findByRole('button', { name: /Deploy/ })
    await waitFor(() => expect(deployButton).toBeEnabled())

    await userEvent.click(screen.getByRole('heading', { name: 'Domain' }))
    await userEvent.type(screen.getByLabelText('Custom domain (optional)'), 'https://app.example.com')

    expect(screen.getByText(/Enter a domain name only/)).toBeInTheDocument()
    expect(deployButton).toBeDisabled()

    await userEvent.clear(screen.getByLabelText('Custom domain (optional)'))
    await userEvent.type(screen.getByLabelText('Custom domain (optional)'), 'app.example.com')

    expect(deployButton).toBeEnabled()
  })
})
