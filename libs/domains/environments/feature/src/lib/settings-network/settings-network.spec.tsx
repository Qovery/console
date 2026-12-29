import { QueryClient, focusManager } from '@tanstack/react-query'
import { type AxiosResponse } from 'axios'
import {
  type AllowedTrafficSourceResponse,
  type CloudVendorEnum,
  type Cluster,
  ClustersApi,
  type Environment,
  type EnvironmentAllowedTrafficSourceCandidatesResponse,
  type EnvironmentAllowedTrafficSourcesResponse,
  EnvironmentMainCallsApi,
  EnvironmentNetworkApi,
  type EnvironmentNetworkIsolationStatusResponse,
  type EnvironmentStatus,
  type KubernetesEnum,
} from 'qovery-typescript-axios'
import { useState } from 'react'
import selectEvent from 'react-select-event'
import * as clustersDomain from '@qovery/domains/clusters/feature'
import { type AnyService } from '@qovery/domains/services/data-access'
import * as sharedUi from '@qovery/shared/ui'
import { act, renderWithProviders, screen, waitFor, within } from '@qovery/shared/util-tests'
import { queries } from '@qovery/state/util-queries'
import * as useDeployEnvironmentImport from '../hooks/use-deploy-environment/use-deploy-environment'
import * as useDeploymentStatusImport from '../hooks/use-deployment-status/use-deployment-status'
import * as useEditEnvironmentImport from '../hooks/use-edit-environment/use-edit-environment'
import * as useEnvironmentServicesImport from '../hooks/use-environment-services/use-environment-services'
import * as useEnvironmentImport from '../hooks/use-environment/use-environment'
import * as useNetworkIsolationDeploymentEndImport from '../hooks/use-network-isolation-deployment-end/use-network-isolation-deployment-end'
import * as useNetworkIsolationStatusImport from '../hooks/use-network-isolation-status/use-network-isolation-status'
import { SettingsNetwork } from './settings-network'

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-1', projectId: 'proj-1', environmentId: 'env-1' }),
}))

const UNSUPPORTED_LINE =
  "Network isolation isn't available on this cluster kind. It works on managed AWS (EKS), Azure (AKS), Google Cloud (GKE) and Scaleway (Kapsule) clusters."

const environment = (overrides: Partial<Environment> = {}) =>
  ({
    id: 'env-1',
    name: 'staging',
    cluster_id: 'cluster-1',
    isolated: true,
    project: { id: 'proj-1' },
    ...overrides,
  }) as Environment

const sourcesList = (
  sources: AllowedTrafficSourceResponse[] = [],
  overrides: Partial<EnvironmentAllowedTrafficSourcesResponse> = {}
): EnvironmentAllowedTrafficSourcesResponse => ({
  cluster_id: 'cluster-1',
  cluster_name: 'production',
  isolation: { isolated: true, state: 'APPLIED', reason: null },
  sources,
  removed_since_last_deploy: [],
  ...overrides,
})

const NO_CANDIDATES: EnvironmentAllowedTrafficSourceCandidatesResponse = { environments: [], projects: [] }

const cluster = (cloud_provider: CloudVendorEnum = 'AWS', kubernetes: KubernetesEnum = 'MANAGED') =>
  ({ id: 'cluster-1', name: 'cluster', cloud_provider, kubernetes }) as Cluster

type StatusQuery = Partial<{
  data: EnvironmentNetworkIsolationStatusResponse
  isLoading: boolean
  isError: boolean
  isDeploymentRunning: boolean
  isRefreshingAfterDeployment: boolean
}>

type ListQuery<T> = Partial<{ data: T[]; isLoading: boolean; isError: boolean }>

const deployEnvironment = jest.fn()
const editEnvironment = jest.fn()
const openModalConfirmation = jest.fn()

function setup({
  env = environment(),
  environmentLoading = false,
  environmentError = false,
  clusters = [cluster()],
  clustersQuery = {},
  status = { data: { isolated: true, state: 'APPLIED', reason: null } },
  services = [],
  servicesQuery = {},
  useDeploymentEndMock,
  realDeploymentEnd = false,
  sources = sourcesList(),
  isSourcesReadFailing = false,
  candidates = NO_CANDIDATES,
  freshEnvironment = env,
  realConfirmationModal = false,
  realServicesQuery = false,
  realClustersQuery = false,
}: {
  env?: Environment
  environmentLoading?: boolean
  environmentError?: boolean
  clusters?: Cluster[]
  clustersQuery?: ListQuery<Cluster>
  status?: StatusQuery
  services?: AnyService[]
  servicesQuery?: ListQuery<AnyService>
  useDeploymentEndMock?: typeof useNetworkIsolationDeploymentEndImport.useNetworkIsolationDeploymentEnd
  realDeploymentEnd?: boolean
  sources?: EnvironmentAllowedTrafficSourcesResponse
  isSourcesReadFailing?: boolean
  candidates?: EnvironmentAllowedTrafficSourceCandidatesResponse
  freshEnvironment?: Environment
  realConfirmationModal?: boolean
  realServicesQuery?: boolean
  realClustersQuery?: boolean
} = {}) {
  jest.spyOn(useEnvironmentImport, 'useEnvironment').mockReturnValue({
    data: environmentLoading || environmentError ? undefined : env,
    isLoading: environmentLoading,
    isError: environmentError,
  } as ReturnType<typeof useEnvironmentImport.useEnvironment>)
  if (!realClustersQuery) {
    jest.spyOn(clustersDomain, 'useClusters').mockReturnValue({
      data: clusters,
      isLoading: false,
      isError: false,
      ...clustersQuery,
    } as ReturnType<typeof clustersDomain.useClusters>)
  }
  if (!realServicesQuery) {
    jest.spyOn(useEnvironmentServicesImport, 'useEnvironmentServices').mockReturnValue({
      data: services,
      isLoading: false,
      isError: false,
      ...servicesQuery,
    } as unknown as ReturnType<typeof useEnvironmentServicesImport.useEnvironmentServices>)
  }
  jest.spyOn(useNetworkIsolationStatusImport, 'useNetworkIsolationStatus').mockReturnValue({
    isLoading: false,
    isError: false,
    ...status,
  } as unknown as ReturnType<typeof useNetworkIsolationStatusImport.useNetworkIsolationStatus>)
  if (!realDeploymentEnd) {
    jest.spyOn(useNetworkIsolationDeploymentEndImport, 'useNetworkIsolationDeploymentEnd').mockImplementation(
      useDeploymentEndMock ??
        (() => ({
          isDeploymentRunning: status.isDeploymentRunning ?? false,
          isRefreshingAfterDeployment: status.isRefreshingAfterDeployment ?? false,
        }))
    )
  }
  const getSources = jest
    .spyOn(EnvironmentNetworkApi.prototype, 'getEnvironmentAllowedTrafficSources')
    .mockResolvedValue({ data: sources } as AxiosResponse<EnvironmentAllowedTrafficSourcesResponse>)
  if (isSourcesReadFailing) getSources.mockRejectedValue(new Error('network'))
  const listCandidates = jest
    .spyOn(EnvironmentNetworkApi.prototype, 'listEnvironmentAllowedTrafficSourceCandidates')
    .mockResolvedValue({ data: candidates } as AxiosResponse<EnvironmentAllowedTrafficSourceCandidatesResponse>)
  const editSources = jest
    .spyOn(EnvironmentNetworkApi.prototype, 'editEnvironmentAllowedTrafficSources')
    .mockImplementation(
      async (_, { sources: sent }) =>
        ({
          data: sourcesList(
            sent.map(({ kind, id }) => ({
              ...(sources.sources.find((source) => source.kind === kind && source.id === id) ?? {
                kind,
                id,
                name: kind === 'PROJECT' ? 'payments' : 'api',
                visible: true,
                project_id: null,
                project_name: kind === 'ENVIRONMENT' ? 'payments' : null,
                cluster_id: null,
                cluster_name: null,
                environment_count_on_cluster: kind === 'PROJECT' ? 2 : null,
              }),
              state: 'PENDING_REDEPLOY',
              reason: 'CHANGED_SINCE_LAST_DEPLOY',
            }))
          ),
        }) as AxiosResponse<EnvironmentAllowedTrafficSourcesResponse>
    )
  jest.spyOn(useDeployEnvironmentImport, 'useDeployEnvironment').mockReturnValue({
    mutate: deployEnvironment,
    isLoading: false,
  } as unknown as ReturnType<typeof useDeployEnvironmentImport.useDeployEnvironment>)

  if (!realConfirmationModal) {
    jest.spyOn(sharedUi, 'useModalConfirmation').mockReturnValue({ openModalConfirmation })
  }
  jest.spyOn(useEditEnvironmentImport, 'useEditEnvironment').mockReturnValue({
    mutateAsync: editEnvironment,
  } as unknown as ReturnType<typeof useEditEnvironmentImport.useEditEnvironment>)
  const getEnvironment = jest
    .spyOn(EnvironmentMainCallsApi.prototype, 'getEnvironment')
    .mockResolvedValue({ data: freshEnvironment } as AxiosResponse<Environment>)
  editEnvironment.mockImplementation(async ({ payload }) => ({ ...freshEnvironment, ...payload }))

  return { ...renderWithProviders(<SettingsNetwork />), getEnvironment, getSources, listCandidates, editSources }
}

afterEach(() => {
  jest.restoreAllMocks()
  deployEnvironment.mockReset()
  editEnvironment.mockReset()
  openModalConfirmation.mockReset()
  focusManager.setFocused(undefined)
})

describe('SettingsNetwork', () => {
  it('shows a skeleton while the environment loads', () => {
    setup({ environmentLoading: true })

    expect(screen.getByTestId('settings-network-loading')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Network' })).toBeInTheDocument()
    expect(screen.queryByText('Isolation status')).not.toBeInTheDocument()
  })

  it('says the environment is unavailable when its read fails', () => {
    setup({ environmentError: true })

    expect(screen.getByText('Environment unavailable. Reload the page to try again.')).toBeInTheDocument()
    expect(screen.queryByText('Isolation status')).not.toBeInTheDocument()
  })

  it('shows a skeleton and never "Applied" while the status loads', () => {
    setup({ status: { isLoading: true } })

    expect(screen.getByTestId('network-isolation-status-loading')).toBeInTheDocument()
    expect(screen.queryByText('Applied')).not.toBeInTheDocument()
  })

  it('shows a skeleton and never the cached "Applied" while the status is read again after a deployment', () => {
    setup({
      status: { data: { isolated: true, state: 'APPLIED', reason: null }, isRefreshingAfterDeployment: true },
    })

    expect(screen.getByTestId('network-isolation-status-loading')).toBeInTheDocument()
    expect(screen.queryByText('Applied')).not.toBeInTheDocument()
  })

  it('keeps the same status region from the skeleton to the status, so the new status is announced', () => {
    let showStatus: () => void = () => undefined
    function useDeploymentEndRefreshed() {
      const [isRefreshingAfterDeployment, setIsRefreshingAfterDeployment] = useState(true)
      showStatus = () => setIsRefreshingAfterDeployment(false)
      return { isDeploymentRunning: false, isRefreshingAfterDeployment }
    }
    setup({ useDeploymentEndMock: useDeploymentEndRefreshed })
    const region = screen.getByRole('status')
    expect(region).toContainElement(screen.getByTestId('network-isolation-status-loading'))

    act(() => showStatus())

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('status')).toBe(region)
    expect(region).toBeInTheDocument()
    expect(region).toHaveTextContent('Applied')
  })

  it('shows "Status unavailable" and never "Applied" when the status read fails', () => {
    setup({ status: { isError: true, data: { isolated: true, state: 'APPLIED', reason: null } } })

    expect(screen.getByText('Status unavailable. Reload the page to try again.')).toBeInTheDocument()
    expect(screen.queryByText('Applied')).not.toBeInTheDocument()
  })

  it('shows the applied status from the API', () => {
    setup()

    expect(screen.getByText('Applied')).toBeInTheDocument()
    expect(screen.getByText(/not a check of its traffic/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Redeploy now' })).not.toBeInTheDocument()
  })

  it('redeploys the environment from a pending status', async () => {
    const { userEvent } = setup({
      status: { data: { isolated: true, state: 'PENDING_REDEPLOY', reason: 'SETTINGS_CHANGED' } },
    })

    expect(screen.getByText('Redeploy needed')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Redeploy now' }))

    expect(deployEnvironment).toHaveBeenCalledWith({ environmentId: 'env-1' })
  })

  it('offers a first deployment when the environment was never deployed', () => {
    setup({ status: { data: { isolated: true, state: 'PENDING_REDEPLOY', reason: 'NEVER_DEPLOYED' } } })

    expect(screen.getByRole('button', { name: 'Deploy now' })).toBeInTheDocument()
  })

  it('links to the deployment logs after a failed deployment', () => {
    setup({ status: { data: { isolated: true, state: 'PENDING_REDEPLOY', reason: 'LAST_DEPLOYMENT_FAILED' } } })

    expect(screen.getByRole('link', { name: 'See deployment logs' })).toHaveAttribute(
      'href',
      '/organization/org-1/project/proj-1/environment/env-1/deployments'
    )
    expect(screen.getByRole('button', { name: 'Redeploy now' })).toBeInTheDocument()
  })

  it("links to the cluster's advanced settings when the kill switch is on", () => {
    setup({ status: { data: { isolated: true, state: 'NOT_APPLIED', reason: 'KILL_SWITCH_ON' } } })

    expect(screen.getByRole('link', { name: 'Cluster advanced settings' })).toHaveAttribute(
      'href',
      '/organization/org-1/cluster/cluster-1/settings/advanced-settings'
    )
  })

  it('says a deployment is running instead of offering a redeploy', () => {
    setup({
      status: {
        data: { isolated: true, state: 'PENDING_REDEPLOY', reason: 'SETTINGS_CHANGED' },
        isDeploymentRunning: true,
      },
    })

    expect(screen.getByText('A deployment is running. The status updates when it ends.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Redeploy now' })).not.toBeInTheDocument()
  })

  const isolatedWithPorts = () =>
    environment({
      isolated: true,
      isolation_open_ports: [{ service_id: 'service-1', port: 8443, protocol: 'TCP' }],
    })

  it('shows a skeleton and nothing editable while the services load', () => {
    setup({ env: isolatedWithPorts(), servicesQuery: { data: undefined, isLoading: true } })

    expect(screen.getByTestId('network-isolation-form-loading')).toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: 'Isolate this environment' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('lists the open ports read-only, without a service name, when the services read fails', () => {
    setup({ env: isolatedWithPorts(), servicesQuery: { data: undefined, isError: true } })

    expect(screen.getByText(/services couldn't be loaded, so these settings can't be edited/)).toBeInTheDocument()
    expect(screen.getByText('Isolation is requested.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Open ports', level: 3 })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Open ports' })).toHaveTextContent(/^8443\/TCP$/)
    expect(screen.queryByRole('switch', { name: 'Isolate this environment' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('locks the form, and keeps the draft, when a refetch of the services fails', async () => {
    const listServices = jest
      .spyOn(EnvironmentMainCallsApi.prototype, 'listServicesByEnvironmentId')
      .mockResolvedValueOnce({ data: { results: [webhook] } } as AxiosResponse)
      .mockRejectedValue(new Error('network'))
    const { userEvent } = setup({ env: isolatedWithPorts(), realServicesQuery: true })

    await userEvent.click(await screen.findByRole('switch', { name: 'Isolate this environment' }))
    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "The environment's services couldn't be refreshed. Editing is paused until they load again"
    )
    expect(listServices).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('switch', { name: 'Isolate this environment' })).not.toBeChecked()
    expect(screen.getByRole('switch', { name: 'Isolate this environment' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('shows the toggle off and no open ports when isolation is off', () => {
    setup({
      env: environment({ isolated: false, isolation_open_ports: [] }),
      status: { data: { isolated: false, state: 'NOT_APPLIED', reason: 'ISOLATION_OFF' } },
    })

    expect(screen.getByRole('switch', { name: 'Isolate this environment' })).not.toBeChecked()
    expect(screen.getByText('Off')).toBeInTheDocument()
    expect(screen.queryByText('Open ports')).not.toBeInTheDocument()
  })

  it.each<[CloudVendorEnum, KubernetesEnum]>([
    ['AWS', 'SELF_MANAGED'],
    ['AWS', 'PARTIALLY_MANAGED'],
    ['ON_PREMISE', 'MANAGED'],
  ])('shows only the unavailable line on a %s %s cluster with isolation off', (cloudProvider, kubernetes) => {
    setup({ env: environment({ isolated: false }), clusters: [cluster(cloudProvider, kubernetes)] })

    expect(screen.getByText(UNSUPPORTED_LINE)).toBeInTheDocument()
    expect(screen.queryByText('Isolation status')).not.toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: 'Isolate this environment' })).not.toBeInTheDocument()
  })

  it('shows a skeleton, neither the status nor the unavailable line, while the clusters load', () => {
    setup({ env: environment({ isolated: false }), clustersQuery: { data: undefined, isLoading: true } })

    expect(screen.getByTestId('settings-network-loading')).toBeInTheDocument()
    expect(screen.queryByText('Isolation status')).not.toBeInTheDocument()
    expect(screen.queryByText(UNSUPPORTED_LINE)).not.toBeInTheDocument()
  })

  it("shows the API's status, not the unavailable line, when the clusters read fails", () => {
    setup({
      env: environment({ isolated: false }),
      clustersQuery: { data: undefined, isError: true },
      status: { data: { isolated: false, state: 'NOT_APPLIED', reason: 'ISOLATION_OFF' } },
    })

    expect(screen.getByText('Isolation status')).toBeInTheDocument()
    expect(screen.getByText('Off')).toBeInTheDocument()
    expect(screen.queryByText(UNSUPPORTED_LINE)).not.toBeInTheDocument()
  })

  it('keeps the status on an unsupported cluster when isolation is stored on', () => {
    setup({
      env: environment({ isolated: true }),
      clusters: [cluster('AWS', 'SELF_MANAGED')],
      status: { data: { isolated: true, state: 'NOT_APPLIED', reason: 'CLUSTER_NOT_SUPPORTED' } },
    })

    expect(screen.queryByText(UNSUPPORTED_LINE)).not.toBeInTheDocument()
    expect(screen.getByText('Not available')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Isolate this environment' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Isolate this environment' })).toBeEnabled()
  })

  it('shows the status on a supported cluster with isolation off', () => {
    setup({
      env: environment({ isolated: false }),
      status: { data: { isolated: false, state: 'NOT_APPLIED', reason: 'ISOLATION_OFF' } },
    })

    expect(screen.queryByText(UNSUPPORTED_LINE)).not.toBeInTheDocument()
    expect(screen.getByText('Isolation status')).toBeInTheDocument()
  })
})

const webhook = {
  id: 'service-1',
  name: 'webhook',
  service_type: 'CONTAINER',
  serviceType: 'CONTAINER',
  icon_uri: 'app://qovery-console/container',
} as AnyService
const api = {
  id: 'service-2',
  name: 'api',
  service_type: 'APPLICATION',
  serviceType: 'APPLICATION',
  icon_uri: 'app://qovery-console/application',
} as AnyService
const argoCdApp = {
  id: 'argocd-1',
  name: 'imported',
  service_type: 'ARGOCD_APP',
  serviceType: 'ARGOCD_APP',
  icon_uri: 'app://qovery-console/argocd',
} as AnyService

describe('SettingsNetwork form', () => {
  const isolatedEnvironment = (overrides: Partial<Environment> = {}) =>
    environment({
      mode: 'STAGING',
      isolated: true,
      isolation_open_ports: [{ service_id: 'service-1', port: 8443, protocol: 'TCP' }],
      ...overrides,
    })

  const toggle = () => screen.getByRole('switch', { name: 'Isolate this environment' })
  const save = () => screen.getByRole('button', { name: 'Save' })
  const sentPayload = () => editEnvironment.mock.calls[0][0].payload

  it('sends the name and mode of a fresh read, PREVIEW included, and no isolation field when nothing changed', async () => {
    const { userEvent, getEnvironment } = setup({
      env: isolatedEnvironment(),
      freshEnvironment: isolatedEnvironment({ name: 'renamed-meanwhile', mode: 'PREVIEW' }),
      services: [webhook],
    })

    await userEvent.click(save())

    expect(getEnvironment).toHaveBeenCalledWith('env-1')
    expect(editEnvironment).toHaveBeenCalledWith({
      environmentId: 'env-1',
      payload: { name: 'renamed-meanwhile', mode: 'PREVIEW' },
    })
  })

  it('reads the environment again before the PUT, whatever the cache holds', async () => {
    const fetchQuery = jest.spyOn(QueryClient.prototype, 'fetchQuery')
    const { userEvent } = setup({ env: isolatedEnvironment(), services: [webhook] })

    await userEvent.click(save())

    expect(fetchQuery).toHaveBeenCalledWith(
      expect.objectContaining({
        queryKey: queries.environments.details({ environmentId: 'env-1' }).queryKey,
        staleTime: 0,
      })
    )
  })

  it('turns isolation on without sending the unchanged open ports', async () => {
    const env = isolatedEnvironment({ isolated: false })
    const { userEvent } = setup({ env, services: [webhook] })

    expect(screen.getByText('1 open port is kept and applies again when isolation is turned on.')).toBeInTheDocument()
    expect(screen.queryByText('Open ports')).not.toBeInTheDocument()
    await userEvent.click(toggle())
    expect(screen.getByText('Open ports')).toBeInTheDocument()
    expect(
      screen.getByText(/An open port accepts connections from any address that can reach the service's pods/)
    ).toBeInTheDocument()
    await userEvent.click(save())

    expect(sentPayload()).toEqual({ name: 'staging', mode: 'STAGING', isolated: true })
  })

  it('asks for a confirmation before turning a stored isolation off, and sends no open ports', async () => {
    const { userEvent } = setup({ env: isolatedEnvironment(), services: [webhook] })

    await userEvent.click(toggle())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('1 open port is kept and applies again when isolation is turned on.')).toBeInTheDocument()
    await userEvent.click(save())

    expect(openModalConfirmation).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Turn off network isolation', confirmationAction: 'turn off' })
    )
    expect(editEnvironment).not.toHaveBeenCalled()
    await act(() => openModalConfirmation.mock.calls[0][0].action())

    expect(sentPayload()).toEqual({ name: 'staging', mode: 'STAGING', isolated: false })
  })

  it('adds the first open port from the empty state', async () => {
    const { userEvent } = setup({ env: isolatedEnvironment({ isolation_open_ports: [] }), services: [webhook] })

    expect(screen.getByText('No open ports')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Service' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Add port' }))

    expect(screen.getAllByRole('combobox', { name: 'Service' })).toHaveLength(1)
    expect(screen.getByPlaceholderText('Container port')).toBeInTheDocument()
    expect(screen.queryByText('No open ports')).not.toBeInTheDocument()
  })

  it('sends an empty list only when the person removed every open port', async () => {
    const { userEvent } = setup({ env: isolatedEnvironment(), services: [webhook] })

    await userEvent.click(screen.getByRole('button', { name: 'Remove port 8443/TCP of webhook' }))
    expect(screen.getByText('No open ports')).toBeInTheDocument()
    expect(screen.getByText('Add a port that other workloads must reach.')).toBeInTheDocument()
    await userEvent.click(save())

    expect(sentPayload()).toEqual({ name: 'staging', mode: 'STAGING', isolation_open_ports: [] })
  })

  it('sends the edited list with a new open port', async () => {
    const { userEvent } = setup({ env: isolatedEnvironment(), services: [webhook, api, argoCdApp] })

    await userEvent.click(screen.getByRole('button', { name: 'Add port' }))
    const serviceSelects = screen.getAllByRole('combobox', { name: 'Service' })
    expect(within(serviceSelects[1]).queryByRole('option', { name: 'imported' })).not.toBeInTheDocument()
    await userEvent.selectOptions(serviceSelects[1], 'service-2')
    await userEvent.type(screen.getAllByRole('textbox', { name: 'Container port' })[1], '9000')
    await userEvent.selectOptions(screen.getAllByRole('combobox', { name: 'Protocol' })[1], 'UDP')
    await userEvent.click(save())

    expect(sentPayload()).toEqual({
      name: 'staging',
      mode: 'STAGING',
      isolation_open_ports: [
        { service_id: 'service-1', port: 8443, protocol: 'TCP' },
        { service_id: 'service-2', port: 9000, protocol: 'UDP' },
      ],
    })
  })

  it('checks the service, the port range and duplicates inline, and sends nothing while they fail', async () => {
    const { userEvent } = setup({ env: isolatedEnvironment(), services: [webhook] })

    await userEvent.click(screen.getByRole('button', { name: 'Add port' }))
    await userEvent.click(save())
    expect(await screen.findByText('Select a service.')).toBeInTheDocument()

    await userEvent.selectOptions(screen.getAllByRole('combobox', { name: 'Service' })[1], 'service-1')
    await userEvent.type(screen.getAllByRole('textbox', { name: 'Container port' })[1], '70000')
    expect(await screen.findByText('Enter a port between 1 and 65535.')).toBeInTheDocument()

    await userEvent.clear(screen.getAllByRole('textbox', { name: 'Container port' })[1])
    await userEvent.type(screen.getAllByRole('textbox', { name: 'Container port' })[1], '8443')
    expect(await screen.findByText('This port is already open for this service.')).toBeInTheDocument()
    await userEvent.click(save())
    expect(editEnvironment).not.toHaveBeenCalled()

    await userEvent.selectOptions(screen.getAllByRole('combobox', { name: 'Protocol' })[1], 'UDP')
    expect(screen.queryByText('This port is already open for this service.')).not.toBeInTheDocument()
    await userEvent.click(save())
    expect(editEnvironment).toHaveBeenCalledTimes(1)
  })

  it('ties each row error to its control', async () => {
    const { userEvent } = setup({ env: isolatedEnvironment(), services: [webhook] })

    await userEvent.click(screen.getByRole('button', { name: 'Add port' }))
    await userEvent.click(save())
    await userEvent.type(screen.getAllByRole('textbox', { name: 'Container port' })[1], '70000')

    expect(
      await screen.findByRole('textbox', {
        name: 'Container port',
        description: 'Enter a port between 1 and 65535.',
      })
    ).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('combobox', { name: 'Service', description: 'Select a service.' })).toHaveAttribute(
      'aria-invalid',
      'true'
    )
    expect(screen.getAllByRole('textbox', { name: 'Container port' })[0]).not.toHaveAttribute('aria-invalid')
  })

  it('allows at most 10 open ports', async () => {
    const ports = Array.from({ length: 9 }, (_, index) => ({
      service_id: 'service-1',
      port: 8000 + index,
      protocol: 'TCP' as const,
    }))
    const { userEvent } = setup({ env: isolatedEnvironment({ isolation_open_ports: ports }), services: [webhook] })

    expect(screen.queryByText('At most 10 open ports per environment.')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Add port' }))

    expect(screen.getByRole('button', { name: 'Add port' })).toBeDisabled()
    expect(screen.getByText('At most 10 open ports per environment.')).toBeInTheDocument()
  })

  it('keeps an open port whose service is gone, and it never blocks Save', async () => {
    const { userEvent } = setup({
      env: isolatedEnvironment({
        isolation_open_ports: [
          { service_id: 'deleted-service', port: 53, protocol: 'UDP' },
          { service_id: 'service-1', port: 8443, protocol: 'TCP' },
        ],
      }),
      services: [webhook],
    })

    expect(screen.getByText('Service not found')).toBeInTheDocument()
    expect(screen.getByText('This service no longer exists. You can remove this port.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove port 8443/TCP of webhook' }))
    expect(save()).toBeEnabled()
    await userEvent.click(save())

    expect(sentPayload().isolation_open_ports).toEqual([{ service_id: 'deleted-service', port: 53, protocol: 'UDP' }])
  })

  it('disables the toggle with its reason on an environment with ArgoCD apps and isolation off', () => {
    setup({ env: environment({ isolated: false }), services: [webhook, argoCdApp] })

    expect(
      screen.getByRole('switch', {
        name: 'Isolate this environment',
        description: /Not available: this environment has apps imported from ArgoCD/,
      })
    ).toBeDisabled()
  })

  it('keeps the toggle enabled on an environment with ArgoCD apps and isolation on', () => {
    setup({ env: isolatedEnvironment(), services: [webhook, argoCdApp] })

    expect(toggle()).toBeEnabled()
    expect(screen.queryByText(/Not available: this environment has apps imported from ArgoCD/)).not.toBeInTheDocument()
  })

  it.each([
    ['fails', { data: undefined, isError: true }],
    ['lacks the environment', { data: [{ ...cluster(), id: 'other-cluster' }] }],
  ])('disables turning isolation on when the cluster list %s', (_, clustersQuery) => {
    setup({ env: environment({ isolated: false }), services: [webhook], clustersQuery })

    expect(toggle()).toBeDisabled()
    expect(screen.getByText(/Not available: this environment's cluster couldn't be read/)).toBeInTheDocument()
  })

  it('keeps turning isolation off possible when the cluster list fails', () => {
    setup({ env: isolatedEnvironment(), services: [webhook], clustersQuery: { data: undefined, isError: true } })

    expect(toggle()).toBeEnabled()
    expect(screen.queryByText(/Not available/)).not.toBeInTheDocument()
  })

  it('locks the controls while a save is pending, then takes the saved values', async () => {
    let finishSave: (environment: Environment) => void = () => undefined
    const { userEvent } = setup({ env: isolatedEnvironment({ isolated: false }), services: [webhook] })
    editEnvironment.mockImplementation(
      () =>
        new Promise<Environment>((resolve) => {
          finishSave = resolve
        })
    )

    await userEvent.click(toggle())
    await userEvent.click(save())

    await waitFor(() => expect(toggle()).toBeDisabled())
    expect(screen.getByRole('button', { name: 'Remove port 8443/TCP of webhook' })).toBeDisabled()
    expect(screen.getByRole('textbox', { name: 'Container port' })).toBeDisabled()
    expect(save()).toBeDisabled()
    await act(async () =>
      finishSave(
        isolatedEnvironment({ isolation_open_ports: [{ service_id: 'service-1', port: 9000, protocol: 'UDP' }] })
      )
    )
    expect(toggle()).toBeEnabled()
    expect(toggle()).toBeChecked()
    expect(screen.getByRole('textbox', { name: 'Container port' })).toHaveValue('9000')
    expect(screen.getByRole('button', { name: 'Remove port 9000/UDP of webhook' })).toBeEnabled()
  })

  it('lets a draft turned on be turned off once turning on is blocked by a cluster refetch', async () => {
    jest
      .spyOn(ClustersApi.prototype, 'listOrganizationCluster')
      .mockResolvedValueOnce({ data: { results: [cluster()] } } as AxiosResponse)
      .mockResolvedValue({ data: { results: [] } } as AxiosResponse)
    const { userEvent } = setup({
      env: isolatedEnvironment({ isolated: false }),
      services: [webhook],
      realClustersQuery: true,
    })

    await userEvent.click(await screen.findByRole('switch', { name: 'Isolate this environment' }))
    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })

    expect(await screen.findByText(/Not available: this environment's cluster couldn't be read/)).toBeInTheDocument()
    expect(toggle()).toBeChecked()
    expect(toggle()).toBeEnabled()
    expect(save()).toBeDisabled()
    await userEvent.click(toggle())

    expect(toggle()).not.toBeChecked()
    expect(toggle()).toBeDisabled()
    expect(save()).toBeEnabled()
  })

  it('stops a turned-off isolation from being turned on again on an unsupported cluster', async () => {
    const { userEvent } = setup({
      env: isolatedEnvironment(),
      services: [webhook],
      clusters: [cluster('AWS', 'SELF_MANAGED')],
    })

    expect(toggle()).toBeEnabled()
    await userEvent.click(toggle())
    await userEvent.click(save())
    await act(() => openModalConfirmation.mock.calls[0][0].action())

    expect(sentPayload()).toEqual({ name: 'staging', mode: 'STAGING', isolated: false })
    expect(
      screen.getByRole('switch', {
        name: 'Isolate this environment',
        description:
          "Not available: this environment's cluster kind doesn't support network isolation. It works on managed AWS (EKS), Azure (AKS), Google Cloud (GKE) and Scaleway (Kapsule) clusters; clone this environment onto one of them to use it.",
      })
    ).toBeDisabled()
  })

  it('keeps the toggle enabled when the environment has no ArgoCD app', () => {
    setup({ env: environment({ isolated: false }), services: [webhook] })

    expect(toggle()).toBeEnabled()
  })

  it('keeps the controls editable while the kill switch is on', () => {
    setup({
      env: isolatedEnvironment(),
      services: [webhook],
      status: { data: { isolated: true, state: 'NOT_APPLIED', reason: 'KILL_SWITCH_ON' } },
    })

    expect(toggle()).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Add port' })).toBeEnabled()
  })

  it('says what stays reachable while isolated', () => {
    setup({ env: isolatedEnvironment(), services: [webhook] })

    expect(
      screen.getByText(/Qovery's components and the cluster's allowed namespaces and IP ranges stay reachable/)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/An open port accepts connections from any address that can reach the service's pods/)
    ).toBeInTheDocument()
  })

  it('keeps the draft when the API refuses the change', async () => {
    const { userEvent } = setup({ env: isolatedEnvironment({ isolated: false }), services: [webhook] })
    editEnvironment.mockRejectedValue(new Error('refused'))

    await userEvent.click(toggle())
    await userEvent.click(save())

    expect(editEnvironment).toHaveBeenCalledTimes(1)
    expect(toggle()).toBeChecked()
  })

  it('keeps the confirmation open and the draft when the API refuses turning isolation off', async () => {
    const { userEvent } = setup({ env: isolatedEnvironment(), services: [webhook] })
    editEnvironment.mockRejectedValue(new Error('refused'))

    await userEvent.click(toggle())
    await userEvent.click(save())
    const confirmation = openModalConfirmation.mock.calls[0][0]

    let refusal: unknown
    await act(async () => {
      await confirmation.action().catch((error: unknown) => {
        refusal = error
      })
    })

    expect(refusal).toEqual(new Error('refused'))
    expect(editEnvironment).toHaveBeenCalledTimes(1)
    expect(toggle()).not.toBeChecked()
    expect(screen.getByText('1 open port is kept and applies again when isolation is turned on.')).toBeInTheDocument()
  })

  it('sends nothing when the fresh read fails', async () => {
    const { userEvent, getEnvironment } = setup({ env: isolatedEnvironment({ isolated: false }), services: [webhook] })
    getEnvironment.mockRejectedValue(new Error('network'))
    const toastError = jest.spyOn(sharedUi, 'toastError').mockImplementation(jest.fn())

    await userEvent.click(toggle())
    await userEvent.click(save())

    expect(editEnvironment).not.toHaveBeenCalled()
    expect(toastError).toHaveBeenCalledWith(expect.any(Error), "Couldn't read the environment", expect.any(String))
    expect(toggle()).toBeChecked()
  })
})

describe('SettingsNetwork turn-off confirmation', () => {
  const env = environment({
    mode: 'STAGING',
    isolated: true,
    isolation_open_ports: [{ service_id: 'service-1', port: 8443, protocol: 'TCP' }],
  })

  it('keeps the dialog open, and the draft, when the API refuses the change', async () => {
    const { userEvent } = setup({ env, services: [webhook], realConfirmationModal: true })
    editEnvironment.mockRejectedValue(new Error('refused'))

    await userEvent.click(screen.getByRole('switch', { name: 'Isolate this environment' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await userEvent.type(await screen.findByPlaceholderText('Enter "turn off"'), 'turn off')
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(editEnvironment).toHaveBeenCalledTimes(1))
    expect(screen.getByPlaceholderText('Enter "turn off"')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Isolate this environment', hidden: true })).not.toBeChecked()
  })

  it('closes the dialog once the change is saved', async () => {
    const { userEvent } = setup({ env, services: [webhook], realConfirmationModal: true })

    await userEvent.click(screen.getByRole('switch', { name: 'Isolate this environment' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await userEvent.type(await screen.findByPlaceholderText('Enter "turn off"'), 'turn off')
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(screen.queryByPlaceholderText('Enter "turn off"')).not.toBeInTheDocument())
    expect(editEnvironment.mock.calls[0][0].payload).toEqual({ name: 'staging', mode: 'STAGING', isolated: false })
  })
})

describe('SettingsNetwork allowed traffic sources', () => {
  const PICKER = 'Add an environment or a project'
  const ROW_REFUSALS_HEADER = 'Nothing was saved. Fix the sources marked below, then save again.'
  const MANAGER_SENTENCE =
    "You can't edit this list: it needs the Manager permission on this environment. Nothing was saved."
  const IP_SENTENCE =
    "Qovery refused this request because of the IP address it comes from. Nothing was saved, and your changes stay on this page. Try again from an allowed network, or ask an admin of your organization about the token's allowed IP ranges."
  const NEW_ROW_SENTENCE = 'Applies at the next deploy or restart once saved.'
  const UNSAVED_DISCARDED = 'Your unsaved changes to these lists are discarded.'
  const confirmationText = () =>
    renderWithProviders(<div>{openModalConfirmation.mock.calls[0][0].description}</div>).container.textContent ?? ''

  const source = (overrides: Partial<AllowedTrafficSourceResponse> = {}): AllowedTrafficSourceResponse => ({
    kind: 'ENVIRONMENT',
    id: 'env-2',
    name: 'api',
    visible: true,
    project_id: 'proj-2',
    project_name: 'payments',
    cluster_id: 'cluster-1',
    cluster_name: 'production',
    environment_count_on_cluster: null,
    state: 'APPLIED',
    reason: null,
    ...overrides,
  })
  const hiddenProject = source({
    kind: 'PROJECT',
    id: 'proj-hidden',
    name: null,
    visible: false,
    project_id: null,
    project_name: null,
    cluster_id: null,
    cluster_name: null,
    state: 'PENDING_REDEPLOY',
    reason: 'ENVIRONMENT_STATUS',
  })
  const candidates: EnvironmentAllowedTrafficSourceCandidatesResponse = {
    environments: [{ id: 'env-2', name: 'api', project_id: 'proj-2', project_name: 'payments' }],
    projects: [{ id: 'proj-2', name: 'payments', environment_count_on_cluster: 2 }],
  }
  const isolated = (overrides: Partial<Environment> = {}) =>
    environment({ mode: 'STAGING', isolated: true, isolation_open_ports: [], ...overrides })

  const toggle = () => screen.getByRole('switch', { name: 'Isolate this environment' })
  const save = () => screen.getByRole('button', { name: 'Save' })
  const rowsList = () => screen.getByRole('list', { name: 'Allowed traffic sources' })
  const refusal = (status: number, data: unknown) => ({ response: { status, data } })

  const pick = async (name: string) => {
    const input = await screen.findByLabelText(PICKER)
    await waitFor(() => expect(input).toBeEnabled())
    await selectEvent.select(input, name, { container: document.body })
  }

  it('adds an environment and a project, then saves only the list, whose rows wait for a redeploy (AC1)', async () => {
    const { userEvent, editSources } = setup({ env: isolated(), candidates })
    const toastSpy = jest.spyOn(sharedUi, 'toast')

    expect(await screen.findByText('No allowed traffic sources')).toBeInTheDocument()
    expect(
      screen.getByText('Add the environments and projects that must still reach this one before you deploy.')
    ).toBeInTheDocument()
    await pick('api')
    await pick('payments')
    expect(within(rowsList()).getAllByText(NEW_ROW_SENTENCE)).toHaveLength(2)
    expect(within(rowsList()).getByText('Project, 2 environments on this cluster')).toBeInTheDocument()
    await userEvent.click(save())

    await waitFor(() => expect(editSources).toHaveBeenCalledTimes(1))
    expect(editSources).toHaveBeenCalledWith('env-1', {
      sources: [
        { kind: 'ENVIRONMENT', id: 'env-2' },
        { kind: 'PROJECT', id: 'proj-2' },
      ],
    })
    expect(editEnvironment).not.toHaveBeenCalled()
    expect(await within(rowsList()).findAllByText('Redeploy needed')).toHaveLength(2)
    expect(within(rowsList()).queryByText(NEW_ROW_SENTENCE)).not.toBeInTheDocument()
    expect(toastSpy).toHaveBeenCalledTimes(1)
    expect(toastSpy).toHaveBeenCalledWith('success', 'Allowed traffic sources saved')
  })

  it('applies the draft on the list read right before the save, keeping what another session added', async () => {
    const { userEvent, getSources, editSources } = setup({ env: isolated(), candidates })
    await pick('api')
    getSources.mockResolvedValue({
      data: sourcesList([source({ kind: 'PROJECT', id: 'proj-3', name: 'billing', environment_count_on_cluster: 1 })]),
    } as AxiosResponse<EnvironmentAllowedTrafficSourcesResponse>)

    await userEvent.click(save())

    await waitFor(() => expect(editSources).toHaveBeenCalledTimes(1))
    expect(editSources.mock.calls[0][1]).toEqual({
      sources: [
        { kind: 'PROJECT', id: 'proj-3' },
        { kind: 'ENVIRONMENT', id: 'env-2' },
      ],
    })
  })

  it('reads the rows again when a deployment ends, which then show Applied (AC1, C3)', async () => {
    const mockDeploymentState = (state: EnvironmentStatus['state']) =>
      jest
        .spyOn(useDeploymentStatusImport, 'useDeploymentStatus')
        .mockReturnValue({ data: { state } as EnvironmentStatus } as ReturnType<
          typeof useDeploymentStatusImport.useDeploymentStatus
        >)
    mockDeploymentState('DEPLOYING')
    const { getSources, rerender } = setup({
      env: isolated(),
      realDeploymentEnd: true,
      sources: sourcesList([source({ state: 'PENDING_REDEPLOY', reason: 'CHANGED_SINCE_LAST_DEPLOY' })]),
    })
    expect(
      await within(await screen.findByRole('list', { name: 'Allowed traffic sources' })).findByText('Redeploy needed')
    ).toBeInTheDocument()
    getSources.mockResolvedValue({
      data: sourcesList([source()]),
    } as AxiosResponse<EnvironmentAllowedTrafficSourcesResponse>)

    mockDeploymentState('DEPLOYED')
    rerender(<SettingsNetwork />)

    expect(await within(rowsList()).findByText('Applied')).toBeInTheDocument()
    expect(getSources).toHaveBeenCalledTimes(2)
  })

  it('says which removed sources may still connect until the next deploy (AC2)', async () => {
    setup({
      env: isolated(),
      sources: sourcesList([], {
        removed_since_last_deploy: [
          { kind: 'ENVIRONMENT', id: 'env-9', name: 'old-api', visible: true },
          { kind: 'PROJECT', id: 'proj-9', name: null, visible: false },
        ],
      }),
    })

    expect(
      await screen.findByText('Removed, but may still connect until the next successful deploy or restart')
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        "old-api and a project you can't view or that was deleted are no longer on the list, but the rules of the last deployment may still let them in. The next successful deploy or restart removes them. On some clusters, connections already open stay up until they close."
      )
    ).toBeInTheDocument()
  })

  it.each([
    [
      'SOURCE_NOT_FOUND',
      "This environment or project doesn't exist, or you can't view it. Remove it and pick another.",
    ],
    ['DIFFERENT_CLUSTER', 'This environment runs on another cluster. Only environments on production can be sources.'],
    ['SELF_REFERENCE', 'This is this environment: its services already reach each other. Remove it.'],
  ])(
    'puts a %s refusal beside its row and sends neither the toggle nor anything else (AC3)',
    async (code, sentence) => {
      const { userEvent, editSources } = setup({ env: isolated({ isolated: false }), candidates })
      editSources.mockRejectedValue(
        refusal(400, { errors: [{ code, index: 0, kind: 'ENVIRONMENT', id: 'env-2', message: 'API text' }] })
      )

      await userEvent.click(toggle())
      await pick('api')
      await userEvent.click(save())

      expect(await screen.findByRole('alert')).toHaveTextContent(ROW_REFUSALS_HEADER)
      expect(screen.getByRole('button', { name: 'Remove api', description: sentence })).toHaveAttribute(
        'aria-invalid',
        'true'
      )
      expect(screen.queryByText('API text')).not.toBeInTheDocument()
      expect(editEnvironment).not.toHaveBeenCalled()
      expect(toggle()).toBeChecked()
    }
  )

  it.each([
    ['TOO_MANY_SOURCES', 'At most 50 sources per environment. Remove some, then save again.'],
    ['NOT_AVAILABLE_YET', "Adding sources isn't available yet. Nothing was saved. You can still remove sources."],
    ['A_CODE_NOT_KNOWN_YET', 'The API says why.'],
  ])('puts a %s refusal above the list (AC3)', async (code, sentence) => {
    const { userEvent, editSources } = setup({ env: isolated(), candidates })
    editSources.mockRejectedValue(
      refusal(400, { errors: [{ code, index: null, kind: null, id: null, message: 'The API says why.' }] })
    )

    await pick('api')
    await userEvent.click(save())

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(sentence)
    expect(alert).not.toHaveTextContent(ROW_REFUSALS_HEADER)
    expect(within(rowsList()).getByText(NEW_ROW_SENTENCE)).toBeInTheDocument()
  })

  it('clears a refusal at the next save, once the refused row is gone', async () => {
    const { userEvent, editSources } = setup({ env: isolated(), candidates })
    editSources.mockRejectedValue(
      refusal(400, {
        errors: [{ code: 'NOT_AVAILABLE_YET', index: null, kind: null, id: null, message: 'API text' }],
      })
    )

    await pick('api')
    await userEvent.click(save())
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove api' }))
    await userEvent.click(save())

    await waitFor(() => expect(editEnvironment).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(editSources).toHaveBeenCalledTimes(1)
  })

  it('says the list could not be read when a 400 has no errors, and sends nothing else', async () => {
    const { userEvent, editSources } = setup({ env: isolated({ isolated: false }), candidates })
    editSources.mockRejectedValue(refusal(400, {}))

    await userEvent.click(toggle())
    await pick('api')
    await userEvent.click(save())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Qovery couldn't read this list. Nothing was saved. Reload the page, then try again."
    )
    expect(editEnvironment).not.toHaveBeenCalled()
  })

  it.each([
    ['a 500', refusal(500, {})],
    ['a timeout or a lost answer', new Error('Network Error')],
  ])(
    "says a save that failed with %s couldn't be confirmed, reads the list again and keeps the draft",
    async (_, failure) => {
      const { userEvent, getSources, editSources } = setup({ env: isolated({ isolated: false }), candidates })
      const toastError = jest.spyOn(sharedUi, 'toastError').mockImplementation(jest.fn())
      await userEvent.click(toggle())
      await pick('api')
      // The save can go through before this failure: the next read holds the entry.
      editSources.mockRejectedValueOnce(failure)
      getSources.mockResolvedValue({
        data: sourcesList([source({ state: 'PENDING_REDEPLOY', reason: 'CHANGED_SINCE_LAST_DEPLOY' })]),
      } as AxiosResponse<EnvironmentAllowedTrafficSourcesResponse>)
      const readsBefore = getSources.mock.calls.length

      await userEvent.click(save())

      await waitFor(() =>
        expect(toastError).toHaveBeenCalledWith(
          expect.anything(),
          "Couldn't confirm the allowed traffic sources were saved",
          'Qovery may have saved them. The list is read again and your changes stay on this page: saving again is safe.'
        )
      )
      await waitFor(() => expect(getSources.mock.calls.length).toBe(readsBefore + 2))
      expect(await within(rowsList()).findByText('Redeploy needed')).toBeInTheDocument()
      expect(within(rowsList()).getAllByText('api')).toHaveLength(1)
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(screen.queryByText(MANAGER_SENTENCE)).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Remove api' })).toBeEnabled()
      expect(screen.getByLabelText(PICKER)).toBeInTheDocument()
      expect(editEnvironment).not.toHaveBeenCalled()
      expect(toggle()).toBeChecked()

      await userEvent.click(save())

      await waitFor(() => expect(editEnvironment).toHaveBeenCalledTimes(1))
      expect(editSources.mock.calls.map(([, body]) => body)).toEqual([
        { sources: [{ kind: 'ENVIRONMENT', id: 'env-2' }] },
        { sources: [{ kind: 'ENVIRONMENT', id: 'env-2' }] },
      ])
    }
  )

  it('builds the PUT on a read of its own, not on a cached read still in flight', async () => {
    const { userEvent, getSources, editSources } = setup({ env: isolated(), candidates })
    await pick('api')
    let answerOldRead: (response: AxiosResponse<EnvironmentAllowedTrafficSourcesResponse>) => void = () => undefined
    getSources.mockReturnValueOnce(new Promise((resolve) => (answerOldRead = resolve)))
    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })
    await waitFor(() => expect(getSources).toHaveBeenCalledTimes(2))
    getSources.mockResolvedValue({
      data: sourcesList([source({ kind: 'PROJECT', id: 'proj-3', name: 'billing', environment_count_on_cluster: 1 })]),
    } as AxiosResponse<EnvironmentAllowedTrafficSourcesResponse>)

    await userEvent.click(save())
    await act(async () =>
      answerOldRead({ data: sourcesList() } as AxiosResponse<EnvironmentAllowedTrafficSourcesResponse>)
    )

    await waitFor(() => expect(editSources).toHaveBeenCalledTimes(1))
    expect(editSources.mock.calls[0][1]).toEqual({
      sources: [
        { kind: 'PROJECT', id: 'proj-3' },
        { kind: 'ENVIRONMENT', id: 'env-2' },
      ],
    })
  })

  it('finds a candidate by its project name too', async () => {
    const { userEvent } = setup({
      env: isolated(),
      candidates: {
        environments: [
          { id: 'env-2', name: 'production', project_id: 'proj-2', project_name: 'payments' },
          { id: 'env-3', name: 'production', project_id: 'proj-3', project_name: 'billing' },
        ],
        projects: [],
      },
    })
    const input = await screen.findByLabelText(PICKER)
    await waitFor(() => expect(input).toBeEnabled())

    await userEvent.type(input, 'paym')

    const options = await screen.findAllByRole('option')
    expect(options).toHaveLength(1)
    expect(options[0]).toHaveTextContent('Environment in payments')
  })

  it("says the states couldn't be refreshed when a read of the list fails after it loaded", async () => {
    const { getSources } = setup({ env: isolated(), sources: sourcesList([source()]) })
    await within(await screen.findByRole('list', { name: 'Allowed traffic sources' })).findByText('Applied')
    getSources.mockRejectedValue(new Error('network'))

    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })

    expect(
      await screen.findByText(
        "The states below couldn't be refreshed and may be out of date. Reload the page to try again."
      )
    ).toBeInTheDocument()
    expect(within(rowsList()).getByText('Applied')).toBeInTheDocument()
  })

  it('sends nothing when the list read before the save fails', async () => {
    const { userEvent, getSources, editSources } = setup({ env: isolated({ isolated: false }), candidates })
    const toastError = jest.spyOn(sharedUi, 'toastError').mockImplementation(jest.fn())

    await userEvent.click(toggle())
    await pick('api')
    getSources.mockRejectedValue(new Error('network'))
    await userEvent.click(save())

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        expect.any(Error),
        "Couldn't read the allowed traffic sources",
        'Your changes were not saved. Try again.'
      )
    )
    expect(editSources).not.toHaveBeenCalled()
    expect(editEnvironment).not.toHaveBeenCalled()
    expect(toggle()).toBeChecked()
  })

  it('says the list was saved when only the environment read after it fails', async () => {
    const { userEvent, editSources, getEnvironment } = setup({ env: isolated({ isolated: false }), candidates })
    getEnvironment.mockRejectedValue(new Error('network'))
    const toastError = jest.spyOn(sharedUi, 'toastError').mockImplementation(jest.fn())

    await userEvent.click(toggle())
    await pick('api')
    await userEvent.click(save())

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        expect.any(Error),
        "Couldn't read the environment",
        "The allowed traffic sources were saved, but the isolation changes weren't. Try again."
      )
    )
    expect(editSources).toHaveBeenCalledTimes(1)
    expect(editEnvironment).not.toHaveBeenCalled()
  })

  it('shows once an added entry that a refetch brought in, and removes it in one click', async () => {
    const { userEvent, getSources, editSources } = setup({ env: isolated(), candidates })
    await pick('api')
    getSources.mockResolvedValue({
      data: sourcesList([source({ state: 'PENDING_REDEPLOY', reason: 'CHANGED_SINCE_LAST_DEPLOY' })]),
    } as AxiosResponse<EnvironmentAllowedTrafficSourcesResponse>)

    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })

    expect(await within(rowsList()).findByText('Redeploy needed')).toBeInTheDocument()
    expect(within(rowsList()).getAllByText('api')).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Remove api' }))
    expect(screen.queryByRole('list', { name: 'Allowed traffic sources' })).not.toBeInTheDocument()
    expect(screen.getByText('No allowed traffic sources')).toBeInTheDocument()
    await userEvent.click(save())

    await waitFor(() => expect(editSources).toHaveBeenCalledTimes(1))
    expect(editSources.mock.calls[0][1]).toEqual({ sources: [] })
  })

  it("shows an entry the caller can't view, and sends it back on save (AC4)", async () => {
    const { userEvent, editSources } = setup({ env: isolated(), sources: sourcesList([hiddenProject, source()]) })

    expect(await screen.findByText("Project you can't view")).toBeInTheDocument()
    expect(screen.getByText('Kept when you save.')).toBeInTheDocument()
    expect(screen.queryByText('proj-hidden')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: "Remove this project you can't view" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove api' }))
    await userEvent.click(save())

    await waitFor(() => expect(editSources).toHaveBeenCalledTimes(1))
    expect(editSources.mock.calls[0][1]).toEqual({ sources: [{ kind: 'PROJECT', id: 'proj-hidden' }] })
  })

  it('says a 403 needs the Manager permission and turns the list read-only (AC5)', async () => {
    const { userEvent, editSources } = setup({ env: isolated(), candidates, sources: sourcesList([source()]) })
    editSources.mockRejectedValue(refusal(403, { error: 'FORBIDDEN' }))

    await pick('payments')
    await userEvent.click(save())

    expect(await screen.findByRole('alert')).toHaveTextContent(MANAGER_SENTENCE)
    expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(PICKER)).not.toBeInTheDocument()
    expect(within(rowsList()).getByText('api')).toBeInTheDocument()
    expect(within(rowsList()).getByText('payments')).toBeInTheDocument()
    expect(editEnvironment).not.toHaveBeenCalled()

    await userEvent.click(save())
    await waitFor(() => expect(editSources).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('alert')).toHaveTextContent(MANAGER_SENTENCE)
  })

  it('reads a 403 with IP_NOT_ALLOWED as an IP restriction: the draft stays and the list stays editable', async () => {
    const { userEvent, editSources } = setup({ env: isolated(), candidates, sources: sourcesList([source()]) })
    editSources.mockRejectedValue(refusal(403, { error: 'IP_NOT_ALLOWED', message: 'API text', client_ip: null }))

    await pick('payments')
    await userEvent.click(save())

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(IP_SENTENCE)
    expect(alert).not.toHaveTextContent(MANAGER_SENTENCE)
    expect(within(rowsList()).getByText(NEW_ROW_SENTENCE)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove api' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Remove payments' })).toBeEnabled()
    expect(screen.getByLabelText(PICKER)).toBeInTheDocument()
    expect(editEnvironment).not.toHaveBeenCalled()
  })

  it('says a project with no environment on this cluster allows nothing yet (AC6)', async () => {
    setup({
      env: isolated(),
      sources: sourcesList([
        source({
          kind: 'PROJECT',
          id: 'proj-2',
          name: 'payments',
          project_id: null,
          project_name: null,
          cluster_id: null,
          cluster_name: null,
          environment_count_on_cluster: 0,
          state: 'NOT_APPLIED',
          reason: 'NOT_ON_CLUSTER',
        }),
      ]),
    })

    expect(await screen.findByText('Project, no environment on this cluster yet')).toBeInTheDocument()
    expect(
      screen.getByText(
        "This project has no environment on this cluster yet, so it allows nothing. One added later gets in at this environment's next deploy or restart."
      )
    ).toBeInTheDocument()
    expect(screen.getByText('Not applied')).toBeInTheDocument()
  })

  it('hides the list while the draft toggle is off, and counts it in the kept-line', async () => {
    const { userEvent } = setup({
      env: isolated({ isolation_open_ports: [{ service_id: 'service-1', port: 8443, protocol: 'TCP' }] }),
      services: [webhook],
      sources: sourcesList([source(), hiddenProject, source({ kind: 'PROJECT', id: 'proj-2', name: 'payments' })]),
    })
    await screen.findByRole('list', { name: 'Allowed traffic sources' })

    await userEvent.click(toggle())

    expect(screen.queryByRole('list', { name: 'Allowed traffic sources' })).not.toBeInTheDocument()
    expect(
      screen.getByText(
        '1 open port and 3 allowed traffic sources are kept and apply again when isolation is turned on.'
      )
    ).toBeInTheDocument()
    await userEvent.click(save())
    expect(confirmationText()).toContain('The open ports and allowed traffic sources lists are kept but unused.')
    expect(confirmationText()).not.toContain(UNSAVED_DISCARDED)
  })

  it('says unsaved edits to the open ports are discarded when isolation is turned off', async () => {
    const { userEvent } = setup({
      env: isolated({ isolation_open_ports: [{ service_id: 'service-1', port: 8443, protocol: 'TCP' }] }),
      services: [webhook],
    })
    await screen.findByText('No allowed traffic sources')

    await userEvent.click(screen.getByRole('button', { name: 'Remove port 8443/TCP of webhook' }))
    await userEvent.click(toggle())
    await userEvent.click(save())

    expect(confirmationText()).toContain(`kept but unused. ${UNSAVED_DISCARDED} To confirm`)
  })

  it('says unsaved edits to the lists are discarded when isolation is turned off', async () => {
    const { userEvent } = setup({ env: isolated(), candidates })

    await pick('api')
    await userEvent.click(toggle())
    await userEvent.click(save())

    expect(confirmationText()).toContain(`kept but unused. ${UNSAVED_DISCARDED} To confirm, type "turn off".`)
  })

  it('turns isolation on with its sources in one save, the list first', async () => {
    const { userEvent, editSources } = setup({ env: isolated({ isolated: false }), candidates })

    await userEvent.click(toggle())
    await pick('api')
    await userEvent.click(save())

    await waitFor(() => expect(editEnvironment).toHaveBeenCalledTimes(1))
    expect(editSources).toHaveBeenCalledTimes(1)
    expect(editSources.mock.invocationCallOrder[0]).toBeLessThan(editEnvironment.mock.invocationCallOrder[0])
    expect(editEnvironment.mock.calls[0][0].payload).toEqual({ name: 'staging', mode: 'STAGING', isolated: true })
  })

  it('keeps the saved list when the environment edit fails, and a retry sends only that edit', async () => {
    const { userEvent, editSources } = setup({ env: isolated({ isolated: false }), candidates })
    editEnvironment.mockRejectedValueOnce(new Error('refused'))

    await userEvent.click(toggle())
    await pick('api')
    await userEvent.click(save())
    await waitFor(() => expect(editEnvironment).toHaveBeenCalledTimes(1))

    expect(await within(rowsList()).findByText('Redeploy needed')).toBeInTheDocument()
    expect(within(rowsList()).queryByText(NEW_ROW_SENTENCE)).not.toBeInTheDocument()
    expect(toggle()).toBeChecked()
    await userEvent.click(save())

    await waitFor(() => expect(editEnvironment).toHaveBeenCalledTimes(2))
    expect(editSources).toHaveBeenCalledTimes(1)
    expect(editEnvironment.mock.calls[1][0].payload).toEqual({ name: 'staging', mode: 'STAGING', isolated: true })
  })

  it('says the list is unavailable when its read fails, and still saves the rest', async () => {
    const { userEvent } = setup({ env: isolated(), services: [webhook], isSourcesReadFailing: true })

    expect(
      await screen.findByText('Allowed traffic sources unavailable. Reload the page to try again.')
    ).toBeInTheDocument()
    expect(screen.queryByLabelText(PICKER)).not.toBeInTheDocument()
    await userEvent.click(save())

    expect(editEnvironment).toHaveBeenCalledTimes(1)
  })

  it('disables the picker with its reason when the candidates fail', async () => {
    const { listCandidates } = setup({ env: isolated(), sources: sourcesList([source()]) })
    listCandidates.mockRejectedValue(new Error('network'))

    expect(
      await screen.findByText("Environments and projects couldn't be loaded. Reload the page to add one.")
    ).toBeInTheDocument()
    expect(screen.getByLabelText(PICKER)).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Remove api' })).toBeEnabled()
  })
})
