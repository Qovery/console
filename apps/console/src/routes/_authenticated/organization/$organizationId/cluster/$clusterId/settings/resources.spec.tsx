import { act } from '@testing-library/react'
import { type ReactElement, type ReactNode } from 'react'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { Route } from './resources'

const mockEditCluster = jest.fn()
const mockOpenModal = jest.fn()
let mockCluster: Record<string, unknown>

const karpenterFeature = (value: Record<string, unknown>) => ({
  id: 'KARPENTER',
  value: {
    spot_enabled: false,
    disk_size_in_gib: 50,
    default_service_architecture: 'AMD64',
    qovery_node_pools: { requirements: [] },
    ...value,
  },
})

const buildCluster = (features: unknown[]) => ({
  id: 'cluster-123',
  organization: { id: 'org-123' },
  cloud_provider: 'AWS',
  kubernetes: 'MANAGED',
  instance_type: 't3.large',
  min_running_nodes: 1,
  max_running_nodes: 3,
  disk_size: 50,
  features,
})

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  createFileRoute: () => (options: { component: unknown }) => ({ options }),
  useParams: () => ({ organizationId: 'org-123', clusterId: 'cluster-123' }),
}))

jest.mock('@qovery/domains/clusters/feature', () => {
  const { useFormContext } = jest.requireActual('react-hook-form')
  const actual = jest.requireActual('@qovery/domains/clusters/feature')

  return {
    ...actual,
    ClusterResourcesSettings: () => {
      const { register } = useFormContext()
      return (
        <>
          <input aria-label="Enable Karpenter" type="checkbox" {...register('karpenter.enabled')} />
          <input aria-label="Disk size (GB)" {...register('karpenter.disk_size_in_gib')} />
          <input aria-label="Disk IOPS (optional)" {...register('karpenter.disk_iops')} />
          <input aria-label="Disk throughput (optional)" {...register('karpenter.disk_throughput')} />
        </>
      )
    },
    ClusterMigrationModal: () => null,
    useCluster: () => ({ data: mockCluster }),
    useEditCluster: () => ({ mutate: mockEditCluster, isLoading: false }),
  }
})

jest.mock('@qovery/shared/console-shared', () => ({
  SettingsHeading: () => null,
}))

jest.mock('@qovery/shared/ui', () => ({
  ...jest.requireActual('@qovery/shared/ui'),
  useModal: () => ({ openModal: mockOpenModal, closeModal: jest.fn() }),
}))

const RouteComponent = Route.options.component as () => ReactNode

const submittedKarpenterValue = () => {
  const { clusterRequest } = mockEditCluster.mock.calls[0][0]
  return clusterRequest.features.find((feature: { id: string }) => feature.id === 'KARPENTER').value
}

const confirmMigration = () => {
  const { content } = mockOpenModal.mock.calls[0][0] as { content: ReactElement<{ onSubmit: () => void }> }
  act(() => content.props.onSubmit())
}

describe('Cluster resources route', () => {
  beforeEach(() => {
    mockEditCluster.mockReset()
    mockOpenModal.mockReset()
  })

  describe('when Karpenter is already on', () => {
    it('keeps disk IOPS and throughput when an unrelated field is saved', async () => {
      mockCluster = buildCluster([karpenterFeature({ disk_iops: 6000, disk_throughput: 250 })])
      const { userEvent } = renderWithProviders(<RouteComponent />)

      await userEvent.clear(screen.getByLabelText('Disk size (GB)'))
      await userEvent.type(screen.getByLabelText('Disk size (GB)'), '80')
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(mockEditCluster).toHaveBeenCalledTimes(1)
      expect(submittedKarpenterValue()).toMatchObject({ disk_iops: 6000, disk_throughput: 250 })
    })

    it('sends no disk IOPS or throughput when the cluster has none', async () => {
      mockCluster = buildCluster([karpenterFeature({})])
      const { userEvent } = renderWithProviders(<RouteComponent />)

      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(mockEditCluster).toHaveBeenCalledTimes(1)
      expect(submittedKarpenterValue()).not.toHaveProperty('disk_iops')
      expect(submittedKarpenterValue()).not.toHaveProperty('disk_throughput')
    })

    it('sends the new disk IOPS when it is edited', async () => {
      mockCluster = buildCluster([karpenterFeature({ disk_iops: 6000, disk_throughput: 250 })])
      const { userEvent } = renderWithProviders(<RouteComponent />)

      await userEvent.clear(screen.getByLabelText('Disk IOPS (optional)'))
      await userEvent.type(screen.getByLabelText('Disk IOPS (optional)'), '9000')
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(submittedKarpenterValue()).toMatchObject({ disk_iops: 9000, disk_throughput: 250 })
    })

    it('sends no disk IOPS when the field is emptied', async () => {
      mockCluster = buildCluster([karpenterFeature({ disk_iops: 6000, disk_throughput: 250 })])
      const { userEvent } = renderWithProviders(<RouteComponent />)

      await userEvent.clear(screen.getByLabelText('Disk IOPS (optional)'))
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(mockEditCluster).toHaveBeenCalledTimes(1)
      expect(submittedKarpenterValue()).not.toHaveProperty('disk_iops')
      expect(submittedKarpenterValue()).toMatchObject({ disk_throughput: 250 })
    })

    it('sends no disk IOPS or throughput when the API returns null for both', async () => {
      mockCluster = buildCluster([karpenterFeature({ disk_iops: null, disk_throughput: null })])
      const { userEvent } = renderWithProviders(<RouteComponent />)

      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(mockEditCluster).toHaveBeenCalledTimes(1)
      expect(submittedKarpenterValue()).not.toHaveProperty('disk_iops')
      expect(submittedKarpenterValue()).not.toHaveProperty('disk_throughput')
    })
  })

  describe('when Karpenter is just turned on', () => {
    it('sends the disk IOPS and throughput entered', async () => {
      mockCluster = buildCluster([])
      const { userEvent } = renderWithProviders(<RouteComponent />)

      await userEvent.click(screen.getByLabelText('Enable Karpenter'))
      await userEvent.type(screen.getByLabelText('Disk size (GB)'), '50')
      await userEvent.type(screen.getByLabelText('Disk IOPS (optional)'), '6000')
      await userEvent.type(screen.getByLabelText('Disk throughput (optional)'), '250')
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))
      confirmMigration()

      expect(mockEditCluster).toHaveBeenCalledTimes(1)
      expect(submittedKarpenterValue()).toMatchObject({ disk_iops: 6000, disk_throughput: 250 })
    })

    it('sends no disk IOPS or throughput when none is entered', async () => {
      mockCluster = buildCluster([])
      const { userEvent } = renderWithProviders(<RouteComponent />)

      await userEvent.click(screen.getByLabelText('Enable Karpenter'))
      await userEvent.type(screen.getByLabelText('Disk size (GB)'), '50')
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))
      confirmMigration()

      expect(mockEditCluster).toHaveBeenCalledTimes(1)
      expect(submittedKarpenterValue()).not.toHaveProperty('disk_iops')
      expect(submittedKarpenterValue()).not.toHaveProperty('disk_throughput')
    })
  })
})
