import { type Cluster, DatabaseModeEnum, ServiceDeploymentStatusEnum, StateEnum } from 'qovery-typescript-axios'
import { type ClusterMetricsDto, ResourceStatusDto, UnitDto } from 'qovery-ws-typescript-axios'
import { useState } from 'react'
import { type AnyService } from '@qovery/domains/services/data-access'
import { ServiceTypeEnum } from '@qovery/shared/enums'
import { renderWithProviders, screen, within } from '@qovery/shared/util-tests'
import * as useDeploymentStatusImport from '../../hooks/use-deployment-status/use-deployment-status'
import * as useEnvironmentImport from '../../hooks/use-environment/use-environment'
import * as useMetricsImport from '../../hooks/use-metrics/use-metrics'
import * as useRunningStatusImport from '../../hooks/use-running-status/use-running-status'
import * as useServiceImport from '../../hooks/use-service/use-service'
import { InstanceMetrics } from './instance-metrics'

let mockNodepoolFlag = false
let mockCluster: Partial<Cluster> | undefined
let mockClusterMetrics: ClusterMetricsDto | 'NotFound' | undefined
// Plain arrays: the suite's jest.restoreAllMocks() would reset jest.fn() implementations
let mockSocketCalls: { organizationId: string; clusterId: string; enabled?: boolean }[] = []
let mockClusterCalls: { enabled?: boolean }[] = []
let mockClusterMetricsCalls: { enabled?: boolean }[] = []

jest.mock('posthog-js/react', () => ({
  ...jest.requireActual('posthog-js/react'),
  useFeatureFlagEnabled: (flag: string) => flag === 'service-overview-nodepool' && mockNodepoolFlag,
}))

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-1' }),
}))

jest.mock('@qovery/domains/clusters/feature', () => ({
  ...jest.requireActual('@qovery/domains/clusters/feature'),
  useCluster: (props: { enabled?: boolean }) => {
    mockClusterCalls.push(props)
    return { data: mockCluster }
  },
  useClusterMetrics: (props: { enabled?: boolean }) => {
    mockClusterMetricsCalls.push(props)
    return { data: mockClusterMetrics }
  },
  useClusterMetricsSocket: (props: { organizationId: string; clusterId: string; enabled?: boolean }) => {
    mockSocketCalls.push(props)
  },
}))

describe('InstanceMetrics', () => {
  const service = {
    id: '1',
    serviceType: ServiceTypeEnum.APPLICATION,
    created_at: '1696923386000',
    healthchecks: {},
    environment: { id: '1' },
  } as AnyService

  beforeEach(() => {
    jest.restoreAllMocks()
    jest.spyOn(useServiceImport, 'useService').mockReturnValue({
      data: service,
      isLoading: false,
      error: {},
      isError: false,
    })
    jest.spyOn(useDeploymentStatusImport, 'useDeploymentStatus').mockReturnValue({
      data: {
        id: '1',
        service_deployment_status: ServiceDeploymentStatusEnum.UP_TO_DATE,
        state: StateEnum.DEPLOYED,
      },
      isLoading: false,
      error: {},
      isError: false,
    })
  })

  it('should match snapshot with data', () => {
    jest.spyOn(useMetricsImport, 'useMetrics').mockReturnValue({
      data: [
        {
          cpu: {
            current: 12,
            current_percent: 5,
            limit: 80,
            status: ResourceStatusDto.OK,
            unit: UnitDto.M_CPU,
          },
          memory: {
            current: 30,
            current_percent: 20,
            limit: 80,
            status: ResourceStatusDto.OK,
            unit: UnitDto.MI_B,
          },
          pod_name: 'foobar',
          storages: [],
        },
      ],
      isLoading: false,
      error: {},
      isError: false,
    })
    const { container } = renderWithProviders(<InstanceMetrics environmentId="1" serviceId="1" service={service} />)
    expect(container).toMatchSnapshot()
  })
  it('should match snapshot with empty data', () => {
    jest.spyOn(useMetricsImport, 'useMetrics').mockReturnValue({
      data: [],
      isLoading: false,
      error: {},
      isError: false,
    })
    jest.spyOn(useDeploymentStatusImport, 'useDeploymentStatus').mockReturnValue({
      data: {
        id: '1',
        service_deployment_status: 'UP_TO_DATE',
        state: 'READY',
      },
      isLoading: false,
      error: {},
      isError: false,
    })
    const { container } = renderWithProviders(<InstanceMetrics environmentId="1" serviceId="1" service={service} />)
    expect(container).toMatchSnapshot()
  })
  it('should match snapshot with null data', () => {
    jest.spyOn(useMetricsImport, 'useMetrics').mockReturnValue({
      data: null,
      isLoading: false,
      error: {},
      isError: false,
    })
    jest.spyOn(useDeploymentStatusImport, 'useDeploymentStatus').mockReturnValue({
      data: {
        id: '1',
        service_deployment_status: 'UP_TO_DATE',
        state: 'READY',
      },
      isLoading: false,
      error: {},
      isError: false,
    })
    const { container } = renderWithProviders(<InstanceMetrics environmentId="1" serviceId="1" service={service} />)
    expect(container).toMatchSnapshot()
  })

  it('sorts by status without crashing when pods have no running state', async () => {
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation()
    jest.spyOn(useDeploymentStatusImport, 'useDeploymentStatus').mockReturnValue({
      data: undefined,
      isLoading: false,
      error: {},
      isError: false,
    })
    jest.spyOn(useRunningStatusImport, 'useRunningStatus').mockReturnValue({
      data: undefined,
      isLoading: false,
      error: {},
      isError: false,
    })

    jest.spyOn(useMetricsImport, 'useMetrics').mockReturnValue({
      data: [
        { pod_name: 'pod-a', storages: [] },
        { pod_name: 'pod-b', storages: [] },
      ],
      isLoading: false,
      error: {},
      isError: false,
    })

    const { userEvent } = renderWithProviders(<InstanceMetrics environmentId="1" serviceId="1" service={service} />)

    jest.useFakeTimers()
    try {
      await userEvent.click(screen.getByRole('button', { name: /Status/i }))

      expect(screen.getByText('pod-a')).toBeInTheDocument()
      expect(screen.getByText('pod-b')).toBeInTheDocument()
      expect(consoleErrorSpy).not.toHaveBeenCalled()
    } finally {
      jest.useRealTimers()
    }
  })

  it('shows the deploy empty state instead of the technical error when the service was never deployed', () => {
    const databaseService = {
      ...service,
      serviceType: ServiceTypeEnum.DATABASE,
    } as AnyService

    jest.spyOn(useMetricsImport, 'useMetrics').mockReturnValue({
      data: [],
      isLoading: false,
      error: {},
      isError: false,
    })
    jest.spyOn(useDeploymentStatusImport, 'useDeploymentStatus').mockReturnValue({
      data: {
        id: '1',
        service_deployment_status: ServiceDeploymentStatusEnum.NEVER_DEPLOYED,
        state: StateEnum.READY,
      },
      isLoading: false,
      error: {},
      isError: false,
    })
    jest.spyOn(useRunningStatusImport, 'useRunningStatus').mockReturnValue({
      data: undefined,
      isLoading: false,
      error: {},
      isError: false,
    })
    jest.spyOn(useServiceImport, 'useService').mockReturnValue({
      data: databaseService,
      isLoading: false,
      error: {},
      isError: false,
    })

    renderWithProviders(<InstanceMetrics environmentId="1" serviceId="1" service={databaseService} />)

    expect(screen.getByText('Database is not running')).toBeInTheDocument()
    expect(screen.getByText('Deploy the database first')).toBeInTheDocument()
    expect(screen.queryByText('Metrics for instances are not available, try again')).not.toBeInTheDocument()
  })

  describe('nodepool column', () => {
    const karpenterCluster = {
      id: 'cluster-1',
      features: [{ id: 'KARPENTER', value_object: { type: 'KARPENTER', value: { qovery_node_pools: {} } } }],
    } as unknown as Cluster

    const clusterMetricsWith = (pods: { name: string; serviceId: string }[], nodepool?: string) =>
      ({
        nodes: [
          {
            labels: nodepool ? { 'karpenter.sh/nodepool': nodepool } : {},
            pods: pods.map(({ name, serviceId }) => ({ name, qovery_service_info: { service_id: serviceId } })),
          },
        ],
        node_pools: [],
        pvcs: [],
      }) as unknown as ClusterMetricsDto

    const mockPods = (names: string[]) =>
      jest.spyOn(useMetricsImport, 'useMetrics').mockReturnValue({
        data: names.map((pod_name) => ({ pod_name, storages: [] })),
        isLoading: false,
        error: {},
        isError: false,
      } as unknown as ReturnType<typeof useMetricsImport.useMetrics>)

    const headers = () => screen.getAllByRole('columnheader').map((header) => header.textContent)
    const rowOf = (podName: string) => screen.getByText(podName).closest('tr') as HTMLElement

    const application = {
      id: '1',
      serviceType: ServiceTypeEnum.APPLICATION,
      environment: { id: '1' },
    } as AnyService

    let useEnvironmentSpy: jest.SpyInstance

    const expectSocket = (enabled: boolean) =>
      expect(mockSocketCalls.at(-1)).toEqual({ organizationId: 'org-1', clusterId: 'cluster-1', enabled })

    beforeEach(() => {
      mockNodepoolFlag = true
      mockCluster = karpenterCluster
      mockClusterMetrics = clusterMetricsWith([{ name: 'app-1', serviceId: '1' }], 'stable')
      mockSocketCalls = []
      mockClusterCalls = []
      mockClusterMetricsCalls = []
      useEnvironmentSpy = jest.spyOn(useEnvironmentImport, 'useEnvironment').mockReturnValue({
        data: { id: '1', cluster_id: 'cluster-1' },
      } as ReturnType<typeof useEnvironmentImport.useEnvironment>)
      mockPods(['app-1'])
    })

    it('shows the nodepool of an application instance after Version, as a link', () => {
      renderWithProviders(<InstanceMetrics environmentId="1" serviceId="1" service={application} />)

      expectSocket(true)
      expect(mockClusterMetricsCalls.at(-1)).toMatchObject({ enabled: true })
      expect(headers().slice(0, 5)).toEqual(['Instance (1)', 'Status', 'Version', 'Nodepool', 'Memory'])
      const link = within(rowOf('app-1')).getByRole('link', { name: 'stable' })
      expect(link).toHaveAttribute('href', '/organization/org-1/cluster/cluster-1/overview?nodepool=stable')
      expect(link).toHaveClass('text-xs')
    })

    it('shows the nodepool of an instance once the cluster metrics place it, after the service metrics', async () => {
      // rerender() remounts the tree (renderWithProviders' wrapper), so a parent state change stands for the socket update
      function ClusterMetricsUpdates() {
        const [, setUpdates] = useState(0)
        return (
          <>
            <button type="button" onClick={() => setUpdates((updates) => updates + 1)}>
              Cluster metrics update
            </button>
            <InstanceMetrics environmentId="1" serviceId="1" service={application} />
          </>
        )
      }
      const receiveClusterMetrics = async (clusterMetrics: ClusterMetricsDto) => {
        mockClusterMetrics = clusterMetrics
        await userEvent.click(screen.getByRole('button', { name: 'Cluster metrics update' }))
      }
      mockPods(['app-1', 'app-2'])
      mockClusterMetrics = undefined
      const { userEvent } = renderWithProviders(<ClusterMetricsUpdates />)
      expect(headers()).not.toContain('Nodepool')

      await receiveClusterMetrics(clusterMetricsWith([{ name: 'app-1', serviceId: '1' }], 'stable'))
      expect(within(rowOf('app-1')).getByRole('link', { name: 'stable' })).toBeInTheDocument()
      expect(within(rowOf('app-2')).queryByRole('link')).not.toBeInTheDocument()

      await receiveClusterMetrics(
        clusterMetricsWith(
          [
            { name: 'app-1', serviceId: '1' },
            { name: 'app-2', serviceId: '1' },
          ],
          'stable'
        )
      )

      expect(within(rowOf('app-1')).getByRole('link', { name: 'stable' })).toBeInTheDocument()
      expect(within(rowOf('app-2')).getByRole('link', { name: 'stable' })).toBeInTheDocument()
    })

    it.each(['CRON', 'KEDA', 'LIFECYCLE'])(
      'shows the nodepool after Version for a %s job, and no link for an execution whose pod is gone',
      (job_type) => {
        const job = { ...application, serviceType: ServiceTypeEnum.JOB, job_type } as AnyService
        mockPods(['job-1', 'job-2'])
        mockClusterMetrics = clusterMetricsWith([{ name: 'job-1', serviceId: '1' }], 'cronjob')

        renderWithProviders(<InstanceMetrics environmentId="1" serviceId="1" service={job} />)

        expect(headers().slice(0, 5)).toEqual(['Job executions', 'Status', 'Version', 'Nodepool', 'Memory'])
        expect(within(rowOf('job-1')).getByRole('link', { name: 'cronjob' })).toBeInTheDocument()
        expect(within(rowOf('job-2')).queryByRole('link')).not.toBeInTheDocument()
      }
    )

    it('shows the nodepool after Status for a container database', () => {
      const database = {
        ...application,
        serviceType: ServiceTypeEnum.DATABASE,
        mode: DatabaseModeEnum.CONTAINER,
      } as AnyService

      renderWithProviders(<InstanceMetrics environmentId="1" serviceId="1" service={database} />)

      expect(headers().slice(0, 4)).toEqual(['Instance (1)', 'Status', 'Nodepool', 'Memory'])
      expect(within(rowOf('app-1')).getByRole('link', { name: 'stable' })).toBeInTheDocument()
    })

    it('never opens the socket nor reads the cluster for a managed database', () => {
      const database = {
        ...application,
        serviceType: ServiceTypeEnum.DATABASE,
        mode: DatabaseModeEnum.MANAGED,
      } as AnyService

      renderWithProviders(<InstanceMetrics environmentId="1" serviceId="1" service={database} />)

      expectSocket(false)
      expect(mockClusterCalls.at(-1)).toMatchObject({ enabled: false })
      expect(mockClusterMetricsCalls.at(-1)).toMatchObject({ enabled: false })
      expect(screen.queryByRole('columnheader', { name: 'Nodepool' })).not.toBeInTheDocument()
    })

    it('keeps the table as today with the flag off', () => {
      mockNodepoolFlag = false

      renderWithProviders(<InstanceMetrics environmentId="1" serviceId="1" service={application} />)

      expectSocket(false)
      expect(useEnvironmentSpy).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }))
      expect(mockClusterCalls.at(-1)).toMatchObject({ enabled: false })
      expect(mockClusterMetricsCalls.at(-1)).toMatchObject({ enabled: false })
      expect(headers()).not.toContain('Nodepool')
    })

    it('keeps the table as today on a cluster without Karpenter', () => {
      mockCluster = { id: 'cluster-1', features: [] }

      renderWithProviders(<InstanceMetrics environmentId="1" serviceId="1" service={application} />)

      expectSocket(false)
      expect(headers()).not.toContain('Nodepool')
    })

    it('opens no socket when the environment has no cluster', () => {
      jest.spyOn(useEnvironmentImport, 'useEnvironment').mockReturnValue({
        data: undefined,
      } as ReturnType<typeof useEnvironmentImport.useEnvironment>)

      renderWithProviders(<InstanceMetrics environmentId="1" serviceId="1" service={application} />)

      expect(mockSocketCalls.at(-1)).toMatchObject({ enabled: false })
      expect(headers()).not.toContain('Nodepool')
    })

    it.each([
      ['the socket sent nothing', undefined],
      ['the cluster has no metrics', 'NotFound' as const],
      ['no instance is on a labelled node', clusterMetricsWith([{ name: 'app-1', serviceId: '1' }])],
      [
        'only a same-named pod of another service is labelled',
        clusterMetricsWith([{ name: 'app-1', serviceId: '2' }], 'gpu'),
      ],
    ])('shows no column and no error when %s', (_, clusterMetrics) => {
      mockClusterMetrics = clusterMetrics

      renderWithProviders(<InstanceMetrics environmentId="1" serviceId="1" service={application} />)

      expect(headers()).not.toContain('Nodepool')
      expect(screen.getByText('app-1')).toBeInTheDocument()
      expect(screen.queryByText('Metrics for instances are not available, try again')).not.toBeInTheDocument()
    })

    it('does not expand the instance row when the nodepool link is clicked', async () => {
      jest.spyOn(useRunningStatusImport, 'useRunningStatus').mockReturnValue({
        data: { pods: [{ name: 'app-1', state: 'RUNNING', containers: [] }] },
        isLoading: false,
        error: {},
        isError: false,
      } as unknown as ReturnType<typeof useRunningStatusImport.useRunningStatus>)

      const { userEvent } = renderWithProviders(
        <InstanceMetrics environmentId="1" serviceId="1" service={application} />
      )
      const rowCount = screen.getAllByRole('row').length

      await userEvent.click(screen.getByRole('link', { name: 'stable' }))
      expect(screen.getAllByRole('row')).toHaveLength(rowCount)

      await userEvent.click(within(rowOf('app-1')).getByText('running'))
      expect(screen.getAllByRole('row')).toHaveLength(rowCount + 1)
    })
  })
})
