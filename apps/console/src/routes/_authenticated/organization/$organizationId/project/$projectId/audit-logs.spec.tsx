import { type ReactNode } from 'react'
import { type z } from 'zod'
import { renderWithProviders } from '@qovery/shared/util-tests'
import { Route } from './audit-logs'

const mockProjectId = '3f8c5e2a-1b4d-4c6e-9a7f-0d2e4b6c8a1f'
const mockSearch = { pageSize: 30, eventType: 'DEPLOYED' }
const mockNavigate = jest.fn()
const mockAuditLogsView = jest.fn()

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  createFileRoute: () => (options: { component: unknown }) => ({
    options,
    useParams: () => ({ organizationId: '2b4d6f8a-0c2e-4a6c-8e0a-2c4e6a8c0e2a', projectId: mockProjectId }),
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

describe('Project audit logs route', () => {
  const searchSchema = Route.options.validateSearch as z.ZodType

  it('should show the audit logs of the project in the URL', () => {
    renderWithProviders(<RouteComponent />)

    expect(mockAuditLogsView).toHaveBeenCalledWith({
      scope: { type: 'project', projectId: mockProjectId },
      search: mockSearch,
      navigate: mockNavigate,
    })
  })

  it('should drop a project id from the search: the URL path sets the project', () => {
    expect(
      searchSchema.parse({
        projectId: '9e7c5a3f-1d8b-4f6e-a2c0-8b6d4f2a0e9c',
        environmentId: 'env',
        eventType: 'DEPLOYED',
      })
    ).toEqual({ environmentId: 'env', eventType: 'DEPLOYED' })
  })
})
