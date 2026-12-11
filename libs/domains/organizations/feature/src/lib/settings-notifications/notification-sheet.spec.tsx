import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import { NotificationSheet } from './notification-sheet'

jest.mock('@qovery/shared/util-node-env', () => ({
  SLACK_BOT_API_URL: 'https://slack-bot.test',
}))

const mockCreateMutate = jest.fn()

jest.mock('../hooks/use-slack-notification-form/use-slack-notification-form', () => ({
  useSlackNotificationForm: ({ defaultScope }: { defaultScope?: string }) => ({
    scope: defaultScope ?? 'ENVIRONMENT',
    selectedChannel: 'C-alerts',
    setSelectedChannel: jest.fn(),
    mentions: [],
    setMentions: jest.fn(),
    selectedProjectIds: [],
    setSelectedProjectIds: jest.fn(),
    selectedEnvironmentIds: [],
    setSelectedEnvironmentIds: jest.fn(),
    envTypes: [],
    setEnvTypes: jest.fn(),
    selectedClusterIds: ['cluster-1'],
    setSelectedClusterIds: jest.fn(),
    slackEnvEvents: {
      deploymentFailed: false,
      failureLoop: false,
      recovered: false,
      deploymentStarted: false,
      deploymentCancelled: false,
      deploymentSuccessful: false,
    },
    setSlackEnvEvents: jest.fn(),
    slackClusterEvents: {
      deployFailed: true,
      deploySuccessful: false,
      credentials: false,
      maintenance: false,
    },
    setSlackClusterEvents: jest.fn(),
    hasInstallation: true,
    channelOptions: [{ label: '# alerts', value: 'C-alerts' }],
    slackUserOptions: [],
    projectOptions: [],
    environmentOptions: [],
    clusterOptions: [{ label: 'prod-cluster', value: 'cluster-1' }],
    customMessage: '',
    setCustomMessage: jest.fn(),
    textareaRef: { current: null },
    insertVariable: jest.fn(),
    handleScopeChange: jest.fn(),
    handleSubmit: (...args: unknown[]) => mockCreateMutate(...args),
    canSubmit: true,
    saving: false,
  }),
}))

describe('NotificationSheet — create cluster notification', () => {
  beforeEach(() => {
    mockCreateMutate.mockClear()
  })

  it('should call handleSubmit with the notification name when clicking Create', async () => {
    const { userEvent } = renderWithProviders(
      <NotificationSheet organizationId="org-1" defaultScope="CLUSTER" onClose={jest.fn()} />
    )

    const nameInput = screen.getByLabelText('Notification name')
    await userEvent.type(nameInput, 'Cluster deploy alerts')

    const createButton = screen.getByRole('button', { name: 'Create' })
    expect(createButton).toBeEnabled()
    await userEvent.click(createButton)

    expect(mockCreateMutate).toHaveBeenCalledWith('Cluster deploy alerts')
  })

  it('should show "Add cluster notification" as the title', () => {
    renderWithProviders(<NotificationSheet organizationId="org-1" defaultScope="CLUSTER" onClose={jest.fn()} />)

    expect(screen.getByText('Add cluster notification')).toBeInTheDocument()
  })

  it('should disable the Type selector for cluster scope', () => {
    renderWithProviders(<NotificationSheet organizationId="org-1" defaultScope="CLUSTER" onClose={jest.fn()} />)

    expect(screen.getByLabelText('Type').closest('.input--select')).toHaveClass('!pointer-events-none')
    expect(screen.getByText('Cluster notifications are only available via Slack.')).toBeInTheDocument()
  })
})
