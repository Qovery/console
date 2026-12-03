import { inviteMembersMock, membersMock } from '@qovery/shared/factories'
import { TablePrimitives } from '@qovery/shared/ui'
import { dateMediumLocalFormat } from '@qovery/shared/util-dates'
import { renderWithProviders, screen } from '@qovery/shared/util-tests'
import RowMember, { type RowMemberProps } from './row-member'

const mockOpenModalConfirmation = jest.fn()
const mockCopy = jest.fn()
jest.mock('@qovery/shared/util-hooks', () => ({
  ...jest.requireActual('@qovery/shared/util-hooks'),
  useCopyToClipboard: () => [undefined, mockCopy],
}))

jest.mock('@qovery/shared/ui', () => {
  const actual = jest.requireActual('@qovery/shared/ui')
  return {
    ...actual,
    useModalConfirmation: () => ({
      openModalConfirmation: mockOpenModalConfirmation,
    }),
  }
})

const { Table } = TablePrimitives

const availableRoles = [
  { id: 'role-owner', name: 'Owner' },
  { id: 'role-admin', name: 'Admin' },
]

const baseMember = {
  ...membersMock(1, 'Admin', 'member-1')[0],
  role_id: 'role-admin',
  role_name: 'Admin',
}

const baseInviteMember = {
  ...inviteMembersMock(1)[0],
  id: 'invite-1',
  email: 'invite@qovery.com',
  role_id: 'role-admin',
  role_name: 'Admin',
}

const renderRowMember = ({ member = baseMember, invite, ...overrideProps }: Partial<RowMemberProps> = {}) => {
  const props: RowMemberProps = {
    editMemberRole: jest.fn(),
    deleteMember: jest.fn(),
    transferOwnership: jest.fn(),
    availableRoles,
    ...overrideProps,
    ...(invite ? { invite } : { member }),
  }

  return {
    props,
    ...renderWithProviders(
      <Table.Root>
        <Table.Body>
          <RowMember {...props} />
        </Table.Body>
      </Table.Root>
    ),
  }
}

describe('RowMember', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('should render successfully', () => {
    const { baseElement } = renderRowMember()
    expect(baseElement).toBeTruthy()
  })

  it('explains why the owner cannot be removed on hover and keyboard focus', async () => {
    const { userEvent } = renderRowMember({ member: { ...baseMember, roles: [{ id: 'owner', name: 'Owner' }] } })
    const remove = screen.getByRole('button', { name: /remove member/i })
    expect(remove).toBeDisabled()
    expect(screen.queryByRole('button', { name: /transfer ownership|edit roles/i })).not.toBeInTheDocument()
    const trigger = screen.getByRole('group', { name: /remove member/i })
    await userEvent.hover(trigger)
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      /^You cannot remove the organization owner\. Please transfer ownership first\.$/
    )
    await userEvent.unhover(trigger)
    await userEvent.tab()
    expect(trigger).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      /^You cannot remove the organization owner\. Please transfer ownership first\.$/
    )
    await userEvent.keyboard('{Enter}')
    expect(mockOpenModalConfirmation).not.toHaveBeenCalled()
  })

  it.each([
    { count: 1, visible: 1, summary: '' },
    { count: 3, visible: 3, summary: '' },
    { count: 4, visible: 3, summary: '+1' },
    { count: 10, visible: 3, summary: '+7' },
  ])('shows the badges for $count roles in API order', ({ count, visible, summary }) => {
    const roles = Array.from({ length: count }, (_, i) => ({ id: String(i), name: 'Operations team ' + i }))
    renderRowMember({ member: { ...baseMember, roles } })
    const roleCell = screen.getAllByRole('cell')[1]
    const labels = roles.slice(0, visible).map(({ name }) => name)
    if (summary) labels.push(summary)
    expect(roleCell).toHaveAccessibleName(labels.join(' '))
    expect(roleCell.querySelectorAll('[tabindex="0"]')).toHaveLength(summary ? 1 : 0)
  })

  it('reveals every role when hovering a visible badge or focusing the group', async () => {
    const roles = Array.from({ length: 10 }, (_, i) => ({ id: String(i), name: 'Operations team ' + i }))
    const { userEvent } = renderRowMember({ member: { ...baseMember, roles } })
    const badge = screen.getByText('Operations team 0')
    const group = screen.getAllByRole('cell')[1].querySelector('[tabindex="0"]')
    await userEvent.hover(badge)
    expect(await screen.findByRole('tooltip')).toHaveTextContent(roles.map(({ name }) => name).join(''))
    await userEvent.unhover(badge)
    await userEvent.tab()
    expect(group).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent(roles.map(({ name }) => name).join(''))
  })

  it('shows relative last activity with the exact UTC date on hover', async () => {
    const lastActivity = '2026-08-03T10:15:00Z'
    const { userEvent } = renderRowMember({ member: { ...baseMember, last_activity_at: lastActivity } })

    const dateLastActivity = screen.getByTestId('last-activity')
    const dateCreatedAt = screen.getByTestId('created-at')

    expect(dateLastActivity).toHaveTextContent(/ago/i)
    await userEvent.hover(dateLastActivity)
    expect(await screen.findByRole('tooltip')).toHaveTextContent(/^Mon, 03 Aug 2026 10:15:00 GMT$/)
    expect(dateCreatedAt).toHaveTextContent(dateMediumLocalFormat(baseMember.created_at))
  })

  it('opens edit and confirms removal for the same member', async () => {
    const { props, userEvent } = renderRowMember()
    await userEvent.click(screen.getByRole('button', { name: /edit roles for/i }))
    expect(props.editMemberRole).toHaveBeenCalledWith(baseMember)
    await userEvent.click(screen.getByRole('button', { name: /remove member/i }))
    expect(props.deleteMember).not.toHaveBeenCalled()
    mockOpenModalConfirmation.mock.calls[0][0].action()
    expect(props.deleteMember).toHaveBeenCalledWith(baseMember.id)
  })

  it('copies the invitation link and confirms revocation', async () => {
    const deleteInviteMember = jest.fn()
    const { userEvent } = renderRowMember({ invite: baseInviteMember, deleteInviteMember })
    await userEvent.click(screen.getByRole('button', { name: /invite actions for/i }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Copy invitation link' }))
    expect(mockCopy).toHaveBeenCalledWith(baseInviteMember.invitation_link)
    await userEvent.click(screen.getByRole('button', { name: /revoke invite/i }))
    expect(deleteInviteMember).not.toHaveBeenCalled()
    mockOpenModalConfirmation.mock.calls[0][0].action()
    expect(deleteInviteMember).toHaveBeenCalledWith(baseInviteMember.id)
  })

  it('confirms removal from the owner menu before deleting the member', async () => {
    const { props, userEvent } = renderRowMember({ userIsOwner: true })
    await userEvent.click(screen.getByRole('button', { name: /member actions/i }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Remove member' }))
    expect(props.deleteMember).not.toHaveBeenCalled()
    mockOpenModalConfirmation.mock.calls[0][0].action()
    expect(props.deleteMember).toHaveBeenCalledWith(baseMember.id)
  })

  it('should call transferOwnership when user is owner', async () => {
    const member = { ...baseMember }
    const transferOwnership = jest.fn()

    const { userEvent } = renderRowMember({ member, transferOwnership, userIsOwner: true })

    await userEvent.click(screen.getByRole('button', { name: /member actions/i }))
    await userEvent.click(screen.getByText('Transfer ownership'))

    expect(transferOwnership).toHaveBeenCalledWith(member)
  })

  it('should call resendInvite for pending members', async () => {
    const resendInvite = jest.fn()

    const { userEvent } = renderRowMember({
      invite: baseInviteMember,
      resendInvite,
    })

    await userEvent.click(screen.getByRole('button', { name: /invite actions/i }))
    await userEvent.click(screen.getByText('Resend invite'))

    expect(resendInvite).toHaveBeenCalledWith(baseInviteMember.id, {
      email: baseInviteMember.email,
      role_id: baseInviteMember.role_id,
    })
  })
})
