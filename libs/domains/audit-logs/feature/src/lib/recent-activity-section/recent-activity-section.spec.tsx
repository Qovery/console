import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query'
import { type AxiosResponse } from 'axios'
import {
  OrganizationEventApi,
  type OrganizationEventResponse,
  type OrganizationEventResponseList,
  OrganizationEventSubTargetType,
  OrganizationEventTargetType,
  OrganizationEventType,
} from 'qovery-typescript-axios'
import { type PropsWithChildren } from 'react'
import { type FetchEventsOptions, useFetchEvents } from '@qovery/domains/audit-logs/data-access'
import { toastError } from '@qovery/shared/ui'
import { act, renderHook, renderWithProviders, screen, waitFor, within } from '@qovery/shared/util-tests'
import { RecentActivitySection, type RecentActivitySectionProps } from './recent-activity-section'

const ORGANIZATION_ID = '00000000-0000-4000-8000-000000000001'
const PROJECT_ID = '00000000-0000-4000-8000-000000000002'
const ENVIRONMENT_ID = '00000000-0000-4000-8000-000000000003'
const SERVICE_ID = '00000000-0000-4000-8000-000000000004'

let mockScopedAuditLogs: boolean | undefined
jest.mock('posthog-js/react', () => ({
  useFeatureFlagEnabled: (key: string) => key === 'scoped-audit-logs' && mockScopedAuditLogs,
}))

beforeEach(() => {
  mockScopedAuditLogs = true
})

jest.mock('@qovery/shared/ui', () => ({
  ...jest.requireActual('@qovery/shared/ui'),
  toastError: jest.fn(),
}))

jest.mock('@tanstack/react-router', () => {
  const actual = jest.requireActual('@tanstack/react-router')
  const { createElement, forwardRef } = jest.requireActual('react')
  return {
    ...actual,
    useParams: () => ({ organizationId: '00000000-0000-4000-8000-000000000001' }),
    Link: forwardRef(
      ({ children, to, params, ...rest }: { children?: unknown; [key: string]: unknown }, ref: unknown) =>
        createElement('a', { ref, href: to, 'data-params': JSON.stringify(params), ...rest }, children)
    ),
  }
})

const PROJECT_SCOPE: RecentActivitySectionProps['scope'] = { type: 'project', projectId: PROJECT_ID }
const ENVIRONMENT_SCOPE: RecentActivitySectionProps['scope'] = {
  type: 'environment',
  projectId: PROJECT_ID,
  environmentId: ENVIRONMENT_ID,
}
const SERVICE_SCOPE: RecentActivitySectionProps['scope'] = {
  type: 'service',
  projectId: PROJECT_ID,
  environmentId: ENVIRONMENT_ID,
  serviceId: SERVICE_ID,
}

const deployEvent: OrganizationEventResponse = {
  id: 'event-1',
  timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  event_type: OrganizationEventType.TRIGGER_DEPLOY,
  target_type: OrganizationEventTargetType.APPLICATION,
  target_id: SERVICE_ID,
  target_name: 'front-end',
  triggered_by: 'jane@example.com',
}

const updateEvent: OrganizationEventResponse = {
  id: 'event-2',
  timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
  event_type: OrganizationEventType.UPDATE,
  sub_target_type: OrganizationEventSubTargetType.VARIABLE,
  target_type: OrganizationEventTargetType.APPLICATION,
  target_id: SERVICE_ID,
  target_name: 'front-end',
  triggered_by: 'john@example.com',
}

function mockEvents(events: OrganizationEventResponse[]) {
  return jest
    .spyOn(OrganizationEventApi.prototype, 'getOrganizationEvents')
    .mockResolvedValue({ data: { events } } as AxiosResponse<OrganizationEventResponseList>)
}

function linkTo(name: string | RegExp) {
  const link = screen.getByRole('link', { name })
  return { to: link.getAttribute('href'), params: JSON.parse(link.getAttribute('data-params') ?? 'null') }
}

function labels() {
  return screen.getAllByTestId('recent-activity-label').map((label) => label.textContent)
}

afterEach(() => {
  jest.restoreAllMocks()
  jest.mocked(toastError).mockClear()
})

describe('RecentActivitySection', () => {
  it.each([false, undefined])('does not render or request activity when the flag is %s', (enabled) => {
    mockScopedAuditLogs = enabled
    const getEvents = mockEvents([])

    renderWithProviders(<RecentActivitySection scope={PROJECT_SCOPE} />)

    expect(screen.queryByText('Recent activity')).not.toBeInTheDocument()
    expect(getEvents).not.toHaveBeenCalled()
  })

  it.each<[string, RecentActivitySectionProps['scope'], unknown[]]>([
    ['a project', PROJECT_SCOPE, [PROJECT_ID, undefined]],
    ['an environment', ENVIRONMENT_SCOPE, [PROJECT_ID, ENVIRONMENT_ID]],
  ])('asks for the last 5 events of %s', async (_, scope, [projectId, environmentId]) => {
    const getEvents = mockEvents([deployEvent])

    renderWithProviders(<RecentActivitySection scope={scope} />)

    await screen.findByText('Trigger Deploy')
    const [organizationId, pageSize, , , , , , targetType, targetId, , , , calledProjectId, calledEnvironmentId] =
      getEvents.mock.calls[0]
    expect({ organizationId, pageSize, targetType, targetId }).toEqual({
      organizationId: ORGANIZATION_ID,
      pageSize: 5,
      targetType: undefined,
      targetId: undefined,
    })
    expect([calledProjectId, calledEnvironmentId]).toEqual([projectId, environmentId])
  })

  it('asks for the last 5 events of a service by its id, with its parents', async () => {
    const getEvents = mockEvents([deployEvent])

    renderWithProviders(<RecentActivitySection scope={SERVICE_SCOPE} />)

    await screen.findByText('Trigger Deploy')
    const [organizationId, pageSize, , , , , , targetType, targetId, , , , projectId, environmentId] =
      getEvents.mock.calls[0]
    expect({ organizationId, pageSize, targetType, targetId, projectId, environmentId }).toEqual({
      organizationId: ORGANIZATION_ID,
      pageSize: 5,
      targetType: undefined,
      targetId: SERVICE_ID,
      projectId: PROJECT_ID,
      environmentId: ENVIRONMENT_ID,
    })
  })

  it.each<[string, RecentActivitySectionProps['scope']]>([
    ['a project', PROJECT_SCOPE],
    ['an environment', ENVIRONMENT_SCOPE],
  ])('labels the rows of %s with who, what and the target', async (_, scope) => {
    mockEvents([deployEvent, updateEvent])

    renderWithProviders(<RecentActivitySection scope={scope} />)

    await screen.findByText('Trigger Deploy')
    expect(labels()).toEqual([
      'jane@example.com · Trigger Deploy · front-end',
      'john@example.com · Update: Variable · front-end',
    ])
    expect(screen.getByText('2 hours ago')).toBeInTheDocument()
    expect(screen.getByText('3 days ago')).toBeInTheDocument()
  })

  it('labels the rows of a service without the target', async () => {
    mockEvents([deployEvent, updateEvent])

    renderWithProviders(<RecentActivitySection scope={SERVICE_SCOPE} />)

    await screen.findByText('Trigger Deploy')
    expect(labels()).toEqual(['jane@example.com · Trigger Deploy', 'john@example.com · Update: Variable'])
  })

  it('renders row values as text', async () => {
    mockEvents([{ ...deployEvent, target_name: '<img src=x onerror=alert(1)>' }])

    renderWithProviders(<RecentActivitySection scope={PROJECT_SCOPE} />)

    expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it.each<[string, RecentActivitySectionProps['scope'], { to: string; params: Record<string, string> }]>([
    [
      'a project',
      PROJECT_SCOPE,
      {
        to: '/organization/$organizationId/project/$projectId/audit-logs',
        params: { organizationId: ORGANIZATION_ID, projectId: PROJECT_ID },
      },
    ],
    [
      'an environment',
      ENVIRONMENT_SCOPE,
      {
        to: '/organization/$organizationId/project/$projectId/environment/$environmentId/audit-logs',
        params: { organizationId: ORGANIZATION_ID, projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID },
      },
    ],
    [
      'a service',
      SERVICE_SCOPE,
      {
        to: '/organization/$organizationId/project/$projectId/environment/$environmentId/service/$serviceId/audit-logs',
        params: {
          organizationId: ORGANIZATION_ID,
          projectId: PROJECT_ID,
          environmentId: ENVIRONMENT_ID,
          serviceId: SERVICE_ID,
        },
      },
    ],
  ])('links %s and each of its rows to its Audit Logs tab', async (_, scope, expected) => {
    mockEvents([deployEvent, updateEvent])

    renderWithProviders(<RecentActivitySection scope={scope} />)

    await screen.findByText('Trigger Deploy')
    expect(linkTo(/See all audit logs/)).toEqual(expected)
    expect(linkTo(/Trigger Deploy/)).toEqual(expected)
    expect(linkTo(/Update: Variable/)).toEqual(expected)
  })

  it('reaches a row by keyboard', async () => {
    mockEvents([deployEvent])

    const { userEvent } = renderWithProviders(<RecentActivitySection scope={PROJECT_SCOPE} />)

    await screen.findByText('Trigger Deploy')
    await userEvent.tab()
    await userEvent.tab()

    expect(screen.getByRole('link', { name: /Trigger Deploy/ })).toHaveFocus()
  })

  it('shows a placeholder row per expected event while loading', () => {
    jest.spyOn(OrganizationEventApi.prototype, 'getOrganizationEvents').mockReturnValue(new Promise(() => undefined))

    renderWithProviders(<RecentActivitySection scope={PROJECT_SCOPE} />)

    expect(screen.getAllByRole('listitem')).toHaveLength(5)
  })

  it.each<[string, RecentActivitySectionProps['scope']]>([
    ['a project', PROJECT_SCOPE],
    ['an environment', ENVIRONMENT_SCOPE],
  ])('shows an empty state for %s', async (_, scope) => {
    mockEvents([])

    renderWithProviders(<RecentActivitySection scope={scope} />)

    expect(await screen.findByText('No recent activity')).toBeInTheDocument()
    expect(screen.queryByText(/Actions on the whole environment/)).not.toBeInTheDocument()
  })

  it("points an empty service card to its environment's Audit Logs tab", async () => {
    mockEvents([])

    renderWithProviders(<RecentActivitySection scope={SERVICE_SCOPE} />)

    expect(await screen.findByText('No recent activity')).toBeInTheDocument()
    expect(
      screen.getByText(/Actions on the whole environment \(deploy, stop, restart, delete\) are on the/)
    ).toBeInTheDocument()
    expect(linkTo("environment's Audit Logs tab")).toEqual({
      to: '/organization/$organizationId/project/$projectId/environment/$environmentId/audit-logs',
      params: { organizationId: ORGANIZATION_ID, projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID },
    })
  })

  it('shows an error without a toast when the events fail to load, and retries', async () => {
    let resolveRetry: (response: AxiosResponse<OrganizationEventResponseList>) => void = () => undefined
    const getEvents = jest
      .spyOn(OrganizationEventApi.prototype, 'getOrganizationEvents')
      .mockRejectedValueOnce(new Error('Request failed'))
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveRetry = resolve
        })
      )

    const { userEvent } = renderWithProviders(<RecentActivitySection scope={ENVIRONMENT_SCOPE} />)

    expect(await screen.findByText("Couldn't load recent activity")).toBeInTheDocument()
    expect(screen.queryByText('No recent activity')).not.toBeInTheDocument()
    expect(toastError).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(screen.queryByText("Couldn't load recent activity")).not.toBeInTheDocument()
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(5)
    expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'true')
    act(() => resolveRetry({ data: { events: [deployEvent] } } as AxiosResponse<OrganizationEventResponseList>))
    expect(await screen.findByText('Trigger Deploy')).toBeInTheDocument()
    expect(getEvents).toHaveBeenCalledTimes(2)
  })

  it('keeps the loaded events when a refresh fails', async () => {
    const getEvents = jest
      .spyOn(OrganizationEventApi.prototype, 'getOrganizationEvents')
      .mockResolvedValueOnce({ data: { events: [deployEvent] } } as AxiosResponse<OrganizationEventResponseList>)
      .mockRejectedValue(new Error('Request failed'))

    renderWithProviders(<RecentActivitySection scope={ENVIRONMENT_SCOPE} />)
    await screen.findByText('Trigger Deploy')

    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })

    await waitFor(() => expect(getEvents).toHaveBeenCalledTimes(2))
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(screen.getByText('Trigger Deploy')).toBeInTheDocument()
    expect(screen.queryByText("Couldn't load recent activity")).not.toBeInTheDocument()
    expect(toastError).not.toHaveBeenCalled()
    focusManager.setFocused(undefined)
  })
})

describe('useFetchEvents', () => {
  const error = new Error('Request failed')

  function renderUseFetchEvents(options?: FetchEventsOptions) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    return renderHook(() => useFetchEvents(ORGANIZATION_ID, { pageSize: 5 }, options), { wrapper })
  }

  beforeEach(() => {
    jest.spyOn(OrganizationEventApi.prototype, 'getOrganizationEvents').mockRejectedValue(error)
  })

  it('shows a toast when the events fail to load by default', async () => {
    const { result } = renderUseFetchEvents()

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(toastError).toHaveBeenCalledWith(error)
  })

  it('shows no toast when toastOnError is false', async () => {
    const { result } = renderUseFetchEvents({ toastOnError: false })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(toastError).not.toHaveBeenCalled()
  })
})
