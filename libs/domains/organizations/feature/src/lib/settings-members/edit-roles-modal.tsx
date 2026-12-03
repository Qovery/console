import { type Member, type OrganizationAvailableRole } from 'qovery-typescript-axios'
import { useState } from 'react'
import { FormProvider, useController, useForm } from 'react-hook-form'
import { MemberRoleEnum } from '@qovery/shared/enums'
import { Checkbox, InputText, ModalCrud, useModal } from '@qovery/shared/ui'
import { useEditMemberRole } from '../hooks/use-edit-member-role/use-edit-member-role'
import { getMemberRoles } from './member-roles'

const MAX_ROLES = 10

interface EditRolesModalProps {
  member: Member
  organizationId: string
  availableRoles: OrganizationAvailableRole[]
  onClose: () => void
}

export function EditRolesModal({ member, organizationId, availableRoles, onClose }: EditRolesModalProps) {
  const assigned = getMemberRoles(member, availableRoles)
  const initialIds = assigned.flatMap(({ id }) => (id ? [id] : []))
  const methods = useForm({ defaultValues: { roleIds: initialIds }, mode: 'onChange' })
  const { isSubmitting } = methods.formState
  const { field } = useController({ name: 'roleIds', control: methods.control })
  const selected = field.value
  const changed = selected.length !== initialIds.length || selected.some((id) => !initialIds.includes(id))
  const [search, setSearch] = useState('')
  const { mutateAsync: saveRoles } = useEditMemberRole()
  const { setModalDismissible } = useModal()
  const options = new Map(availableRoles.map((role) => [role.id, role.name]))
  for (const role of assigned) {
    if (role.id) options.set(role.id, role.name)
  }
  const visible = Array.from(options).filter(
    ([, name]) =>
      name.toUpperCase() !== MemberRoleEnum.OWNER && name.toLowerCase().includes(search.trim().toLowerCase())
  )
  const atLimit = selected.length >= MAX_ROLES
  const canSave = changed && selected.length > 0 && selected.length <= MAX_ROLES

  const submit = methods.handleSubmit(async ({ roleIds }) => {
    if (!canSave || isSubmitting) return
    setModalDismissible(false)
    try {
      await saveRoles({ organizationId, userId: member.id, roleIds })
    } catch {
      // The mutation displays the API error. Keep the selection for retry.
      return
    } finally {
      setModalDismissible(true)
    }
    onClose()
  })

  return (
    <FormProvider {...methods}>
      <ModalCrud
        title="Edit roles"
        description={member.name || member.email}
        onClose={onClose}
        onSubmit={submit}
        submitLabel="Save roles"
        submitDisabled={!canSave || isSubmitting}
        cancelDisabled={isSubmitting}
        loading={isSubmitting}
      >
        <div
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.preventDefault()
          }}
        >
          <InputText
            name="search"
            label="Search roles"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <fieldset disabled={isSubmitting} className="mt-3 max-h-64 overflow-y-auto rounded border border-neutral p-1">
          <legend className="sr-only">Member roles</legend>
          {visible.map(([id, name]) => {
            const checked = selected.includes(id)
            const disabled = !checked && atLimit
            return (
              <label
                key={id}
                className="flex items-center gap-3 rounded px-3 py-2 text-sm text-neutral hover:bg-surface-neutral-subtle has-[:disabled]:text-neutral-disabled"
              >
                <Checkbox
                  checked={checked}
                  disabled={disabled || isSubmitting}
                  onCheckedChange={() =>
                    field.onChange(checked ? selected.filter((value) => value !== id) : [...selected, id])
                  }
                />
                <span className="min-w-0 break-words">{name}</span>
              </label>
            )
          })}
          {!visible.length && <p className="p-3 text-sm text-neutral-subtle">No roles found.</p>}
        </fieldset>
        <p aria-live="polite" className="mt-2 text-xs text-neutral-subtle">
          {atLimit ? '10 roles selected. Remove a role to add another.' : 'Select between 1 and 10 roles.'}
        </p>
      </ModalCrud>
    </FormProvider>
  )
}
