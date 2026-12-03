import { useAuth0 } from '@auth0/auth0-react'
import { BillingApi, type Gate } from 'qovery-pricing-typescript-axios'
import { type ReactNode } from 'react'
import { inviteMembersMock, membersMock, organizationFactoryMock } from '@qovery/shared/factories'
import { renderWithProviders, screen, waitFor, within } from '@qovery/shared/util-tests'
import * as useAvailableRolesHook from '../hooks/use-available-roles/use-available-roles'
import * as useCreateInviteMemberHook from '../hooks/use-create-invite-member/use-create-invite-member'
import * as useDeleteInviteMemberHook from '../hooks/use-delete-invite-member/use-delete-invite-member'
import * as useDeleteMemberHook from '../hooks/use-delete-member/use-delete-member'
import * as useEditMemberRoleHook from '../hooks/use-edit-member-role/use-edit-member-role'
import * as useInviteMembersHook from '../hooks/use-invite-members/use-invite-members'
import * as useMembersHook from '../hooks/use-members/use-members'
import * as useOrganizationsHook from '../hooks/use-organizations/use-organizations'
import * as useTransferOwnershipMemberRoleHook from '../hooks/use-transfer-ownership-member-role/use-transfer-ownership-member-role'
import CreateModal from './create-modal/create-modal'
import { EditRolesModal } from './edit-roles-modal'
import { SettingsMembers } from './settings-members'

const mockOpenModal = jest.fn()
const mockCloseModal = jest.fn()
const mockOpenModalConfirmation = jest.fn()

jest.mock('@qovery/shared/ui', () => {
  const actual = jest.requireActual('@qovery/shared/ui')
  return {
    ...actual,
    useModal: () => ({
      openModal: mockOpenModal,
      closeModal: mockCloseModal,
    }),
    useModalConfirmation: () => ({
      openModalConfirmation: mockOpenModalConfirmation,
    }),
  }
})

const mockUser = { sub: 'owner-id' }

// The gates pricing-api answers (the billing-paywall flag on): none by default, nothing locked.
const mockGates: { current: Gate[] | undefined } = { current: undefined }
jest.mock('posthog-js/react', () => ({
  ...jest.requireActual('posthog-js/react'),
  useFeatureFlagEnabled: (key: string) => key === 'billing-paywall' && Boolean(mockGates.current),
}))

const seatsFull: Gate = {
  action: 'member.invite',
  sku: 'members.seats',
  name: 'Members',
  allowed: false,
  reason: 'limit_reached',
  limit: 3,
  used: 3,
  requested: 1,
  paywall: {
    sku: 'members.seats',
    title: 'Members',
    message: 'Your Free plan includes 3 members and you are using 3.',
    headline: 'Bring more of your team into the console',
    benefits: [],
    audience: 'billing',
    options: [{ type: 'upgrade', label: 'Upgrade to Starter', plan: 'STARTER_2026', plan_name: 'Starter' }],
  },
}

jest.mock('@auth0/auth0-react', () => ({
  ...jest.requireActual('@auth0/auth0-react'),
  Auth0Provider: ({ children }: { children: ReactNode }) => children,
  useAuth0: jest.fn(),
}))

jest.mock('@tanstack/react-router', () => ({
  ...jest.requireActual('@tanstack/react-router'),
  useParams: () => ({ organizationId: 'org-1' }),
}))

const useMembersMock = jest.spyOn(useMembersHook, 'useMembers') as jest.Mock
const useInviteMembersMock = jest.spyOn(useInviteMembersHook, 'useInviteMembers') as jest.Mock
const useAvailableRolesMock = jest.spyOn(useAvailableRolesHook, 'useAvailableRoles') as jest.Mock
const useEditMemberRoleMock = jest.spyOn(useEditMemberRoleHook, 'useEditMemberRole') as jest.Mock
const useDeleteMemberMock = jest.spyOn(useDeleteMemberHook, 'useDeleteMember') as jest.Mock
const useDeleteInviteMemberMock = jest.spyOn(useDeleteInviteMemberHook, 'useDeleteInviteMember') as jest.Mock
const useTransferOwnershipMemberRoleMock = jest.spyOn(
  useTransferOwnershipMemberRoleHook,
  'useTransferOwnershipMemberRole'
) as jest.Mock
const useCreateInviteMemberMock = jest.spyOn(useCreateInviteMemberHook, 'useCreateInviteMember') as jest.Mock
const useOrganizationsMock = jest.spyOn(useOrganizationsHook, 'useOrganizations') as jest.Mock

const organization = { ...organizationFactoryMock(1)[0], id: 'org-1', has_enterprise_connection: false }

const availableRoles = [
  { id: 'role-owner', name: 'Owner' },
  { id: 'role-admin', name: 'Admin' },
]

const ownerMember = {
  ...membersMock(1, 'Owner', 'owner-id')[0],
  role_id: 'role-owner',
  role_name: 'Owner',
}

const adminMember = {
  ...membersMock(1, 'Admin', 'admin-id')[0],
  role_id: 'role-admin',
  role_name: 'Admin',
}

const inviteMember = {
  ...inviteMembersMock(1)[0],
  id: 'invite-1',
  email: 'invite@qovery.com',
  role_id: 'role-admin',
  role_name: 'Admin',
}

describe('SettingsMembers', () => {
  const editMemberRoleMock = jest.fn()
  const deleteMemberMock = jest.fn()
  const deleteInviteMemberMock = jest.fn()
  const transferOwnershipMemberRoleMock = jest.fn()
  const createInviteMemberMock = jest.fn()

  const gates = jest.spyOn(BillingApi.prototype, 'gates')
  const gateEvent = jest.spyOn(BillingApi.prototype, 'gateEvent')
  const gateIntro = jest.spyOn(BillingApi.prototype, 'gateIntro')

  afterAll(() => {
    gates.mockRestore()
    gateEvent.mockRestore()
    gateIntro.mockRestore()
  })

  beforeEach(() => {
    jest.clearAllMocks()
    mockGates.current = undefined

    const useAuth0Mock = useAuth0 as jest.MockedFunction<typeof useAuth0>
    useAuth0Mock.mockReturnValue({
      user: mockUser,
      getAccessTokenSilently: jest.fn().mockResolvedValue('test-token'),
    } as ReturnType<typeof useAuth0>)
    gates.mockImplementation(
      async ({ organizationId }) =>
        ({
          status: 200,
          data: { organization_id: organizationId, access: 'billing', gates: mockGates.current ?? [] },
        }) as Awaited<ReturnType<BillingApi['gates']>>
    )
    gateEvent.mockResolvedValue({ status: 204 } as Awaited<ReturnType<BillingApi['gateEvent']>>)
    gateIntro.mockResolvedValue({ status: 204 } as Awaited<ReturnType<BillingApi['gateIntro']>>)

    useMembersMock.mockReturnValue({
      data: [ownerMember, adminMember],
      isSuccess: true,
      error: undefined,
    })
    useInviteMembersMock.mockReturnValue({ data: [inviteMember] })
    useAvailableRolesMock.mockReturnValue({ data: availableRoles })
    useEditMemberRoleMock.mockReturnValue({ mutateAsync: editMemberRoleMock })
    useDeleteMemberMock.mockReturnValue({ mutateAsync: deleteMemberMock })
    useDeleteInviteMemberMock.mockReturnValue({ mutateAsync: deleteInviteMemberMock })
    useTransferOwnershipMemberRoleMock.mockReturnValue({ mutateAsync: transferOwnershipMemberRoleMock })
    useCreateInviteMemberMock.mockReturnValue({ mutateAsync: createInviteMemberMock })
    useOrganizationsMock.mockReturnValue({ data: [organization] })
  })

  it('should render successfully', () => {
    const { baseElement } = renderWithProviders(<SettingsMembers />)
    expect(baseElement).toBeTruthy()
  })

  it('should open create modal when clicking add member', async () => {
    const { userEvent } = renderWithProviders(<SettingsMembers />)

    await userEvent.click(screen.getByRole('button', { name: /add member/i }))

    expect(mockOpenModal).toHaveBeenCalled()

    const [{ content, options }] = mockOpenModal.mock.calls[0]
    expect(options).toEqual(expect.objectContaining({ fakeModal: true }))
    expect(content.type).toBe(CreateModal)
  })

  it('should open the full-page paywall instead of the invite when every seat is in use', async () => {
    mockGates.current = [seatsFull]
    const { userEvent } = renderWithProviders(<SettingsMembers />)

    await waitFor(() => expect(screen.getByRole('button', { name: /add member/i })).toContainHTML('fa-lock'))
    await userEvent.click(screen.getByRole('button', { name: /add member/i }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Members' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upgrade to Starter' })).toBeInTheDocument()
    expect(mockOpenModal).not.toHaveBeenCalled()
  })

  it('should invite as usual when a seat is free', async () => {
    mockGates.current = [{ ...seatsFull, allowed: true, reason: '', used: 2, paywall: undefined }]
    const { userEvent } = renderWithProviders(<SettingsMembers />)

    const invite = screen.getByRole('button', { name: /add member/i })
    await waitFor(() => expect(invite).toBeEnabled())
    await userEvent.click(invite)

    expect(mockOpenModal).toHaveBeenCalled()
    expect(screen.queryByRole('heading', { level: 1, name: 'Members' })).not.toBeInTheDocument()
  })

  it('should show the intro first when a seat is free and the intro is due, then invite on Continue', async () => {
    mockGates.current = [
      {
        ...seatsFull,
        allowed: true,
        reason: '',
        used: 2,
        paywall: undefined,
        intro: {
          sku: 'members.seats',
          title: 'Members',
          headline: 'Bring your team in',
          benefits: [],
          cta: 'Continue',
        },
      },
    ]
    const { userEvent } = renderWithProviders(<SettingsMembers />)
    const invite = screen.getByRole('button', { name: /add member/i })
    await waitFor(() => expect(invite).toBeEnabled())
    await userEvent.click(invite)

    expect(await screen.findByText('Bring your team in')).toBeInTheDocument()
    expect(mockOpenModal).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: /Continue/ }))
    expect(mockOpenModal).toHaveBeenCalled()
  })

  it('should not display add member button when organization has an enterprise connection', () => {
    useOrganizationsMock.mockReturnValue({ data: [{ ...organization, has_enterprise_connection: true }] })

    renderWithProviders(<SettingsMembers />)

    expect(screen.queryByRole('button', { name: /add member/i })).not.toBeInTheDocument()
    expect(
      screen.getByText(/members are added automatically from your identity provider at first login/i)
    ).toBeInTheDocument()
  })

  it('should display add member button when enterprise connection flag is missing', () => {
    useOrganizationsMock.mockReturnValue({ data: [{ ...organization, has_enterprise_connection: undefined }] })

    renderWithProviders(<SettingsMembers />)

    expect(screen.getByRole('button', { name: /add member/i })).toBeInTheDocument()
    expect(screen.getByText(/invite someone to join your organization via email/i)).toBeInTheDocument()
  })

  it('should not display add member button while organization is loading', () => {
    useOrganizationsMock.mockReturnValue({ data: undefined })

    renderWithProviders(<SettingsMembers />)

    expect(screen.queryByRole('button', { name: /add member/i })).not.toBeInTheDocument()
  })

  it('opens the role editor for the selected member', async () => {
    const { userEvent } = renderWithProviders(<SettingsMembers />)
    await userEvent.click(screen.getByRole('button', { name: 'Member actions for ' + adminMember.name }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Edit roles' }))
    const [{ content }] = mockOpenModal.mock.calls[0]
    expect(content.type).toBe(EditRolesModal)
    expect(content.props.member).toBe(adminMember)
  })

  it('lists the owner first by default and respects an explicit activity sort', async () => {
    useMembersMock.mockReturnValue({
      data: [
        { ...adminMember, last_activity_at: '2026-12-01T10:00:00Z' },
        { ...ownerMember, last_activity_at: '2026-11-01T10:00:00Z' },
      ],
      isSuccess: true,
    })
    const { userEvent } = renderWithProviders(<SettingsMembers />)
    const membersTable = within(screen.getAllByRole('table')[0])
    expect(membersTable.getAllByRole('row')[1]).toHaveTextContent(ownerMember.email)
    const activity = membersTable.getByRole('button', { name: 'Last activity' })
    await userEvent.click(activity)
    expect(membersTable.getAllByRole('row')[1]).toHaveTextContent(adminMember.email)
    await userEvent.click(activity)
    await userEvent.click(activity)
    expect(membersTable.getAllByRole('row')[1]).toHaveTextContent(ownerMember.email)
  })

  it('filters members by roles hidden behind the overflow badge', async () => {
    const roles = ['Admin', 'Build', 'Deploy', 'auditQA'].map((name) => ({ id: name, name }))
    useMembersMock.mockReturnValue({ data: [ownerMember, { ...adminMember, roles }], isSuccess: true })
    const { userEvent } = renderWithProviders(<SettingsMembers />)
    await userEvent.click(screen.getByRole('button', { name: 'Roles' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'auditQA' }))
    expect(screen.getByRole('button', { name: 'auditQA' })).toBeInTheDocument()
    expect(screen.getByText(adminMember.email)).toBeInTheDocument()
    expect(screen.queryByText(ownerMember.email)).not.toBeInTheDocument()
  })

  it('shows activity and member actions for accepted invitations in the members response', () => {
    const accepted = { ...adminMember, invitation_status: 'ACCEPTED', last_activity_at: '2026-08-03T10:15:00Z' }
    useMembersMock.mockReturnValue({ data: [accepted], isSuccess: true })
    renderWithProviders(<SettingsMembers />)

    const row = within(within(screen.getAllByRole('table')[0]).getAllByRole('row')[1])
    expect(row.getByTestId('last-activity')).toHaveTextContent(/ago/)
    expect(row.getByRole('button', { name: 'Edit roles for ' + accepted.name })).toBeInTheDocument()
    expect(row.queryByRole('button', { name: /invite actions/i })).not.toBeInTheDocument()
  })

  it.each([true, false])(
    'keeps Owner distinct from Admin when they share an ID (multi-role response: %s)',
    async (multiRole) => {
      const adminId = '11111111-1111-1111-1111-111111111111'
      const owner = {
        ...ownerMember,
        role_id: adminId,
        roles: multiRole ? [{ id: adminId, name: 'Owner' }] : undefined,
      }
      const admin = { ...adminMember, role_id: adminId }
      useAvailableRolesMock.mockReturnValue({ data: [{ id: adminId, name: 'admin' }] })
      useMembersMock.mockReturnValue({ data: [admin, owner], isSuccess: true })
      const { userEvent } = renderWithProviders(<SettingsMembers />)
      const table = within(screen.getAllByRole('table')[0])
      const ownerRow = within(table.getAllByRole('row')[1])
      expect(ownerRow.getByText('Owner')).toBeInTheDocument()
      expect(ownerRow.getByRole('button', { name: /remove member/i })).toBeDisabled()
      await userEvent.click(table.getByRole('button', { name: 'Roles' }))
      await userEvent.click(screen.getByRole('menuitem', { name: 'Owner' }))
      expect(table.getByText(owner.email)).toBeInTheDocument()
      expect(table.queryByText(admin.email)).not.toBeInTheDocument()
    }
  )

  it('resolves a legacy owner by role ID for ordering, protected actions and transfer', () => {
    const ownerWithRoleId = {
      ...ownerMember,
      invitation_status: 'ACCEPTED',
      roles: [],
      role: undefined,
      role_name: undefined,
    }
    useMembersMock.mockReturnValue({ data: [adminMember, ownerWithRoleId], isSuccess: true })
    renderWithProviders(<SettingsMembers />)

    const firstMember = within(screen.getAllByRole('table')[0]).getAllByRole('row')[1]
    expect(firstMember).toHaveTextContent(ownerMember.email)
    expect(firstMember).toHaveTextContent('Owner')
    expect(within(firstMember).getByRole('button', { name: /remove member/i })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Edit roles for ' + ownerMember.name })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Member actions for ' + adminMember.name })).toBeInTheDocument()
  })

  it('shows only disabled removal on the owner row and both menu actions on a successor row', async () => {
    const successor = { ...adminMember, name: undefined }
    useMembersMock.mockReturnValue({ data: [ownerMember, successor], isSuccess: true })
    const { userEvent } = renderWithProviders(<SettingsMembers />)
    const [, owner, other] = within(screen.getAllByRole('table')[0]).getAllByRole('row')
    expect(within(owner).getByRole('button')).toBeDisabled()
    const [menuButton, removeButton] = within(other).getAllByRole('button')
    expect(within(other).getAllByRole('button')).toHaveLength(2)
    expect(menuButton).toHaveAccessibleName('Member actions for ' + successor.email)
    expect(removeButton).toHaveAccessibleName('Remove member ' + successor.email)
    await userEvent.click(menuButton)
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Edit roles',
      'Transfer ownership',
    ])
    await userEvent.click(screen.getByRole('menuitem', { name: 'Transfer ownership' }))
    expect(transferOwnershipMemberRoleMock).not.toHaveBeenCalled()
    expect(mockOpenModalConfirmation).toHaveBeenCalledWith(expect.objectContaining({ name: successor.email }))
    await mockOpenModalConfirmation.mock.calls[0][0].action()
    expect(transferOwnershipMemberRoleMock).toHaveBeenCalledWith({ organizationId: 'org-1', userId: successor.id })
  })

  it('should open confirmation and transfer ownership', async () => {
    const { userEvent } = renderWithProviders(<SettingsMembers />)

    await userEvent.click(screen.getByRole('button', { name: /member actions/i }))
    await userEvent.click(screen.getByText('Transfer ownership'))

    expect(mockOpenModalConfirmation).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Confirm ownership transfer',
        name: adminMember.name,
      })
    )

    const [{ action }] = mockOpenModalConfirmation.mock.calls[0]
    await action()

    expect(transferOwnershipMemberRoleMock).toHaveBeenCalledWith({
      organizationId: 'org-1',
      userId: adminMember.id,
    })
  })

  it('should resend invite for pending members', async () => {
    const { userEvent } = renderWithProviders(<SettingsMembers />)

    await userEvent.click(screen.getByRole('button', { name: /invite actions/i }))
    await userEvent.click(screen.getByText('Resend invite'))

    await waitFor(() => {
      expect(deleteInviteMemberMock).toHaveBeenCalledWith({
        organizationId: 'org-1',
        inviteId: inviteMember.id,
      })
      expect(createInviteMemberMock).toHaveBeenCalledWith({
        organizationId: 'org-1',
        inviteMemberRequest: {
          email: inviteMember.email,
          role_id: inviteMember.role_id,
        },
      })
    })
  })

  it('should display permission error callout when access is forbidden', () => {
    useMembersMock.mockReturnValue({
      data: [],
      isSuccess: false,
      error: { response: { status: 403 } },
    })

    renderWithProviders(<SettingsMembers />)

    expect(screen.getByText('Permission denied')).toBeInTheDocument()
  })
})
