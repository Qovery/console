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

  it('renders the owner as read-only', () => {
    renderRowMember({ member: { ...baseMember, roles: [{ id: 'owner', name: 'Owner' }] } })
    expect(screen.getByText('Owner')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it.each([
    { count: 1, overflow: [] },
    { count: 3, overflow: [] },
    { count: 4, overflow: ['1 more role'] },
    { count: 10, overflow: ['7 more roles'] },
  ])('shows up to three badges for $count roles in API order', ({ count, overflow }) => {
    const roles = Array.from({ length: count }, (_, i) => ({ id: String(i), name: 'Operations team ' + i }))
    renderRowMember({ member: { ...baseMember, roles } })
    const roleCell = screen.getAllByRole('cell')[1]
    const expected = [...roles.slice(0, 3).map(({ name }) => name), ...overflow]
    expect(roleCell).toHaveAccessibleName(expected.join(' '))
    expect(roleCell.querySelectorAll('[tabindex="0"]')).toHaveLength(expected.length)
  })

  it('reveals overflow roles on hover and keyboard focus', async () => {
    const roles = Array.from({ length: 10 }, (_, i) => ({ id: String(i), name: 'Operations team ' + i }))
    const { userEvent } = renderRowMember({ member: { ...baseMember, roles } })

    const overflow = screen.getByText('+7')
    await userEvent.hover(overflow)
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Operations team 9')
    await userEvent.unhover(overflow)
    for (let i = 0; i < 4; i++) await userEvent.tab()
    expect(overflow.parentElement).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Operations team 3')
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
