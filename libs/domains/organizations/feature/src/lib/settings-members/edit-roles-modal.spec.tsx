import { useModal } from '@qovery/shared/ui'
import { renderWithProviders, screen, waitFor } from '@qovery/shared/util-tests'
import { EditRolesModal } from './edit-roles-modal'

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

it('keeps unsaved changes when Enter is pressed in the search field', async () => {
  const { close, userEvent } = renderEditor()
  await userEvent.click(screen.getByRole('checkbox', { name: 'Role 5' }))
  const save = screen.getByRole('button', { name: 'Save roles' })
  expect(save).toBeEnabled()
  await userEvent.type(screen.getByRole('textbox'), 'Role 5{Enter}')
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
  await userEvent.click(screen.getByRole('checkbox', { name: 'Role 5' }))
  await userEvent.click(screen.getByRole('button', { name: 'Save roles' }))
  const cancel = screen.getByRole('button', { name: 'Cancel' })
  await waitFor(() => expect(cancel).toBeDisabled())
  await userEvent.click(cancel)
  await userEvent.keyboard('{Escape}')
  await userEvent.click(screen.getByTestId('overlay'))
  expect(screen.getByRole('dialog')).toBeInTheDocument()

  rejectSave(new Error('Network error'))
  await waitFor(() => expect(cancel).toBeEnabled())
  expect(screen.getByRole('checkbox', { name: 'Role 5' })).toBeChecked()
  await userEvent.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

it('keeps checked roles across searches and retries the full selection', async () => {
  mockSave.mockRejectedValueOnce(new Error('Network error')).mockResolvedValueOnce(undefined)
  const { close, userEvent } = renderEditor()
  const save = screen.getByRole('button', { name: 'Save roles' })
  expect(save).toBeDisabled()
  expect(screen.getByRole('checkbox', { name: 'Role 0' })).toBeChecked()
  const search = screen.getByRole('textbox')
  await userEvent.type(search, 'Role 5')
  expect(screen.queryByRole('checkbox', { name: 'Role 0' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('checkbox', { name: 'Role 5' }))
  await userEvent.clear(search)
  expect(screen.getByRole('checkbox', { name: 'Role 0' })).toBeChecked()
  await userEvent.click(save)
  expect(mockSave).toHaveBeenCalledTimes(1)
  expect(mockSave).toHaveBeenCalledWith({ organizationId: 'org', userId: 'm', roleIds: ['0', '5'] })
  expect(close).not.toHaveBeenCalled()
  expect(screen.getByRole('checkbox', { name: 'Role 5' })).toBeChecked()
  await userEvent.click(save)
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1))
})

it('requires at least one role and discards edits on Cancel', async () => {
  const { close, userEvent } = renderEditor()
  await userEvent.click(screen.getByRole('checkbox', { name: 'Role 0' }))
  expect(screen.getByRole('button', { name: 'Save roles' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(close).toHaveBeenCalled()
  expect(mockSave).not.toHaveBeenCalled()
})

it('allows replacing a role when all ten slots are in use', async () => {
  const { userEvent } = renderEditor(10)
  const extra = screen.getByRole('checkbox', { name: 'Role 10' })
  expect(extra).toBeDisabled()
  expect(screen.getByText(/remove a role to add another/i)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('checkbox', { name: 'Role 0' }))
  await userEvent.click(extra)
  expect(screen.getByRole('checkbox', { name: 'Role 0' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Save roles' }))
  expect(mockSave.mock.calls[0][0].roleIds).toEqual(availableRoles.slice(1).map(({ id }) => id))
})
