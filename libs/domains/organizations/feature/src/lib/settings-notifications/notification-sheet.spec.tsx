import { type AlertRulePayload, slackBotAxios } from '@qovery/shared/slack-bot/data-access'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { NotificationSheet } from './notification-sheet'

jest.mock('@qovery/shared/util-node-env', () => ({
  SLACK_BOT_API_URL: 'https://slack-bot.test',
}))

jest.mock('@qovery/domains/clusters/feature', () => ({
  useClusters: () => ({
    data: [
      { id: 'cluster-1', name: 'prod-cluster' },
      { id: 'cluster-2', name: 'staging-cluster' },
    ],
  }),
}))

jest.mock('@qovery/domains/projects/feature', () => ({
  useProjects: () => ({ data: [] }),
}))

const slackGetRoutes: Record<string, unknown> = {
  '/api/v1/org/org-1/installations': [
    {
      id: 'install-1',
      slack_team_id: 'T1',
      slack_team_name: 'Test',
      active: true,
      error_state: null,
      created_at: '2026-01-01',
    },
  ],
  '/api/v1/org/org-1/channels': [
    { id: 'C-alerts', name: 'alerts', is_private: false },
    { id: 'C-general', name: 'general', is_private: false },
  ],
  '/api/v1/org/org-1/users': [],
  '/api/v1/org/org-1/alert-rules': [],
}

let postSpy: jest.SpyInstance

beforeEach(() => {
  jest.spyOn(slackBotAxios, 'get').mockImplementation(async (url: string) => {
    const data = slackGetRoutes[url]
    if (data) return { data, status: 200, statusText: 'OK', headers: {}, config: {} }
    return Promise.reject(new Error(`Unmocked GET ${url}`))
  })

  postSpy = jest.spyOn(slackBotAxios, 'post').mockResolvedValue({ data: { id: 'rule-new' }, status: 201 })
})

afterEach(() => {
  jest.restoreAllMocks()
})

describe('NotificationSheet — create cluster notification (integration)', () => {
  it('should include cluster_ids in the Slack API payload', async () => {
    const { userEvent } = renderWithProviders(
      <NotificationSheet organizationId="org-1" defaultScope="CLUSTER" onClose={jest.fn()} />
    )

    const channelSelect = await screen.findByLabelText('Channel')
    expect(channelSelect).toBeInTheDocument()

    const nameInput = screen.getByLabelText('Notification name')
    await userEvent.type(nameInput, 'Cluster deploy alerts')

    await userEvent.click(channelSelect)
    const alertsOption = await screen.findByText('# alerts')
    await userEvent.click(alertsOption)

    const clusterSelect = screen.getByLabelText('Clusters')
    await userEvent.click(clusterSelect)
    const clusterOption = await screen.findByText('prod-cluster')
    await userEvent.click(clusterOption)

    const deployFailedCheckbox = screen.getByLabelText('Deploy failed')
    expect(deployFailedCheckbox).toBeChecked()

    const createButton = screen.getByRole('button', { name: 'Create' })
    expect(createButton).toBeEnabled()
    await userEvent.click(createButton)

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledTimes(1)
    })

    const [url, payload] = postSpy.mock.calls[0]
    expect(url).toBe('/api/v1/org/org-1/alert-rules')

    const body = payload as AlertRulePayload & { installation_id: string }
    expect(body.installation_id).toBe('install-1')
    expect(body.name).toBe('Cluster deploy alerts')
    expect(body.scope).toBe('CLUSTER')
    expect(body.slack_channel_id).toBe('C-alerts')
    expect(body.cluster_ids).toEqual(['cluster-1'])
    expect(body.alert_cluster_deploy_failed).toBe(true)
  })

  it('should show "Add cluster notification" as the title', async () => {
    renderWithProviders(<NotificationSheet organizationId="org-1" defaultScope="CLUSTER" onClose={jest.fn()} />)

    expect(screen.getByText('Add cluster notification')).toBeInTheDocument()
  })

  it('should disable the Type selector for cluster scope', async () => {
    renderWithProviders(<NotificationSheet organizationId="org-1" defaultScope="CLUSTER" onClose={jest.fn()} />)

    await screen.findByLabelText('Channel')

    expect(screen.getByLabelText('Type').closest('.input--select')).toHaveClass('!pointer-events-none')
    expect(screen.getByText('Cluster notifications are only available via Slack.')).toBeInTheDocument()
  })
})
