import { act } from '@testing-library/react'
import { BlueprintMainCallsApi, EnvironmentDeploymentHistoryApi, VariableMainCallsApi } from 'qovery-typescript-axios'
import { useFormContext } from 'react-hook-form'
import { mutations } from '@qovery/domains/services/data-access'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { StaticFrontendCreationFlow } from './static-frontend-creation-flow'

const mockSocket = jest.fn()
jest.mock('@qovery/state/util-queries', () => ({
  ...jest.requireActual('@qovery/state/util-queries'),
  useReactQueryWsSubscription: (props: unknown) => mockSocket(props),
}))
const mockEnvironment = jest.fn()
const mockVisibility = jest.fn()
const originalFetch = globalThis.fetch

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
      git_repository: { url: 'https://github.com/acme/portfolio.git', is_private: mockVisibility() },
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
  function mockDeployment(status: string, id = 'dispatch', url = 'https://demo.cloudfront.net') {
    jest.spyOn(BlueprintMainCallsApi.prototype, 'getBlueprint').mockResolvedValue({
      data: {
        latest_deployment: {
          id,
          status,
          phase: 'DEPLOYING_STAGES',
          execution_id: 'env-1-45',
          failed_member: status === 'FAILED' ? 'site' : null,
          error_message: 'Upload failed',
        },
        members: [
          { stage: 'site', service_type: 'PUBLISHER', service_id: 'publisher' },
          { stage: 'storage', service_type: 'TERRAFORM', service_id: 'storage' },
          { stage: 'cdn', service_type: 'TERRAFORM', service_id: 'abc12345-1234' },
        ],
      },
    } as Awaited<ReturnType<BlueprintMainCallsApi['getBlueprint']>>)
    jest.spyOn(EnvironmentDeploymentHistoryApi.prototype, 'listEnvironmentDeploymentHistoryV2').mockResolvedValue({
      data: {
        results: [
          {
            identifier: { execution_id: 'env-1-45' },
            stages: [
              {
                services: ['storage', 'abc12345-1234'].map((service_id) => ({
                  identifier: { service_id },
                  status: 'DEPLOYED',
                })),
              },
            ],
          },
        ],
      },
    } as Awaited<ReturnType<EnvironmentDeploymentHistoryApi['listEnvironmentDeploymentHistoryV2']>>)
    jest.spyOn(VariableMainCallsApi.prototype, 'listVariables').mockResolvedValue({
      data: { results: [{ key: 'QOVERY_OUTPUT_TERRAFORM_ZABC12345_URL', value: url }] },
    } as Awaited<ReturnType<VariableMainCallsApi['listVariables']>>)
  }
  beforeEach(() => {
    mockDeployment('DEPLOYING')
    mockEnvironment.mockReturnValue({
      data: { cluster_id: 'cluster', mode: 'DEVELOPMENT', cloud_provider: { provider: 'AWS' } },
    })
    jest
      .spyOn(mutations, 'createProjectBuild')
      .mockResolvedValue({ id: 'build' } as Awaited<ReturnType<typeof mutations.createProjectBuild>>)
    jest
      .spyOn(mutations, 'createBlueprintDeployment')
      .mockResolvedValue({ id: 'stack', deployment_id: 'dispatch', environment_id: 'env-1' } as Awaited<
        ReturnType<typeof mutations.createBlueprintDeployment>
      >)
  })
  afterEach(() => {
    globalThis.fetch = originalFetch
    mockVisibility.mockReset()
    jest.restoreAllMocks()
  })

  async function setup(selectOther = true) {
    const onExit = jest.fn()
    const { userEvent: user } = renderWithProviders(<StaticFrontendCreationFlow onExit={onExit} />)
    await user.click(screen.getByRole('button', { name: 'Pick acme/portfolio' }))
    const next = screen.getByRole('button', { name: /Continue/ })
    await waitFor(() => expect(next).toBeEnabled())
    await user.click(next)
    const deploy = screen.getByRole('button', { name: 'Deploy' })
    const folder = screen.getByLabelText('Output directory')
    if (selectOther) {
      await user.click(screen.getByText('Choose a framework'))
      await user.click(await screen.findByText('Other'))
    }
    return { user, folder, deploy, onExit }
  }

  it('detects a public repository selected through a Git account and keeps a custom output', async () => {
    mockVisibility.mockReturnValue(false)
    globalThis.fetch = jest
      .fn()
      .mockResolvedValueOnce({ ok: true, text: async () => JSON.stringify({ devDependencies: { vite: '6' } }) })
      .mockResolvedValueOnce({ ok: true, text: async () => 'FROM nginx:alpine\nCOPY dist /usr/share/nginx/html' })
    const { user, folder, deploy } = await setup(false)
    expect(await screen.findByText('Vite')).toBeInTheDocument()
    expect(folder).toHaveValue('/usr/share/nginx/html')
    expect(deploy).toBeEnabled()
    await user.clear(folder)
    await user.type(folder, '/custom')
    await user.click(deploy)
    await waitFor(() =>
      expect(mutations.createBlueprintDeployment).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: expect.objectContaining({
            variables: expect.arrayContaining([{ name: 'site_folder', value: '/custom' }]),
          }),
        })
      )
    )
  })

  it.each([true, undefined])('does not request public files when is_private is %s', async (visibility) => {
    mockVisibility.mockReturnValue(visibility)
    globalThis.fetch = jest.fn()
    const { folder, user, deploy } = await setup(false)
    expect(folder).toHaveValue('')
    expect(globalThis.fetch).not.toHaveBeenCalled()
    await user.type(folder, '/dist')
    expect(deploy).toBeDisabled()
    await user.click(screen.getByText('Choose a framework'))
    await user.click(await screen.findByText('Other'))
    expect(deploy).toBeEnabled()
  })

  it('keeps the form open after acceptance until the user leaves', async () => {
    const { user, folder, deploy, onExit } = await setup()
    expect(deploy).toBeDisabled()
    await user.type(folder, '/../dist')
    expect(deploy).toBeDisabled()
    await user.clear(folder)
    await user.type(folder, '/app/dist')
    await user.click(screen.getByText(/Build variables/, { selector: 'summary' }))
    expect(screen.getByText('Available during the build only.')).toBeInTheDocument()
    await user.click(screen.getByText('Advanced settings'))
    const path = screen.getByLabelText('Dockerfile path')
    await user.clear(path)
    expect(deploy).toBeDisabled()
    await user.type(path, 'web/Dockerfile')
    await user.click(deploy)
    expect(await screen.findByText('Deploying portfolio')).toBeInTheDocument()
    expect(await screen.findByRole('region', { name: 'Build logs' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open site' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Deploy' })).not.toBeInTheDocument()
    expect(onExit).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: /Go to environment/ }))
    expect(onExit).toHaveBeenCalledTimes(1)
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
  it('only shows safe logs for this publisher and execution, and waits for stack success', async () => {
    const { user, folder, deploy } = await setup()
    await user.type(folder, '/dist')
    await user.click(deploy)
    await screen.findByRole('region', { name: 'Build logs' })
    const line = (step: string, safe_message: string, id = 'publisher', execution_id = 'env-1-45-1798039305') => ({
      type: 'info',
      timestamp: '2026-12-23T12:05:07Z',
      details: { transmitter: { type: 'Publisher', id }, execution_id, stage: { step } },
      message: { safe_message, full_details: 'private details' },
    })
    const send = (...lines: ReturnType<typeof line>[]) =>
      act(() => {
        mockSocket.mock.calls.at(-1)[0].onMessage(null, lines)
      })
    send(
      line('Build', 'vite build'),
      { ...line('Build', 'Missing module'), type: 'error' },
      line('Build', 'vite build'),
      line('Build', 'wrong service', 'other'),
      line('Build', 'wrong run', 'publisher', 'env-1-456')
    )
    expect(screen.getByText('vite build')).toBeInTheDocument()
    expect(screen.getByText('Missing module')).toHaveClass('text-negative')
    expect(screen.queryByText(/wrong|private details/)).not.toBeInTheDocument()
    send(line('Deploy', 'Uploading assets'))
    expect(screen.getByText('Uploading assets')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Build logs' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Build Done/ }))
    expect(screen.getByText('vite build')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Open site/ })).not.toBeInTheDocument()
  })
  it.each([
    ['RUNNING', 'dispatch', 'https://demo.cloudfront.net', 'Frontend published', true],
    ['RUNNING', 'dispatch', 'https://demo.cloudfront.net.evil.example', 'Frontend published', false],
    ['RUNNING', 'other', 'https://demo.cloudfront.net', 'Deployment no longer current', false],
    ['FAILED', 'dispatch', '', 'Upload failed', false],
  ] as const)('shows %s for %s with URL %s', async (status, id, url, message, link) => {
    mockDeployment(status, id, url)
    const { user, folder, deploy } = await setup()
    await user.type(folder, '/dist')
    await user.click(deploy)
    expect(await screen.findByText(message)).toBeInTheDocument()
    await waitFor(() => expect(Boolean(screen.queryByRole('button', { name: /Open site/ }))).toBe(link))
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
