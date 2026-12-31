import { type ReactNode } from 'react'
import { type z } from 'zod'
import { renderWithProviders } from '@qovery/shared/util-tests'
import { Route } from './audit-logs'

const mockProjectId = '3f8c5e2a-1b4d-4c6e-9a7f-0d2e4b6c8a1f'
const mockEnvironmentId = '7a1d9c3e-5f2b-4e8a-b6c4-2e9f1a3d5b7c'
const mockServiceId = 'c4e6a8b0-2d4f-4a6c-8e0b-4f6a8c0e2b4d'
const mockSearch = { pageSize: 30, eventType: 'DEPLOYED' }
const mockNavigate = jest.fn()
const mockAuditLogsView = jest.fn()

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  createFileRoute: () => (options: { component: unknown }) => ({
    options,
    useParams: () => ({
      organizationId: '2b4d6f8a-0c2e-4a6c-8e0a-2c4e6a8c0e2a',
      projectId: mockProjectId,
      environmentId: mockEnvironmentId,
      serviceId: mockServiceId,
    }),
    useSearch: () => mockSearch,
    useNavigate: () => mockNavigate,
  }),
}))

jest.mock('@qovery/domains/audit-logs/feature', () => ({
  AuditLogsView: (props: unknown) => {
    mockAuditLogsView(props)
    return null
  },
}))

const RouteComponent = Route.options.component as () => ReactNode

describe('Service audit logs route', () => {
  const searchSchema = Route.options.validateSearch as z.ZodType

  it('should show the audit logs of the service in the URL', () => {
    renderWithProviders(<RouteComponent />)

    expect(mockAuditLogsView).toHaveBeenCalledWith({
      scope: {
        type: 'service',
        projectId: mockProjectId,
        environmentId: mockEnvironmentId,
        serviceId: mockServiceId,
      },
      search: mockSearch,
      navigate: mockNavigate,
    })
  })

  it('should drop every id and the target type from the search: the URL path sets the target', () => {
    expect(
      searchSchema.parse({
        projectId: '9e7c5a3f-1d8b-4f6e-a2c0-8b6d4f2a0e9c',
        environmentId: '5b3d1f9a-7c5e-4a3b-91d8-6f4b2d0e8c6a',
        targetId: '1a9c7e5b-3f1d-4b9e-87a6-2d0f8b6e4c2a',
        targetType: 'APPLICATION',
        triggeredBy: 'jane@example.com',
      })
    ).toEqual({ triggeredBy: 'jane@example.com' })
  })
})
