import { type ReactNode } from 'react'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { Route } from './route'

const mockOrganizationId = '2b4d6f8a-0c2e-4a6c-8e0a-2c4e6a8c0e2a'
const mockProjectId = '3f8c5e2a-1b4d-4c6e-9a7f-0d2e4b6c8a1f'
const mockEnvironmentId = '7a1d9c3e-5f2b-4e8a-b6c4-2e9f1a3d5b7c'
const mockRecentActivitySection = jest.fn()

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  createFileRoute: () => (options: { component: unknown }) => ({
    options,
    useParams: () => ({
      organizationId: mockOrganizationId,
      projectId: mockProjectId,
      environmentId: mockEnvironmentId,
    }),
  }),
  useMatchRoute: () => () => false,
  Outlet: () => null,
  Link: ({ children }: { children?: ReactNode }) => <a href="/">{children}</a>,
}))

jest.mock('posthog-js', () => ({ capture: jest.fn() }))

jest.mock('@qovery/domains/audit-logs/feature', () => ({
  RecentActivitySection: (props: unknown) => {
    mockRecentActivitySection(props)
    return <div>recent-activity</div>
  },
}))

jest.mock('@qovery/domains/clusters/feature', () => ({
  ClusterAvatar: () => null,
  ClusterRunningStatusIndicator: () => null,
  useCluster: () => ({ data: undefined }),
  useClusterRunningStatusSocket: () => undefined,
}))

jest.mock('@qovery/domains/environments/feature', () => ({
  DisabledManageDeploymentButton: () => null,
  EnvironmentLastDeploymentSection: () => null,
  EnvironmentStateChip: () => null,
  MenuManageDeployment: () => null,
  MenuOtherActions: () => null,
  isArgoCdEnvironment: () => false,
  useDeploymentStatus: () => ({ data: { last_deployment_state: 'DEPLOYED' } }),
  useEnvironment: () => ({
    data: {
      id: mockEnvironmentId,
      name: 'staging',
      mode: 'STAGING',
      cluster_id: '9e7c5a3f-1d8b-4f6e-a2c0-8b6d4f2a0e9c',
      cluster_name: 'cluster',
    },
  }),
}))

jest.mock('@qovery/domains/projects/feature', () => ({
  useEnvironmentsOverview: () => ({ data: [{ id: mockEnvironmentId }] }),
}))

jest.mock('@qovery/domains/services/feature', () => ({
  ArgoCdServiceList: () => null,
  useServices: () => ({ data: [] }),
}))

const RouteComponent = Route.options.component as () => ReactNode

describe('Environment overview route', () => {
  it('should show the recent activity of the environment in the URL', () => {
    renderWithProviders(<RouteComponent />)

    expect(screen.getByText('recent-activity')).toBeInTheDocument()
    expect(mockRecentActivitySection).toHaveBeenCalledWith({
      scope: { type: 'environment', projectId: mockProjectId, environmentId: mockEnvironmentId },
    })
  })
})
