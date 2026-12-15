import Select from 'react-select/base'
import { useModal } from '@qovery/shared/ui'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { EditRolesModal } from './edit-roles-modal'

const roleSelect = () => screen.getByRole('combobox', { name: 'Roles' })
const roleOption = (name: string) => screen.getByRole('option', { name })
const mockSave = jest.fn()
jest.mock('../hooks/use-edit-member-role/use-edit-member-role', () => ({
  useEditMemberRole: () => ({ mutateAsync: mockSave }),
}))

const availableRoles = Array.from({ length: 11 }, (_, i) => ({ id: String(i), name: 'Role ' + i }))
function renderEditor(count = 1) {
  const close = jest.fn()
  const member = { id: 'm', email: 'alex@example.org', created_at: '', roles: availableRoles.slice(0, count) }
  return {
    close,
    ...renderWithProviders(
      <EditRolesModal organizationId="org" member={member} availableRoles={availableRoles} onClose={close} />
    ),
  }
}

beforeEach(() => mockSave.mockReset())

it('capitalizes built-in role labels and preserves custom names', async () => {
  const roles = [
    { id: '22222222-2222-2222-2222-222222222222', name: 'devops' },
    { id: '44444444-4444-4444-4444-444444444444', name: 'VIEWER' },
    { id: 'custom-role', name: 'devOPS' },
  ]
  const member = { id: 'm', email: 'alex@example.org', created_at: '', roles: [roles[0]] }
  const { userEvent } = renderWithProviders(
    <EditRolesModal organizationId="org" member={member} availableRoles={roles} onClose={jest.fn()} />
  )
  await userEvent.click(roleSelect())
  expect(roleOption('DevOps')).toHaveAttribute('aria-selected', 'true')
  expect(roleOption('Viewer')).toHaveAttribute('aria-selected', 'false')
  expect(roleOption('devOPS')).toHaveAttribute('aria-selected', 'false')
})

it('finds roles that differ only at the end of a long label for a member with only an email', async () => {
  const prefix = 'PlatformEngineering'.repeat(20)
  const roles = [
    { id: 'eu', name: prefix + '-europe' },
    { id: 'us', name: prefix + '-america' },
  ]
  const email = 'a'.repeat(63) + '@' + 'b'.repeat(63) + '.example.org'
  const member = { id: 'm', email, created_at: '', roles: [roles[0]] }
  const { userEvent } = renderWithProviders(
    <EditRolesModal organizationId="org" member={member} availableRoles={roles} onClose={jest.fn()} />
  )

  expect(screen.getByRole('heading', { name: `Edit ${email} roles` })).toBeInTheDocument()
  await userEvent.type(roleSelect(), 'america')
  expect(screen.getAllByRole('option')).toHaveLength(1)
  await userEvent.click(roleOption(roles[1].name))
  await userEvent.click(screen.getByRole('button', { name: 'Save roles' }))
  expect(mockSave).toHaveBeenCalledWith({ organizationId: 'org', userId: 'm', roleIds: ['eu', 'us'] })
})

it('keeps focus on the toggled role when switching between pointer and keyboard', async () => {
  // jsdom reports touch support, which makes react-select close the menu after a selection.
  const blurOnSelect = jest.replaceProperty(Select.defaultProps, 'blurInputOnSelect', false)
  try {
    const { userEvent } = renderEditor(9)
    const search = roleSelect()
    await userEvent.click(search)
    const role = roleOption('Role 9')
    await userEvent.hover(role)
    expect(search).toHaveAttribute('aria-activedescendant', role.id)
    await userEvent.click(role)
    expect(search).toHaveAttribute('aria-expanded', 'true')
    expect(roleOption('Role 9')).toHaveAttribute('aria-selected', 'true')
    expect(search).toHaveAttribute('aria-activedescendant', role.id)
    await userEvent.keyboard('{Enter}')
    expect(role).toHaveAttribute('aria-selected', 'false')
    expect(search).toHaveAttribute('aria-activedescendant', role.id)
    await userEvent.keyboard('{ArrowDown}{Enter}')
    expect(roleOption('Role 10')).toHaveAttribute('aria-selected', 'true')
  } finally {
    blurOnSelect.restore()
  }
})

it('selects a search result with Enter and commits it only on Save', async () => {
  const { close, userEvent } = renderEditor()
  await userEvent.type(roleSelect(), 'Role 5{Enter}')
  const save = screen.getByRole('button', { name: 'Save roles' })
  expect(save).toBeEnabled()
  expect(mockSave).not.toHaveBeenCalled()
  expect(close).not.toHaveBeenCalled()
  await userEvent.click(save)
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1))
})

it('locks all dismissal controls while saving and restores them after an error', async () => {
  let rejectSave!: (error: Error) => void
  mockSave.mockReturnValueOnce(
    new Promise((_resolve, reject) => {
      rejectSave = reject
    })
  )

  function Launcher() {
    const { openModal, closeModal } = useModal()
    const member = { id: 'm', email: 'alex@example.org', created_at: '', roles: [availableRoles[0]] }
    return (
      <button
        onClick={() =>
          openModal({
            content: (
              <EditRolesModal
                organizationId="org"
                member={member}
                availableRoles={availableRoles}
                onClose={closeModal}
              />
            ),
          })
        }
      >
        Edit
      </button>
    )
  }
  const { userEvent } = renderWithProviders(<Launcher />)
  await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
  await userEvent.click(roleSelect())
  await userEvent.click(roleOption('Role 5'))
  await userEvent.click(screen.getByRole('button', { name: 'Save roles' }))
  const cancel = screen.getByRole('button', { name: 'Cancel' })
  await waitFor(() => expect(cancel).toBeDisabled())
  await userEvent.click(cancel)
  await userEvent.keyboard('{Escape}')
  await userEvent.click(screen.getByTestId('overlay'))
  expect(screen.getByRole('dialog')).toBeInTheDocument()

  rejectSave(new Error('Network error'))
  await waitFor(() => expect(cancel).toBeEnabled())
  expect(screen.getByText('Role 5')).toBeInTheDocument()
  await userEvent.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

it('keeps checked roles across searches and retries the full selection', async () => {
  mockSave.mockRejectedValueOnce(new Error('Network error')).mockResolvedValueOnce(undefined)
  const { close, userEvent } = renderEditor()
  const save = screen.getByRole('button', { name: 'Save roles' })
  expect(save).toBeDisabled()
  const search = roleSelect()
  await userEvent.click(search)
  expect(roleOption('Role 0')).toHaveAttribute('aria-selected', 'true')
  await userEvent.type(search, 'Role 5')
  expect(screen.queryByRole('option', { name: 'Role 0' })).not.toBeInTheDocument()
  await userEvent.click(roleOption('Role 5'))
  await userEvent.click(search)
  expect(roleOption('Role 0')).toHaveAttribute('aria-selected', 'true')
  await userEvent.click(save)
  expect(mockSave).toHaveBeenCalledTimes(1)
  expect(mockSave).toHaveBeenCalledWith({ organizationId: 'org', userId: 'm', roleIds: ['0', '5'] })
  expect(close).not.toHaveBeenCalled()
  expect(screen.getByText('Role 5')).toBeInTheDocument()
  await userEvent.click(save)
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1))
})

it('requires at least one role and discards edits on Cancel', async () => {
  const { close, userEvent } = renderEditor()
  await userEvent.click(roleSelect())
  await userEvent.click(roleOption('Role 0'))
  expect(screen.getByRole('button', { name: 'Save roles' })).toBeDisabled()
  expect(screen.getByText('Select at least one role to save.')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(close).toHaveBeenCalled()
  expect(mockSave).not.toHaveBeenCalled()
})

it('allows replacing a role when all ten slots are in use', async () => {
  const { userEvent } = renderEditor(10)
  expect(screen.getByText('Deselect a role to choose another.')).toBeInTheDocument()
  await userEvent.click(roleSelect())
  expect(roleOption('Role 10')).toHaveAttribute('aria-disabled', 'true')
  await userEvent.click(roleOption('Role 0'))
  expect(screen.queryByText('Deselect a role to choose another.')).not.toBeInTheDocument()
  await userEvent.click(roleSelect())
  await userEvent.click(roleOption('Role 10'))
  await userEvent.click(roleSelect())
  expect(roleOption('Role 0')).toHaveAttribute('aria-disabled', 'true')
  await userEvent.click(screen.getByRole('button', { name: 'Save roles' }))
  expect(mockSave.mock.calls[0][0].roleIds).toEqual(availableRoles.slice(1).map(({ id }) => id))
})
