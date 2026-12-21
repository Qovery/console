import {
  type CloudVendorEnum,
  type Cluster,
  type Environment,
  type EnvironmentNetworkIsolationStatusResponse,
  type KubernetesEnum,
} from 'qovery-typescript-axios'
import { useState } from 'react'
import * as clustersDomain from '@qovery/domains/clusters/feature'
import { type AnyService } from '@qovery/domains/services/data-access'
import { act, renderWithProviders, screen } from '@qovery/shared/util-tests'
import * as useDeployEnvironmentImport from '../hooks/use-deploy-environment/use-deploy-environment'
import * as useEnvironmentServicesImport from '../hooks/use-environment-services/use-environment-services'
import * as useEnvironmentImport from '../hooks/use-environment/use-environment'
import * as useNetworkIsolationStatusImport from '../hooks/use-network-isolation-status/use-network-isolation-status'
import { SettingsNetwork } from './settings-network'

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-1', projectId: 'proj-1', environmentId: 'env-1' }),
}))

const UNSUPPORTED_LINE =
  "Network isolation isn't available on this cluster kind. It works on managed AWS (EKS), Azure (AKS), Google Cloud (GKE) and Scaleway (Kapsule) clusters."

const environment = (overrides: Partial<Environment> = {}) =>
  ({ id: 'env-1', name: 'staging', cluster_id: 'cluster-1', isolated: true, ...overrides }) as Environment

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

function setup({
  env = environment(),
  environmentLoading = false,
  environmentError = false,
  clusters = [cluster()],
  clustersQuery = {},
  status = { data: { isolated: true, state: 'APPLIED', reason: null } },
  services = [],
  servicesQuery = {},
  useStatusMock,
}: {
  env?: Environment
  environmentLoading?: boolean
  environmentError?: boolean
  clusters?: Cluster[]
  clustersQuery?: ListQuery<Cluster>
  status?: StatusQuery
  services?: AnyService[]
  servicesQuery?: ListQuery<AnyService>
  useStatusMock?: typeof useNetworkIsolationStatusImport.useNetworkIsolationStatus
} = {}) {
  jest.spyOn(useEnvironmentImport, 'useEnvironment').mockReturnValue({
    data: environmentLoading || environmentError ? undefined : env,
    isLoading: environmentLoading,
    isError: environmentError,
  } as ReturnType<typeof useEnvironmentImport.useEnvironment>)
  jest.spyOn(clustersDomain, 'useClusters').mockReturnValue({
    data: clusters,
    isLoading: false,
    isError: false,
    ...clustersQuery,
  } as ReturnType<typeof clustersDomain.useClusters>)
  jest.spyOn(useEnvironmentServicesImport, 'useEnvironmentServices').mockReturnValue({
    data: services,
    isLoading: false,
    isError: false,
    ...servicesQuery,
  } as unknown as ReturnType<typeof useEnvironmentServicesImport.useEnvironmentServices>)
  jest.spyOn(useNetworkIsolationStatusImport, 'useNetworkIsolationStatus').mockImplementation(
    useStatusMock ??
      (() =>
        ({
          isLoading: false,
          isError: false,
          isDeploymentRunning: false,
          isRefreshingAfterDeployment: false,
          ...status,
        }) as unknown as ReturnType<typeof useNetworkIsolationStatusImport.useNetworkIsolationStatus>)
  )
  jest.spyOn(useDeployEnvironmentImport, 'useDeployEnvironment').mockReturnValue({
    mutate: deployEnvironment,
    isLoading: false,
  } as unknown as ReturnType<typeof useDeployEnvironmentImport.useDeployEnvironment>)

  return renderWithProviders(<SettingsNetwork />)
}

afterEach(() => {
  jest.restoreAllMocks()
  deployEnvironment.mockReset()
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
    function useStatusRefreshedAfterDeployment() {
      const [isRefreshingAfterDeployment, setIsRefreshingAfterDeployment] = useState(true)
      showStatus = () => setIsRefreshingAfterDeployment(false)
      return {
        data: { isolated: true, state: 'APPLIED', reason: null },
        isLoading: false,
        isError: false,
        isDeploymentRunning: false,
        isRefreshingAfterDeployment,
      } as unknown as ReturnType<typeof useNetworkIsolationStatusImport.useNetworkIsolationStatus>
    }
    setup({ useStatusMock: useStatusRefreshedAfterDeployment })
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

  it('says isolation is requested and lists the open ports by service name', () => {
    setup({
      env: environment({
        isolated: true,
        isolation_open_ports: [
          { service_id: 'service-1', port: 8443, protocol: 'TCP' },
          { service_id: 'deleted-service', port: 53, protocol: 'UDP' },
        ],
      }),
      services: [{ id: 'service-1', name: 'webhook' } as AnyService],
    })

    expect(screen.getByText('Isolation is requested.')).toBeInTheDocument()
    const ports = screen.getByRole('list', { name: 'Open ports' })
    expect(ports).toHaveTextContent('webhook · 8443/TCP')
    expect(ports).toHaveTextContent('Service not found · 53/UDP')
  })

  const isolatedWithPorts = () =>
    environment({
      isolated: true,
      isolation_open_ports: [{ service_id: 'service-1', port: 8443, protocol: 'TCP' }],
    })

  it('shows a skeleton for the open ports while the services load', () => {
    setup({ env: isolatedWithPorts(), servicesQuery: { data: undefined, isLoading: true } })

    expect(screen.getByRole('heading', { name: 'Open ports' })).toBeInTheDocument()
    expect(screen.getByTestId('open-ports-loading')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Open ports' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Service not found/)).not.toBeInTheDocument()
  })

  it('lists the open ports without a service name when the services read fails', () => {
    setup({ env: isolatedWithPorts(), servicesQuery: { data: undefined, isError: true } })

    const ports = screen.getByRole('list', { name: 'Open ports' })
    expect(ports).toHaveTextContent(/^8443\/TCP$/)
    expect(screen.queryByText(/Service not found/)).not.toBeInTheDocument()
  })

  it('lists the open ports without a service name when a refetch of the services fails', () => {
    setup({
      env: isolatedWithPorts(),
      servicesQuery: { data: [{ id: 'other-service', name: 'other' } as AnyService], isError: true },
    })

    const ports = screen.getByRole('list', { name: 'Open ports' })
    expect(ports).toHaveTextContent(/^8443\/TCP$/)
    expect(screen.queryByText(/Service not found/)).not.toBeInTheDocument()
  })

  it("says isolation isn't requested and lists no ports when there are none", () => {
    setup({
      env: environment({ isolated: false, isolation_open_ports: [] }),
      status: { data: { isolated: false, state: 'NOT_APPLIED', reason: 'ISOLATION_OFF' } },
    })

    expect(screen.getByText("Isolation isn't requested.")).toBeInTheDocument()
    expect(screen.getByText('Off')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Open ports' })).not.toBeInTheDocument()
  })

  it.each<[CloudVendorEnum, KubernetesEnum]>([
    ['AWS', 'SELF_MANAGED'],
    ['AWS', 'PARTIALLY_MANAGED'],
    ['ON_PREMISE', 'MANAGED'],
  ])('shows only the unavailable line on a %s %s cluster with isolation off', (cloudProvider, kubernetes) => {
    setup({ env: environment({ isolated: false }), clusters: [cluster(cloudProvider, kubernetes)] })

    expect(screen.getByText(UNSUPPORTED_LINE)).toBeInTheDocument()
    expect(screen.queryByText('Isolation status')).not.toBeInTheDocument()
    expect(screen.queryByText("Isolation isn't requested.")).not.toBeInTheDocument()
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
    expect(screen.getByText('Isolation is requested.')).toBeInTheDocument()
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
