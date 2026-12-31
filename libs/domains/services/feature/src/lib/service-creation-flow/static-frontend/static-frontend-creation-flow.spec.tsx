import { act } from '@testing-library/react'
import {
  BlueprintMainCallsApi,
  EnvironmentDeploymentHistoryApi,
  EnvironmentLogsApi,
  VariableMainCallsApi,
} from 'qovery-typescript-axios'
import { useFormContext } from 'react-hook-form'
import { mutations } from '@qovery/domains/services/data-access'
import { mutations as variableMutations } from '@qovery/domains/variables/data-access'
import { StatusChip } from '@qovery/shared/ui'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { FrontendSettingsError } from '../../utils/deploy-static-frontend/deploy-static-frontend'
import { StaticFrontendCreationFlow } from './static-frontend-creation-flow'

jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useDebounce: (value: string | undefined) => value,
}))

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
  const fillGitSettings = (repo: string) =>
    Object.entries({
      provider: 'GITHUB',
      git_token_id: 'token-1',
      repository: repo,
      git_repository: { url: `https://github.com/${repo}.git`, is_private: mockVisibility() },
      branch: 'main',
    }).forEach(([name, value]) => {
      register(name)
      setValue(name, value, { shouldValidate: true })
    })
  return (
    <>
      <button type="button" onClick={() => fillGitSettings('acme/portfolio')}>
        Pick acme/portfolio
      </button>
      <button type="button" onClick={() => fillGitSettings('acme/store')}>
        Pick acme/store
      </button>
    </>
  )
}

jest.mock('@qovery/domains/organizations/feature', () => ({
  GitRepositorySettings: () => MockGitRepositorySettings(),
}))

jest.mock('../../hooks/use-environment/use-environment', () => ({ useEnvironment: () => mockEnvironment() }))
describe('StaticFrontendCreationFlow', () => {
  function mockDeployment(status: string, id = 'dispatch', url = 'https://demo.cloudfront.net', failedMember = 'site') {
    jest.spyOn(BlueprintMainCallsApi.prototype, 'getBlueprint').mockResolvedValue({
      data: {
        name: 'portfolio',
        tag: 'AWS/static-frontend/default/1.0.0',
        environment_id: 'env-1',
        latest_deployment: {
          id,
          status,
          phase: 'DEPLOYING_STAGES',
          execution_id: 'env-1-45',
          failed_member: status === 'FAILED' ? failedMember : null,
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
            stages: ['storage', 'abc12345-1234'].map((service_id) => ({
              status: 'DONE',
              services: [{ identifier: { service_id }, status: 'DEPLOYED' }],
            })),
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
    const deploy = screen.getByRole('button', { name: 'Deploy' })
    const folder = await screen.findByLabelText('Output directory')
    if (selectOther) {
      await user.click(screen.getByText('Choose a framework'))
      await user.click(await screen.findByText('Other'))
    }
    return { user, folder, deploy, onExit }
  }

  it('opens build settings only once the repository is ready and keeps optional panels collapsed', async () => {
    const { userEvent: user } = renderWithProviders(<StaticFrontendCreationFlow onExit={jest.fn()} />)
    expect(screen.getByRole('heading', { name: 'Repository' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Build settings' })).toBeVisible()
    expect(screen.queryByLabelText('Output directory')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hosting' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Environment variables' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pick acme/portfolio' }))
    await screen.findByLabelText('Output directory')
    for (const name of ['Build & Output settings', 'Hosting S3 · portfolio', 'Environment variables']) {
      expect(screen.getByRole('heading', { name, level: 3 })).toBeVisible()
    }
    expect(screen.getByLabelText('Dockerfile path')).toBeVisible()
    const hosting = screen.getByRole('button', { name: 'Hosting' })
    const variables = screen.getByRole('button', { name: 'Environment variables' })
    expect(hosting).toHaveAttribute('aria-expanded', 'false')
    expect(variables).toHaveAttribute('aria-expanded', 'false')
    await user.click(hosting)
    await user.clear(screen.getByLabelText('S3 bucket prefix'))
    await user.type(screen.getByLabelText('S3 bucket prefix'), 'qovery-site')
    await user.click(variables)
    expect(screen.getByLabelText('S3 bucket prefix')).toBeVisible()
    await user.click(hosting)
    expect(hosting).toHaveTextContent('qovery-site')
    await user.click(hosting)
    expect(screen.getByLabelText('S3 bucket prefix')).toHaveValue('qovery-site')
    expect(screen.getByRole('button', { name: 'Add variable' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Deploy' })).toBeDisabled()
  })

  it('limits .env drops to the empty state and masks imported secrets', async () => {
    const { user } = await setup()
    const trigger = screen.getByRole('button', { name: 'Environment variables' })
    const file = new File(['PUBLIC_URL=https://example.com\nAPI_TOKEN=fake-secret'], '.env', { type: 'text/plain' })
    const readFile = jest.spyOn(FileReader.prototype, 'readAsText')
    // userEvent.upload targets file inputs and cannot simulate native drag and drop.
    const drag = (target: HTMLElement, type: 'dragenter' | 'drop') =>
      act(async () => {
        target.dispatchEvent(
          Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
            dataTransfer: { types: ['Files'], files: [file] },
          })
        )
      })

    const expectHeaderDropIgnored = async () => {
      await drag(trigger, 'dragenter')
      expect(screen.queryByText('Drop your .env file here')).not.toBeInTheDocument()
      await drag(trigger, 'drop')
      expect(readFile).not.toHaveBeenCalled()
      expect(screen.queryByRole('button', { name: 'Import variables' })).not.toBeInTheDocument()
    }
    await expectHeaderDropIgnored()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await user.click(trigger)
    await expectHeaderDropIgnored()
    const empty = screen.getByText('No environment variables added yet')
    await drag(empty, 'dragenter')
    expect(await screen.findByText('Drop your .env file here')).toBeVisible()
    expect(trigger).toBeVisible()
    await drag(empty, 'drop')
    expect(readFile).toHaveBeenCalledTimes(1)
    await user.click(await screen.findByRole('button', { name: 'Import variables' }))
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('API_TOKEN')).toBeVisible()
    await drag(screen.getByText('API_TOKEN'), 'dragenter')
    expect(screen.queryByText('Drop your .env file here')).not.toBeInTheDocument()
    expect(screen.getByText('https://example.com')).toBeVisible()
    expect(screen.queryByText('fake-secret')).not.toBeInTheDocument()
    expect(mutations.createProjectBuild).not.toHaveBeenCalled()
  })

  it('lets users override secret detection independently for each imported variable', async () => {
    const createVariable = jest
      .spyOn(variableMutations, 'createVariable')
      .mockResolvedValue({ id: 'var' } as Awaited<ReturnType<typeof variableMutations.createVariable>>)
    const { user, folder, deploy } = await setup()
    await user.click(screen.getByRole('button', { name: 'Environment variables' }))
    const file = new File(['PUBLIC_KEY=public-value\nCONFIG=private-value'], '.env', { type: 'text/plain' })
    await user.upload(screen.getByLabelText('Choose .env file'), file)
    await user.click(await screen.findByRole('button', { name: 'Import variables' }))
    const key = screen.getByRole('switch', { name: 'Secret for PUBLIC_KEY' })
    const config = screen.getByRole('switch', { name: 'Secret for CONFIG' })
    expect(key).toBeChecked()
    expect(config).not.toBeChecked()
    await user.hover(config)
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Is secret')
    await user.click(config)
    expect(config).toBeChecked()
    expect(screen.queryByText('private-value')).not.toBeInTheDocument()
    await user.click(key)
    expect(key).not.toBeChecked()
    expect(screen.getByText('public-value')).toBeVisible()
    expect(config).toBeChecked()
    expect(mutations.createProjectBuild).not.toHaveBeenCalled()
    await user.type(folder, '/dist')
    await user.click(deploy)
    await waitFor(() => expect(createVariable).toHaveBeenCalledTimes(2))
    expect(createVariable).toHaveBeenCalledWith({
      variableRequest: expect.objectContaining({ key: 'CONFIG', is_secret: true }),
    })
    expect(createVariable).toHaveBeenCalledWith({
      variableRequest: expect.objectContaining({ key: 'PUBLIC_KEY', is_secret: false }),
    })
  })

  it('clears a failed file import after adding a variable manually', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Environment variables' }))
    await user.upload(screen.getByLabelText('Choose .env file'), new File(['X=1'], 'other.txt'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose one .env file')
    await user.click(screen.getByRole('button', { name: 'Add variable' }))
    await user.type(await screen.findByLabelText('Variable'), 'MY_VAR')
    await user.type(screen.getByLabelText('Value'), 'test')
    await user.click(screen.getByRole('button', { name: /confirm/i }))
    expect(await screen.findByText('MY_VAR')).toBeVisible()
    expect(screen.queryByText(/Choose one .env file/)).not.toBeInTheDocument()
  })

  it('rejects a duplicate variable name in the modal but lets the user edit the original', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Environment variables' }))
    await user.click(screen.getByRole('button', { name: 'Add variable' }))
    await user.type(await screen.findByLabelText('Variable'), 'API_URL')
    await user.click(screen.getByRole('button', { name: /confirm/i }))
    await user.click(await screen.findByRole('button', { name: 'Edit API_URL' }))
    await user.type(await screen.findByLabelText('Value'), 'v1')
    await user.click(screen.getByRole('button', { name: /confirm/i }))
    expect(await screen.findByText('v1')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Add secret' }))
    await user.type(await screen.findByLabelText('Variable'), 'API_URL')
    expect(await screen.findByText('This variable already exists.')).toBeVisible()
    await user.click(screen.getByRole('button', { name: /confirm/i }))
    expect(screen.getByLabelText('Variable')).toBeVisible()
    expect(screen.getAllByRole('button', { name: 'Edit API_URL', hidden: true })).toHaveLength(1)
  })

  it('explains why Deploy is disabled when the output directory is empty', async () => {
    const { user, folder, deploy } = await setup(false)
    const message = /Enter the folder in the final image/
    expect(screen.queryByText(message)).not.toBeInTheDocument()
    await user.click(screen.getByText('Choose a framework'))
    await user.click(await screen.findByText('Other'))
    expect(await screen.findByText(message)).toBeVisible()
    expect(deploy).toBeDisabled()
    await user.type(folder, '/dist')
    expect(screen.queryByText(message)).not.toBeInTheDocument()
    await waitFor(() => expect(deploy).toBeEnabled())
    await user.clear(folder)
    expect(await screen.findByText(message)).toBeVisible()
  })

  it('resets build and hosting overrides when selecting another repository', async () => {
    const { user, folder } = await setup()
    await user.type(folder, '/dist')
    await user.type(screen.getByLabelText('Dockerfile path'), '.custom')
    await user.type(screen.getByLabelText('Name'), '-site')
    await user.click(screen.getByRole('button', { name: /Hosting/ }))
    await user.type(screen.getByLabelText('S3 bucket prefix'), '-bucket')
    await user.click(screen.getByRole('button', { name: 'Pick acme/store' }))
    expect(screen.getByLabelText('Name')).toHaveValue('store')
    expect(screen.getByLabelText('S3 bucket prefix')).toHaveValue('store')
    expect(screen.getByLabelText('Dockerfile path')).toHaveValue('Dockerfile')
    expect(screen.getByLabelText('Output directory')).toHaveValue('')
    expect(screen.getByText('Choose a framework')).toBeVisible()
  })

  it('rejects invalid files and allows canceling an import', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Environment variables' }))
    const input = screen.getByLabelText('Choose .env file')
    await user.upload(input, new File(['X=1'], 'other.txt'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose one .env file')
    expect(screen.getByRole('button', { name: 'Environment variables' })).toContainElement(screen.getByRole('alert'))
    await user.upload(input, new File(['X=1'], '.env.local'))
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('No environment variables added yet')).toBeVisible()
  })

  it('detects a public repository selected through a Git account and keeps a custom output', async () => {
    mockVisibility.mockReturnValue(false)
    globalThis.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        text: async () => JSON.stringify({ dependencies: { react: '19' }, devDependencies: { vite: '6' } }),
      })
      .mockResolvedValueOnce({ ok: true, text: async () => 'FROM nginx:alpine\nCOPY dist /usr/share/nginx/html' })
    const { user, folder, deploy } = await setup(false)
    expect(await screen.findByText('Vite')).toBeInTheDocument()
    expect(folder).toHaveValue('/usr/share/nginx/html')
    expect(deploy).toBeEnabled()
    await user.clear(folder)
    await user.type(folder, '/custom')
    await user.click(deploy)
    const summary = await screen.findByRole('region', { name: 'Deployment summary' })
    expect(summary).not.toHaveTextContent('Vite')
    const logo = screen.getByRole('img', { name: 'Vite' })
    await user.hover(logo)
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Vite')
    await user.unhover(logo)
    await user.click(logo)
    await user.tab()
    await user.tab({ shift: true })
    expect(logo).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Vite')
    await waitFor(() =>
      expect(mutations.createBlueprintDeployment).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: expect.objectContaining({
            icon: 'app://qovery-console/react',
            variables: expect.arrayContaining([{ name: 'site_folder', value: '/custom' }]),
          }),
        })
      )
    )
  })

  it('uses the selected framework icon even when the repository cannot be inspected', async () => {
    mockVisibility.mockReturnValue(true)
    const { user, deploy } = await setup(false)
    await user.click(screen.getByText('Choose a framework'))
    await user.click(await screen.findByText('Next.js (static export)'))
    await user.click(deploy)

    await waitFor(() =>
      expect(mutations.createBlueprintDeployment).toHaveBeenCalledWith(
        expect.objectContaining({ payload: expect.objectContaining({ icon: 'app://qovery-console/nextjs' }) })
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

  it.each([
    ['ONGOING', 'QUEUED', 'Setting up storage…', 'Content delivery (CDN) queued'],
    ['DONE', 'ONGOING', 'Storage ready', 'Configuring content delivery (CDN)…'],
  ])('shows hosting progress for the current execution only (%s, %s)', async (storage, cdn, storageLabel, cdnLabel) => {
    const stage = (service_id: string, status: string) => ({ status, services: [{ identifier: { service_id } }] })
    jest.mocked(EnvironmentDeploymentHistoryApi.prototype.listEnvironmentDeploymentHistoryV2).mockResolvedValue({
      data: {
        results: [
          {
            identifier: { execution_id: 'env-1-44' },
            stages: [stage('storage', 'DONE'), stage('abc12345-1234', 'DONE')],
          },
          {
            identifier: { execution_id: 'env-1-45' },
            stages: [stage('other', 'ERROR'), stage('abc12345-1234', cdn), stage('storage', storage)],
          },
        ],
      },
    } as Awaited<ReturnType<EnvironmentDeploymentHistoryApi['listEnvironmentDeploymentHistoryV2']>>)
    const { user, folder, deploy } = await setup()
    await user.type(folder, '/dist')
    await user.click(deploy)
    expect(await screen.findByText(storageLabel)).toBeVisible()
    expect(EnvironmentDeploymentHistoryApi.prototype.listEnvironmentDeploymentHistoryV2).toHaveBeenCalledWith(
      'env-1',
      100
    )
    expect(screen.getByText(cdnLabel)).toBeVisible()
    const ongoing = screen.getByText(storage === 'ONGOING' ? storageLabel : cdnLabel)
    expect(ongoing.parentElement?.querySelector('svg')?.firstElementChild).toHaveClass('motion-safe:animate-spin')
    expect(screen.queryByRole('region', { name: 'Build logs' })).not.toBeInTheDocument()
  })

  it('keeps the last hosting progress on a failed refresh and retries in place', async () => {
    const history = jest.mocked(EnvironmentDeploymentHistoryApi.prototype.listEnvironmentDeploymentHistoryV2)
    history
      .mockResolvedValueOnce({
        data: {
          results: [
            {
              identifier: { execution_id: 'env-1-45' },
              stages: [{ status: 'DONE', services: [{ identifier: { service_id: 'storage' } }] }],
            },
          ],
        },
      } as Awaited<ReturnType<typeof history>>)
      .mockRejectedValueOnce(new Error('Offline'))
    const { user, folder, deploy } = await setup()
    await user.type(folder, '/dist')
    jest.useFakeTimers()
    try {
      await user.click(deploy)
      expect(await screen.findByText('Storage ready')).toBeVisible()
      await act(async () => {
        await jest.advanceTimersByTimeAsync(5000)
      })
      const retry = await screen.findByRole('button', { name: 'Retry' })
      expect(screen.getByText('Storage ready')).toBeVisible()
      await user.click(retry)
      await waitFor(() => expect(screen.queryByText('Couldn’t refresh hosting progress.')).not.toBeInTheDocument())
      expect(history).toHaveBeenCalledTimes(3)
    } finally {
      jest.useRealTimers()
    }
  })

  it('keeps the form open after acceptance until the user leaves', async () => {
    const { user, folder, deploy, onExit } = await setup()
    expect(deploy).toBeDisabled()
    await user.type(folder, '/../dist')
    expect(deploy).toBeDisabled()
    await user.clear(folder)
    await user.type(folder, '/app/dist')
    await user.click(screen.getByRole('button', { name: 'Environment variables' }))
    expect(screen.getByRole('button', { name: 'Paste .env' })).toBeVisible()
    const path = screen.getByLabelText('Dockerfile path')
    await user.clear(path)
    expect(deploy).toBeDisabled()
    await user.type(path, 'web/Dockerfile')
    await user.click(deploy)
    expect(await screen.findByText('Deploying portfolio')).toBeInTheDocument()
    expect(screen.getByText('2/2')).toBeVisible()
    expect(screen.getByText('Frontend deployment')).toBeVisible()
    const summary = screen.getByRole('region', { name: 'Deployment summary' })
    expect(summary).toHaveTextContent('acme/portfolio')
    expect(summary).toHaveTextContent('main')
    expect(summary).not.toHaveTextContent('Dockerfile')
    expect(screen.getByRole('img', { name: 'Dockerfile' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(await screen.findByRole('region', { name: 'Build logs' })).toBeInTheDocument()
    const { container } = renderWithProviders(<StatusChip variant="deployment" status="ONGOING" isBuild />)
    expect(screen.getByText('In progress').querySelector('svg')).toEqual(container.querySelector('svg'))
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
    expect(screen.queryByRole('list', { name: 'Hosting progress' })).not.toBeInTheDocument()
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
  it('distinguishes the canceled step from skipped steps and keeps the cancellation color', async () => {
    mockDeployment('CANCELED')
    const { user, folder, deploy } = await setup()
    await user.type(folder, '/dist')
    await user.click(deploy)

    const canceled = await screen.findByText('Canceled')
    const { container } = renderWithProviders(
      <>
        <StatusChip variant="deployment" status="CANCELED" />
        <StatusChip variant="deployment" status="SKIPPED" />
      </>
    )
    const [cross, skip] = Array.from(container.querySelectorAll('svg'))
    expect(canceled.querySelector('svg')).toEqual(cross)
    expect(canceled.querySelector('svg')?.parentElement).toHaveClass('[&_svg]:text-negative')
    const skipped = screen.getAllByText('Skipped')
    expect(skipped).toHaveLength(2)
    for (const step of skipped) expect(step.querySelector('svg')).toEqual(skip)
  })

  it('waits for the storage diagnosis, retries failed checks and reads user-facing errors', async () => {
    mockDeployment('FAILED', 'dispatch', undefined, 'storage')
    let rejectLogs!: (error: Error) => void
    jest
      .spyOn(EnvironmentLogsApi.prototype, 'listEnvironmentLogs')
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectLogs = reject
          })
      )
      .mockResolvedValue({
        data: [
          {
            details: { transmitter: { id: 'storage' } },
            error: { user_log_message: 'AccessDenied: s3:CreateBucket' },
            message: { safe_message: 'Terraform failed' },
          },
        ],
      } as Awaited<ReturnType<EnvironmentLogsApi['listEnvironmentLogs']>>)
    const { user, folder, deploy } = await setup()
    await user.type(folder, '/dist')
    await user.click(deploy)
    await screen.findByText('Checking S3 permissions…')
    const edit = screen.getByRole('button', { name: 'Edit' })
    expect(edit).toBeDisabled()
    rejectLogs(new Error('Offline'))
    const retry = await screen.findByRole('button', { name: 'Retry check' })
    expect(edit).toBeDisabled()
    await user.click(retry)
    await screen.findByText(/AWS denied permission/)
    await user.click(edit)
    expect(screen.getByLabelText('S3 bucket prefix')).toBeEnabled()
  })

  it('retries creation with the existing Build after deletion without reading or deleting the old stack again', async () => {
    mockDeployment('FAILED', 'dispatch', undefined, 'storage')
    jest.spyOn(EnvironmentLogsApi.prototype, 'listEnvironmentLogs').mockResolvedValue({
      data: [
        { details: { transmitter: { id: 'storage' } }, message: { safe_message: 'AccessDenied: s3:CreateBucket' } },
      ],
    } as Awaited<ReturnType<EnvironmentLogsApi['listEnvironmentLogs']>>)
    jest.spyOn(mutations, 'editProjectBuild').mockResolvedValue(undefined)
    const get = jest.mocked(BlueprintMainCallsApi.prototype.getBlueprint)
    const remove = jest.spyOn(mutations, 'deleteBlueprint').mockImplementation(async () => {
      get.mockRejectedValueOnce({ response: { status: 404 } })
    })
    const { user, folder, deploy } = await setup()
    await user.type(folder, '/dist')
    await user.click(deploy)
    await screen.findByText(/AWS denied permission/)
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const prefix = screen.getByLabelText('S3 bucket prefix')
    await user.clear(prefix)
    await user.type(prefix, 'qovery-portfolio')
    const create = jest.mocked(mutations.createBlueprintDeployment)
    create.mockRejectedValueOnce(new Error('Creation failed'))
    await user.click(screen.getByRole('button', { name: 'Replace hosting & redeploy' }))
    await user.click(await screen.findByRole('button', { name: 'Confirm replacement' }))
    const retry = await screen.findByRole('button', { name: 'Retry hosting creation' })
    await waitFor(() => expect(retry).toBeEnabled())
    get.mockClear()
    create.mockResolvedValueOnce({ id: 'new-stack', deployment_id: 'dispatch', environment_id: 'env-1' } as Awaited<
      ReturnType<typeof mutations.createBlueprintDeployment>
    >)
    await user.click(retry)
    await user.click(await screen.findByRole('button', { name: 'Confirm retry' }))
    await waitFor(() => expect(get).toHaveBeenCalledWith('new-stack'))
    expect(get).not.toHaveBeenCalledWith('stack')
    expect(remove).toHaveBeenCalledTimes(1)
    expect(mutations.createProjectBuild).toHaveBeenCalledTimes(1)
    expect(create).toHaveBeenCalledTimes(3)
    expect(create.mock.calls[2]).toEqual(create.mock.calls[1])
  })

  it('recovers when the connection drops while hosting is being removed', async () => {
    mockDeployment('FAILED', 'dispatch', undefined, 'storage')
    jest.spyOn(EnvironmentLogsApi.prototype, 'listEnvironmentLogs').mockResolvedValue({
      data: [
        { details: { transmitter: { id: 'storage' } }, message: { safe_message: 'AccessDenied: s3:CreateBucket' } },
      ],
    } as Awaited<ReturnType<EnvironmentLogsApi['listEnvironmentLogs']>>)
    jest.spyOn(mutations, 'editProjectBuild').mockResolvedValue(undefined)
    const get = jest.mocked(BlueprintMainCallsApi.prototype.getBlueprint)
    // The server accepts the deletion, but its response never reaches the browser.
    const remove = jest.spyOn(mutations, 'deleteBlueprint').mockRejectedValue({ message: 'Network Error' })
    const { user, folder, deploy } = await setup()
    await user.type(folder, '/dist')
    await user.click(deploy)
    await screen.findByText(/AWS denied permission/)
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const prefix = screen.getByLabelText('S3 bucket prefix')
    await user.clear(prefix)
    await user.type(prefix, 'qovery-portfolio')
    await user.click(screen.getByRole('button', { name: 'Replace hosting & redeploy' }))
    await user.click(await screen.findByRole('button', { name: 'Confirm replacement' }))
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(1))
    const retry = await screen.findByRole('button', { name: 'Replace hosting & redeploy' })
    await waitFor(() => expect(retry).toBeEnabled())
    get.mockRejectedValueOnce({ response: { status: 404 } })
    await user.click(retry)
    await user.click(await screen.findByRole('button', { name: 'Confirm replacement' }))
    await waitFor(() => expect(mutations.createBlueprintDeployment).toHaveBeenCalledTimes(2))
    expect(remove).toHaveBeenCalledTimes(1)
    expect(mutations.createProjectBuild).toHaveBeenCalledTimes(1)
  })

  it('keeps the prefix locked when a different service reports a bucket error', async () => {
    mockDeployment('FAILED', 'dispatch', undefined, 'storage')
    jest.spyOn(EnvironmentLogsApi.prototype, 'listEnvironmentLogs').mockResolvedValue({
      data: [
        {
          details: { transmitter: { id: 'another-service' } },
          message: { safe_message: 'AccessDenied: s3:CreateBucket' },
        },
      ],
    } as Awaited<ReturnType<EnvironmentLogsApi['listEnvironmentLogs']>>)
    const { user, folder, deploy } = await setup()
    await user.type(folder, '/dist')
    await user.click(deploy)
    await screen.findByText(/couldn’t set up S3 storage/)
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    await user.click(screen.getByRole('button', { name: 'Hosting' }))
    expect(screen.getByLabelText('S3 bucket prefix')).toBeDisabled()
  })

  it.each([true, false])(
    'replaces failed S3 hosting only after confirmation and successful cleanup (cleanup success %s)',
    async (success) => {
      mockDeployment('FAILED', 'dispatch', undefined, 'storage')
      jest.spyOn(EnvironmentLogsApi.prototype, 'listEnvironmentLogs').mockResolvedValue({
        data: [
          { details: { transmitter: { id: 'storage' } }, message: { safe_message: 'AccessDenied: s3:CreateBucket' } },
        ],
      } as Awaited<ReturnType<EnvironmentLogsApi['listEnvironmentLogs']>>)
      const confirm = jest.spyOn(window, 'confirm')
      jest.spyOn(mutations, 'editProjectBuild').mockResolvedValue(undefined)
      let finishCleanup!: () => void
      const pending = new Promise<void>((resolve) => {
        finishCleanup = resolve
      })
      const remove = jest.spyOn(mutations, 'deleteBlueprint').mockImplementation(async () => {
        jest.mocked(BlueprintMainCallsApi.prototype.getBlueprint).mockImplementationOnce(async () => {
          await pending
          if (success) throw Object.assign(new Error('Removed'), { response: { status: 404 } })
          return {
            data: {
              latest_deployment: {
                phase: 'DELETING',
                status: 'FAILED',
                failed_member: 'cdn',
                execution_id: 'env-1-46',
              },
            },
          } as Awaited<ReturnType<BlueprintMainCallsApi['getBlueprint']>>
        })
      })
      const { user, folder, deploy } = await setup()
      await user.type(folder, '/dist')
      await user.click(deploy)
      await screen.findByText(/AWS denied permission/)
      const logs = screen.getByRole('link', { name: 'View logs' })
      expect(logs).toHaveAttribute('target', '_blank')
      expect(logs).toHaveAttribute(
        'href',
        '/organization/org-1/project/project-1/environment/env-1/service/storage/deployments/logs/env-1-45'
      )
      await user.click(screen.getByRole('button', { name: 'Edit' }))
      const prefix = screen.getByLabelText('S3 bucket prefix')
      await user.clear(prefix)
      await user.type(prefix, 'qovery-portfolio')
      const replace = () => screen.getByRole('button', { name: 'Replace hosting & redeploy' })
      await user.click(replace())
      expect(await screen.findByText('qovery-portfolio')).toBeVisible()
      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(remove).not.toHaveBeenCalled()
      await user.click(replace())
      await user.click(await screen.findByRole('button', { name: 'Confirm replacement' }))
      expect(confirm).not.toHaveBeenCalled()
      expect(await screen.findByText('Removing previous hosting…')).toBeVisible()
      const { container } = renderWithProviders(<StatusChip variant="deployment" status="DELETING" />)
      const removal = screen.getByText('Removing previous hosting…').closest('[role="status"]')?.querySelector('svg')
      expect(removal).toEqual(container.querySelector('svg'))
      expect(removal?.parentElement).toHaveClass('[&_svg]:text-neutral')
      expect(mutations.createBlueprintDeployment).toHaveBeenCalledTimes(1)
      finishCleanup()
      expect(await screen.findByText(success ? 'Deployment failed' : /Couldn’t remove the CDN/)).toBeVisible()
      expect(screen.queryByRole('link', { name: 'View logs' })?.getAttribute('href')).toBe(
        success
          ? '/organization/org-1/project/project-1/environment/env-1/service/storage/deployments/logs/env-1-45'
          : '/organization/org-1/project/project-1/environment/env-1/deployment/env-1-46'
      )
      expect(screen.queryByText('Removing previous hosting…')).not.toBeInTheDocument()
      expect(mutations.createBlueprintDeployment).toHaveBeenCalledTimes(success ? 2 : 1)
      expect(remove).toHaveBeenCalledWith({ blueprintId: 'stack' })
      expect(mutations.createProjectBuild).toHaveBeenCalledTimes(1)
      expect(mutations.createBlueprintDeployment).toHaveBeenLastCalledWith(
        expect.objectContaining({
          payload: expect.objectContaining({
            variables: expect.arrayContaining([
              { name: 'bucket_name', value: success ? 'qovery-portfolio' : 'portfolio' },
            ]),
            stage_sources: [{ stage: 'site', build: { build_id: 'build', tag: 'latest' } }],
          }),
        })
      )
    }
  )

  it('edits the failed Build and retries the same stack with a missing variable', async () => {
    mockDeployment('FAILED')
    jest.spyOn(mutations, 'editProjectBuild').mockResolvedValue(undefined)
    jest
      .spyOn(variableMutations, 'createVariable')
      .mockResolvedValue({ id: 'var' } as Awaited<ReturnType<typeof variableMutations.createVariable>>)
    jest.spyOn(mutations, 'deployBlueprint').mockResolvedValue({ deployment_id: 'retry', execution_id: 'run2' })
    const { user, folder, deploy } = await setup()
    await user.type(folder, '/dist')
    await user.click(deploy)
    await screen.findByText('Deployment failed')
    expect(screen.getByText('Set up hosting').closest('button')).toBeNull()
    expect(screen.queryByText(/Hosting is ready|View setup logs/)).not.toBeInTheDocument()
    expect(screen.getByText('Skipped')).toBeInTheDocument()
    const { container } = renderWithProviders(<StatusChip variant="deployment" status="DEPLOYMENT_ERROR" />)
    expect(screen.getByText('Failed').querySelector('svg')).toEqual(container.querySelector('svg'))
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    expect(screen.getByLabelText('Output directory')).toHaveValue('/dist')
    expect(screen.getByText('1/2')).toBeVisible()
    expect(screen.getByText('Frontend configuration')).toBeVisible()
    expect(screen.getByLabelText('Name')).toBeDisabled()
    expect(screen.getByText('No environment variables added yet')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Paste .env' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Add secret' }))
    await user.type(await screen.findByLabelText('Variable'), 'BUILD_TOKEN')
    await user.type(screen.getByLabelText('Value'), 'test-value')
    await user.click(screen.getByRole('button', { name: /confirm/i }))
    await screen.findByText('BUILD_TOKEN')
    expect(screen.queryByText('No environment variables added yet')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Redeploy' }))
    await waitFor(() => expect(mutations.deployBlueprint).toHaveBeenCalledWith({ blueprintId: 'stack' }))
    expect(variableMutations.createVariable).toHaveBeenCalledWith({
      variableRequest: expect.objectContaining({
        key: 'BUILD_TOKEN',
        value: 'test-value',
        is_secret: true,
        variable_scope: 'BUILD',
        variable_parent_id: 'build',
      }),
    })
    expect(mutations.createProjectBuild).toHaveBeenCalledTimes(1)
    expect(mutations.createBlueprintDeployment).toHaveBeenCalledTimes(1)
  })
  it('lets the user reopen the repository after a failure', async () => {
    mockDeployment('FAILED')
    const { user, folder, deploy } = await setup()
    await user.type(folder, '/dist')
    await user.click(deploy)
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    expect(screen.getByRole('button', { name: 'Pick acme/portfolio' })).toBeInTheDocument()
    expect(screen.getByLabelText('Output directory')).toHaveValue('/dist')
  })
  it.each([
    ['hosting', 'Hosting'],
    ['variables', 'Environment variables'],
  ] as const)('opens %s based on the error section regardless of wording', async (section, label) => {
    jest
      .mocked(mutations.createProjectBuild)
      .mockRejectedValueOnce(new FrontendSettingsError(section, 'Please check the settings'))
    const { user, folder, deploy } = await setup()
    await user.type(folder, '/dist')
    await user.click(deploy)
    await waitFor(() => expect(screen.getByRole('button', { name: label })).toHaveAttribute('aria-expanded', 'true'))
  })

  it('links to deployment logs when no Terraform member matches the failure', async () => {
    mockDeployment('FAILED')
    const { user, folder, deploy } = await setup()
    await user.type(folder, '/dist')
    await user.click(deploy)
    expect(await screen.findByRole('link', { name: 'View logs' })).toHaveAttribute(
      'href',
      '/organization/org-1/project/project-1/environment/env-1/deployment/env-1-45'
    )
  })

  it('keeps the form open if the stack request is rejected', async () => {
    jest
      .mocked(mutations.createBlueprintDeployment)
      .mockRejectedValue({ response: { status: 400 }, message: 'Invalid stack' })
    jest.spyOn(mutations, 'deleteProjectBuild').mockResolvedValue(undefined)
    const { user, folder, deploy, onExit } = await setup()
    await user.type(folder, '/dist')
    await user.click(deploy)
    await waitFor(() => expect(mutations.deleteProjectBuild).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(deploy).toBeEnabled())
    expect(screen.queryByText('Invalid stack')).not.toBeInTheDocument()
    expect(onExit).not.toHaveBeenCalled()
    expect(folder).toHaveValue('/dist')
  })
  it('keeps the form open after a Build rejection', async () => {
    jest.mocked(mutations.createProjectBuild).mockRejectedValue(new Error('Missing Dockerfile'))
    const { user, folder, deploy, onExit } = await setup()
    await user.type(folder, '/dist')
    await user.click(deploy)
    await waitFor(() => expect(mutations.createProjectBuild).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(deploy).toBeEnabled())
    expect(screen.queryByText('Deployment issue')).not.toBeInTheDocument()
    expect(screen.queryByText('Missing Dockerfile')).not.toBeInTheDocument()
    expect(onExit).not.toHaveBeenCalled()
    expect(folder).toHaveValue('/dist')
  })
  it.each([
    ['AWS', 'PRODUCTION'],
    ['GCP', 'DEVELOPMENT'],
  ])('blocks %s %s even via direct navigation', (provider, mode) => {
    mockEnvironment.mockReturnValue({ data: { cluster_id: 'cluster', mode, cloud_provider: { provider } } })
    renderWithProviders(<StaticFrontendCreationFlow onExit={jest.fn()} />)
    expect(screen.getByText('1/1')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Deploy' })).not.toBeInTheDocument()
  })
})
