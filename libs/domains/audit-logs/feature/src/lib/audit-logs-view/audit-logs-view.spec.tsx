import { mockUseQueryResult } from '__tests__/utils/mock-use-query-result'
import {
  OrganizationEventApi,
  type OrganizationEventResponseList,
  OrganizationEventTargetType,
  OrganizationEventType,
} from 'qovery-typescript-axios'
import { useState } from 'react'
import { type AuditLogsScope } from '@qovery/domains/audit-logs/data-access'
import { eventsFactoryMock } from '@qovery/shared/factories'
import { type AuditLogsParams } from '@qovery/shared/router'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { AuditLogsView, type AuditLogsViewProps } from './audit-logs-view'

let mockScopedAuditLogs: boolean | undefined
jest.mock('posthog-js/react', () => ({
  useFeatureFlagEnabled: (key: string) => key === 'scoped-audit-logs' && mockScopedAuditLogs,
}))

beforeEach(() => {
  mockScopedAuditLogs = true
})

const mockNavigate = jest.fn()
const mockUseFetchEvents = jest.fn()
jest.mock('@qovery/domains/audit-logs/data-access', () => ({
  ...jest.requireActual('@qovery/domains/audit-logs/data-access'),
  useFetchEvents: (...args: unknown[]) => mockUseFetchEvents(...args),
  useFetchValidTargetIds: () => ({ data: undefined }),
}))

jest.mock('@qovery/domains/organizations/feature', () => ({
  ...jest.requireActual('@qovery/domains/organizations/feature'),
  useOrganization: () => ({ data: undefined }),
}))

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: '0' }),
  Navigate: (props: unknown) => {
    mockNavigate(props)
    return null
  },
}))

const organizationProps: AuditLogsViewProps = {
  scope: { type: 'organization' },
  search: { pageSize: 30 },
  navigate: jest.fn(),
}

describe.skip('AuditLogsView', () => {
  beforeEach(() => {
    mockUseFetchEvents.mockReturnValue(
      mockUseQueryResult<OrganizationEventResponseList>({
        events: eventsFactoryMock(10),
        links: {
          next: '/organization/0/events?continueToken=1683211879216566000',
          previous: '/organization/0/events?stepBackToken=1683211879216566001',
        },
      })
    )
  })

  it('should render successfully', () => {
    const { baseElement } = renderWithProviders(<AuditLogsView {...organizationProps} />)
    expect(baseElement).toBeTruthy()
  })

  it('should fetch the event with correct payload', () => {
    renderWithProviders(<AuditLogsView {...organizationProps} />)
    expect(mockUseFetchEvents).toHaveBeenCalledWith('0', { pageSize: 30 })
  })

  it('should change query params on click on next', async () => {
    const { userEvent } = renderWithProviders(<AuditLogsView {...organizationProps} />)

    waitFor(async () => {
      const button = screen.getByTestId('button-next-page')
      await userEvent.click(button)

      expect(mockUseFetchEvents).toHaveBeenCalledWith('0', {
        pageSize: 30,
        continueToken: '1683211879216566000',
      })
    })
  })

  it('should change query params on click on previous', async () => {
    const { userEvent } = renderWithProviders(<AuditLogsView {...organizationProps} />)

    waitFor(async () => {
      const button = screen.getByTestId('button-previous-page')
      await userEvent.click(button)

      expect(mockUseFetchEvents).toHaveBeenCalledWith('0', {
        pageSize: 30,
        stepBackToken: '1683211879216566001',
      })
    })
  })

  it('should change query params on click on pageSize', async () => {
    const { userEvent } = renderWithProviders(<AuditLogsView {...organizationProps} />)

    waitFor(async () => {
      const select = screen.getByTestId('select-page-size')
      await userEvent.selectOptions(select, '50')

      expect(mockUseFetchEvents).toHaveBeenCalledWith('0', {
        pageSize: 50,
      })
    })
  })

  it('should handle clear filter action', async () => {
    const { userEvent } = renderWithProviders(<AuditLogsView {...organizationProps} />)

    waitFor(async () => {
      // First set a filter by clicking on Event filter
      await userEvent.click(screen.getByText('Event'))

      // Find and click clear button if filters are present
      const clearButton = screen.queryByRole('button', { name: /Clear all filters/i })
      if (clearButton) {
        await userEvent.click(clearButton)
      }

      // After clearing, should fetch with default params
      expect(mockUseFetchEvents).toHaveBeenCalledWith('0', expect.objectContaining({ pageSize: 30 }))
    })
  })

  it('should handle organizationMaxLimitReached state', () => {
    mockUseFetchEvents.mockReturnValue(
      mockUseQueryResult<OrganizationEventResponseList>({
        events: eventsFactoryMock(10),
        organization_max_limit_reached: true,
        links: {},
      })
    )

    renderWithProviders(<AuditLogsView {...organizationProps} />)

    waitFor(() => {
      screen.getByText(/days limit reached/i)
    })
  })

  it('should fetch with default pageSize when not specified', () => {
    renderWithProviders(<AuditLogsView {...organizationProps} />)

    expect(mockUseFetchEvents).toHaveBeenCalledWith('0', expect.objectContaining({ pageSize: 30 }))
  })

  it('should handle empty events list', () => {
    mockUseFetchEvents.mockReturnValue(
      mockUseQueryResult<OrganizationEventResponseList>({
        events: [],
        links: {},
      })
    )

    renderWithProviders(<AuditLogsView {...organizationProps} />)

    waitFor(() => {
      screen.getByTestId('empty-result')
    })
  })

  it('should disable next button when no next link', () => {
    mockUseFetchEvents.mockReturnValue(
      mockUseQueryResult<OrganizationEventResponseList>({
        events: eventsFactoryMock(10),
        links: {
          previous: '/organization/0/events?stepBackToken=1683211879216566001',
        },
      })
    )

    renderWithProviders(<AuditLogsView {...organizationProps} />)

    waitFor(() => {
      const nextButton = screen.getByTestId('button-next-page')
      expect(nextButton).toBeDisabled()
    })
  })

  it('should disable previous button when no previous link', () => {
    mockUseFetchEvents.mockReturnValue(
      mockUseQueryResult<OrganizationEventResponseList>({
        events: eventsFactoryMock(10),
        links: {
          next: '/organization/0/events?continueToken=1683211879216566000',
        },
      })
    )

    renderWithProviders(<AuditLogsView {...organizationProps} />)

    waitFor(() => {
      const prevButton = screen.getByTestId('button-previous-page')
      expect(prevButton).toBeDisabled()
    })
  })
})

describe('AuditLogsView scope', () => {
  const PROJECT_ID = '3f8c5e2a-1b4d-4c6e-9a7f-0d2e4b6c8a1f'
  const ENVIRONMENT_ID = '7a1d9c3e-5f2b-4e8a-b6c4-2e9f1a3d5b7c'
  const SERVICE_ID = 'c4e6a8b0-2d4f-4a6c-8e0b-4f6a8c0e2b4d'
  const OTHER_PROJECT_ID = '9e7c5a3f-1d8b-4f6e-a2c0-8b6d4f2a0e9c'
  const OTHER_ENVIRONMENT_ID = '5b3d1f9a-7c5e-4a3b-91d8-6f4b2d0e8c6a'
  const OTHER_SERVICE_ID = '1a9c7e5b-3f1d-4b9e-87a6-2d0f8b6e4c2a'

  // Every scoped key set to another resource's id, as a crafted URL would.
  const craftedSearch: AuditLogsParams = {
    pageSize: 30,
    eventType: OrganizationEventType.DEPLOYED,
    projectId: OTHER_PROJECT_ID,
    environmentId: OTHER_ENVIRONMENT_ID,
    targetId: OTHER_SERVICE_ID,
    targetType: OrganizationEventTargetType.APPLICATION,
  }

  const lastFetchParams = () => mockUseFetchEvents.mock.lastCall?.[1]

  beforeEach(() => {
    mockUseFetchEvents.mockReset()
    mockUseFetchEvents.mockReturnValue(mockUseQueryResult<OrganizationEventResponseList>({ events: [], links: {} }))
    jest
      .spyOn(OrganizationEventApi.prototype, 'getOrganizationEventTargets')
      .mockResolvedValue({ data: { targets: [] } } as never)
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('keeps organization events available when disabled', () => {
    mockScopedAuditLogs = false
    renderWithProviders(<AuditLogsView {...organizationProps} />)

    expect(mockUseFetchEvents).toHaveBeenCalled()
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it.each([false, undefined])(
    'redirects a service link to filtered organization logs when the flag is %s',
    (enabled) => {
      mockScopedAuditLogs = enabled
      const scope = {
        type: 'service',
        projectId: PROJECT_ID,
        environmentId: ENVIRONMENT_ID,
        serviceId: SERVICE_ID,
      } as const
      renderWithProviders(<AuditLogsView scope={scope} search={craftedSearch} navigate={jest.fn()} />)

      expect(mockUseFetchEvents).not.toHaveBeenCalled()
      expect(mockNavigate).toHaveBeenCalledWith({
        to: '/organization/$organizationId/audit-logs',
        params: { organizationId: '0' },
        search: {
          ...craftedSearch,
          projectId: PROJECT_ID,
          environmentId: ENVIRONMENT_ID,
          targetId: SERVICE_ID,
          targetType: undefined,
        },
        replace: true,
      })
    }
  )

  it.each<[string, AuditLogsScope, AuditLogsParams]>([
    ['the organization', { type: 'organization' }, craftedSearch],
    ['a project', { type: 'project', projectId: PROJECT_ID }, { ...craftedSearch, projectId: PROJECT_ID }],
    [
      'an environment',
      { type: 'environment', projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID },
      { ...craftedSearch, projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID },
    ],
    [
      'a service',
      { type: 'service', projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID, serviceId: SERVICE_ID },
      {
        ...craftedSearch,
        projectId: PROJECT_ID,
        environmentId: ENVIRONMENT_ID,
        targetId: SERVICE_ID,
        targetType: undefined,
      },
    ],
  ])('should fetch the events of %s, whatever the search says', (_, scope, expected) => {
    renderWithProviders(<AuditLogsView scope={scope} search={craftedSearch} navigate={jest.fn()} />)

    expect(mockUseFetchEvents).toHaveBeenCalledWith('0', expect.anything())
    expect(lastFetchParams()).toEqual(expected)
  })

  it('should keep the scope when every filter is cleared', async () => {
    const navigate = jest.fn()
    const scope: AuditLogsScope = { type: 'environment', projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID }
    const { userEvent, rerender } = renderWithProviders(
      <AuditLogsView
        scope={scope}
        search={{ pageSize: 30, eventType: OrganizationEventType.DEPLOYED }}
        navigate={navigate}
      />
    )

    await userEvent.click(screen.getByRole('button', { name: /Clear all filters/ }))

    expect(navigate).toHaveBeenCalledWith({ search: { pageSize: 30 } })
    rerender(<AuditLogsView scope={scope} search={{ pageSize: 30 }} navigate={navigate} />)
    expect(lastFetchParams()).toEqual({ pageSize: 30, projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID })
  })
})

describe('AuditLogsView on another resource', () => {
  const PROJECT_ID = '3f8c5e2a-1b4d-4c6e-9a7f-0d2e4b6c8a1f'
  const FIRST_ENVIRONMENT_ID = '7a1d9c3e-5f2b-4e8a-b6c4-2e9f1a3d5b7c'
  const SECOND_ENVIRONMENT_ID = '5b3d1f9a-7c5e-4a3b-91d8-6f4b2d0e8c6a'
  const SERVICE_ID = 'c4e6a8b0-2d4f-4a6c-8e0b-4f6a8c0e2b4d'
  const search: AuditLogsParams = {
    pageSize: 30,
    targetType: OrganizationEventTargetType.APPLICATION,
    targetId: SERVICE_ID,
  }
  const environmentScope = (environmentId: string): AuditLogsScope => ({
    type: 'environment',
    projectId: PROJECT_ID,
    environmentId,
  })
  const lastFetchParams = () => mockUseFetchEvents.mock.lastCall?.[1]
  const filterBadges = () =>
    screen.queryAllByRole('button', { name: 'Delete filter' }).map((button) => button.parentElement?.textContent)

  beforeEach(() => {
    mockUseFetchEvents.mockReset()
    mockUseFetchEvents.mockReturnValue(mockUseQueryResult<OrganizationEventResponseList>({ events: [], links: {} }))
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('should drop the previous selection and restore the filter in the new scope', async () => {
    const getTargets = jest
      .spyOn(OrganizationEventApi.prototype, 'getOrganizationEventTargets')
      .mockImplementation((...args: unknown[]) => {
        const environmentId = args[8]
        const targets = environmentId === FIRST_ENVIRONMENT_ID ? [{ id: SERVICE_ID, name: 'first-env-service' }] : []
        return Promise.resolve({ data: { targets } } as never)
      })
    // The route stays mounted between resources: only the scope prop changes.
    function SwitchEnvironment() {
      const [environmentId, setEnvironmentId] = useState(FIRST_ENVIRONMENT_ID)
      return (
        <>
          <button type="button" onClick={() => setEnvironmentId(SECOND_ENVIRONMENT_ID)}>
            Open the second environment
          </button>
          <AuditLogsView scope={environmentScope(environmentId)} search={search} navigate={jest.fn()} />
        </>
      )
    }
    const { userEvent } = renderWithProviders(<SwitchEnvironment />)
    await waitFor(() => expect(filterBadges()).toContain('Application: first-env-service'))

    await userEvent.click(screen.getByRole('button', { name: 'Open the second environment' }))

    await waitFor(() =>
      expect(getTargets).toHaveBeenLastCalledWith(
        '0',
        undefined,
        undefined,
        undefined,
        OrganizationEventTargetType.APPLICATION,
        undefined,
        undefined,
        PROJECT_ID,
        SECOND_ENVIRONMENT_ID,
        undefined
      )
    )
    expect(filterBadges()).not.toContain('Application: first-env-service')
    expect(lastFetchParams()).toEqual({ ...search, projectId: PROJECT_ID, environmentId: SECOND_ENVIRONMENT_ID })
  })
})

describe('AuditLogsView empty and error states', () => {
  const PROJECT_ID = '3f8c5e2a-1b4d-4c6e-9a7f-0d2e4b6c8a1f'
  const ENVIRONMENT_ID = '7a1d9c3e-5f2b-4e8a-b6c4-2e9f1a3d5b7c'
  const environmentScope: AuditLogsScope = { type: 'environment', projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID }

  beforeEach(() => {
    mockUseFetchEvents.mockReset()
  })

  it.each<[string, AuditLogsScope]>([
    ['the organization', { type: 'organization' }],
    ['an environment', environmentScope],
  ])('should not count the scope of %s as a filter', (_, scope) => {
    mockUseFetchEvents.mockReturnValue(mockUseQueryResult<OrganizationEventResponseList>({ events: [], links: {} }))

    renderWithProviders(<AuditLogsView scope={scope} search={{ pageSize: 30 }} navigate={jest.fn()} />)

    expect(screen.getByTestId('empty-result')).toHaveTextContent(/^No events found$/)
  })

  it('should say no event matches when the search narrows the scope', () => {
    mockUseFetchEvents.mockReturnValue(mockUseQueryResult<OrganizationEventResponseList>({ events: [], links: {} }))

    renderWithProviders(
      <AuditLogsView
        scope={environmentScope}
        search={{ pageSize: 30, triggeredBy: 'jane@example.com' }}
        navigate={jest.fn()}
      />
    )

    expect(screen.getByTestId('empty-result')).toHaveTextContent(/^No events match these filters$/)
  })

  it('should keep the events already loaded when a refresh fails', () => {
    mockUseFetchEvents.mockReturnValue({
      data: { events: eventsFactoryMock(2), links: {} },
      isLoading: false,
      isError: true,
      refetch: jest.fn(),
    })

    renderWithProviders(<AuditLogsView scope={environmentScope} search={{ pageSize: 30 }} navigate={jest.fn()} />)

    expect(screen.getAllByTestId('row-event')).toHaveLength(2)
    expect(screen.getByTestId('error-banner')).toBeInTheDocument()
    expect(screen.queryByTestId('error-result')).not.toBeInTheDocument()
  })

  it('should show the failure and load the events again on request', async () => {
    const refetch = jest.fn()
    mockUseFetchEvents.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch })

    const { userEvent } = renderWithProviders(
      <AuditLogsView scope={environmentScope} search={{ pageSize: 30 }} navigate={jest.fn()} />
    )

    expect(screen.getByTestId('error-result')).toBeInTheDocument()
    expect(screen.queryByTestId('empty-result')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(refetch).toHaveBeenCalledTimes(1)
  })
})
