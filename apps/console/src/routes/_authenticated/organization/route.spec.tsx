import { type ReactNode } from 'react'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { Route } from './route'

const mockOrganizationId = '2b4d6f8a-0c2e-4a6c-8e0a-2c4e6a8c0e2a'
const mockProjectId = '3f8c5e2a-1b4d-4c6e-9a7f-0d2e4b6c8a1f'
const mockEnvironmentId = '7a1d9c3e-5f2b-4e8a-b6c4-2e9f1a3d5b7c'
const mockServiceId = 'c4e6a8b0-2d4f-4a6c-8e0b-4f6a8c0e2b4d'

let mockParams: Record<string, string> = {}
let mockPathname = '/'
let mockService: { id: string; name: string; service_type: string; serviceType: string } | undefined

jest.mock('@tanstack/react-router', () => {
  const { createElement } = jest.requireActual('react')
  return {
    ...jest.requireActual('@tanstack/react-router'),
    createFileRoute: () => (options: unknown) => ({ options }),
    useLocation: () => ({ pathname: mockPathname, search: '' }),
    useParams: () => mockParams,
    useMatches: () => [],
    Outlet: () => null,
    Link: ({ children, to, ...rest }: { children?: ReactNode; to: string; [key: string]: unknown }) =>
      createElement('a', { href: to, className: rest['className'] }, children),
  }
})

jest.mock('posthog-js', () => ({ group: jest.fn(), reloadFeatureFlags: jest.fn(), capture: jest.fn() }))
let mockScopedAuditLogs: boolean | undefined
jest.mock('posthog-js/react', () => ({
  useFeatureFlagEnabled: (key: string) => key === 'scoped-audit-logs' && mockScopedAuditLogs,
}))

beforeEach(() => {
  mockScopedAuditLogs = true
})

jest.mock('@qovery/domains/clusters/feature', () => ({ useClusters: () => ({ data: [] }) }))
jest.mock('@qovery/domains/environments/feature', () => ({ useEnvironment: () => ({ data: undefined }) }))
jest.mock('@qovery/domains/projects/feature', () => ({ useProject: () => ({ data: undefined }) }))
jest.mock('@qovery/domains/services/feature', () => ({
  getRdsBlueprintEngine: () => undefined,
  useBlueprint: () => ({ data: undefined }),
  useRecentServices: () => ({ addToRecentServices: jest.fn() }),
  useServiceSummary: () => ({ data: mockService, isFetched: true }),
}))
jest.mock('@qovery/shared/assistant/feature', () => ({
  AssistantPanelOutlet: () => null,
  AssistantProvider: ({ children }: { children: ReactNode }) => children,
}))
jest.mock('@qovery/shared/devops-copilot/feature', () => ({ DevopsCopilotTrigger: () => null }))
jest.mock('../../../app/components/header/header', () => ({ __esModule: true, default: () => null }))
jest.mock('../../../app/components/organization-banners/organization-banners', () => ({
  OrganizationBanners: () => null,
}))

const OrganizationRoute = (Route as unknown as { options: { component: () => ReactNode } }).options.component

const tabLabels = () => screen.getAllByRole('link').map((link) => link.textContent)

const service = (serviceType: string) => ({
  id: mockServiceId,
  name: 'front-end',
  service_type: serviceType,
  serviceType,
})

describe('Organization route tabs', () => {
  const projectPath = `/organization/${mockOrganizationId}/project/${mockProjectId}`
  const environmentPath = `${projectPath}/environment/${mockEnvironmentId}`
  const servicePath = `${environmentPath}/service/${mockServiceId}`

  const renderAt = (pathname: string, params: Record<string, string>) => {
    mockPathname = pathname
    mockParams = { organizationId: mockOrganizationId, ...params }
    renderWithProviders(<OrganizationRoute />)
  }

  beforeAll(() => {
    // jsdom has no layout: the route scrolls to the top on each page.
    Element.prototype.scrollTo = jest.fn()
  })

  beforeEach(() => {
    mockService = undefined
  })

  describe.each([false, undefined])('when scoped-audit-logs is %s', (enabled) => {
    beforeEach(() => {
      mockScopedAuditLogs = enabled
    })

    it.each([
      [projectPath, { projectId: mockProjectId }],
      [environmentPath, { projectId: mockProjectId, environmentId: mockEnvironmentId }],
      [servicePath, { projectId: mockProjectId, environmentId: mockEnvironmentId, serviceId: mockServiceId }],
    ] as const)('hides the Audit Logs tab on %s', (path, params) => {
      mockService = service('APPLICATION')
      renderAt(`${path}/overview`, params)

      expect(tabLabels()).not.toContain('Audit Logs')
    })

    it('keeps the organization Audit Logs tab', () => {
      renderAt(`/organization/${mockOrganizationId}/projects`, {})

      expect(tabLabels()).toContain('Audit Logs')
    })
  })

  it('should place Audit Logs just before Settings on a project', () => {
    renderAt(`${projectPath}/overview`, { projectId: mockProjectId })

    expect(tabLabels().slice(-2)).toEqual(['Audit Logs', 'Settings'])
    expect(screen.getByRole('link', { name: 'Audit Logs' })).toHaveAttribute('href', `${projectPath}/audit-logs`)
  })

  it('should place Audit Logs just before Settings on an environment', () => {
    renderAt(`${environmentPath}/overview`, { projectId: mockProjectId, environmentId: mockEnvironmentId })

    expect(tabLabels().slice(-2)).toEqual(['Audit Logs', 'Settings'])
    expect(screen.getByRole('link', { name: 'Audit Logs' })).toHaveAttribute('href', `${environmentPath}/audit-logs`)
  })

  it.each(['APPLICATION', 'DATABASE', 'AGENTIC_WORKFLOW'])(
    'should place Audit Logs just before Settings on a %s service',
    (serviceType) => {
      mockService = service(serviceType)
      renderAt(`${servicePath}/overview`, {
        projectId: mockProjectId,
        environmentId: mockEnvironmentId,
        serviceId: mockServiceId,
      })

      expect(tabLabels().slice(-2)).toEqual(['Audit Logs', 'Settings'])
      expect(screen.getByRole('link', { name: 'Audit Logs' })).toHaveAttribute('href', `${servicePath}/audit-logs`)
    }
  )

  it('should give an ArgoCD app no Audit Logs tab: it has no audit rows', () => {
    mockService = service('ARGOCD_APP')
    renderAt(`${servicePath}/overview`, {
      projectId: mockProjectId,
      environmentId: mockEnvironmentId,
      serviceId: mockServiceId,
    })

    expect(tabLabels()).toEqual(['Overview', 'Service Logs', 'Cloud Shell', 'Manifest'])
  })

  it('should mark the Audit Logs tab as active on its page', () => {
    renderAt(`${environmentPath}/audit-logs`, { projectId: mockProjectId, environmentId: mockEnvironmentId })

    expect(screen.getByRole('link', { name: 'Audit Logs' })).toHaveClass('text-brand')
    expect(screen.getByRole('link', { name: 'Settings' })).not.toHaveClass('text-brand')
  })
})
