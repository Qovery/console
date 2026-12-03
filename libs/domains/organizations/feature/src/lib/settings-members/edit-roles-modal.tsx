import { type Member, type OrganizationAvailableRole } from 'qovery-typescript-axios'
import { FormProvider, useController, useForm } from 'react-hook-form'
import { MemberRoleEnum } from '@qovery/shared/enums'
import { Avatar, InputSelect, ModalCrud, useModal } from '@qovery/shared/ui'
import { useEditMemberRole } from '../hooks/use-edit-member-role/use-edit-member-role'
import { getMemberRoles, getRoleLabel } from './member-roles'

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
  const { mutateAsync: saveRoles } = useEditMemberRole()
  const { setModalDismissible } = useModal()
  const roleLabels = new Map<string, string>()
  for (const role of assigned) {
    if (role.id) roleLabels.set(role.id, role.name)
  }
  for (const role of availableRoles) {
    if (!roleLabels.has(role.id)) roleLabels.set(role.id, getRoleLabel(role))
  }
  const options = Array.from(roleLabels)
    .filter(([, label]) => label.toUpperCase() !== MemberRoleEnum.OWNER)
    .map(([value, label]) => ({ value, label, isDisabled: selected.length >= MAX_ROLES && !selected.includes(value) }))
  const displayName = member.name || member.email
  const initials = displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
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
        onClose={onClose}
        onSubmit={submit}
        submitLabel="Save roles"
        submitDisabled={!canSave || isSubmitting}
        cancelDisabled={isSubmitting}
        loading={isSubmitting}
      >
        <div className="mb-4 flex items-center gap-3">
          <Avatar
            size="sm"
            src={member.profile_picture_url}
            alt=""
            className="bg-surface-neutral-component text-sm font-medium text-neutral"
            fallback={<span aria-hidden="true">{initials}</span>}
          />
          <div className="min-w-0">
            <p className="break-words text-sm font-medium text-neutral">{displayName}</p>
            {member.email !== displayName && <p className="break-words text-sm text-neutral-subtle">{member.email}</p>}
          </div>
        </div>
        <div
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.preventDefault()
          }}
        >
          <InputSelect
            label="Roles"
            options={options}
            value={selected}
            onChange={field.onChange}
            disabled={isSubmitting}
            isMulti
            isSearchable
            portal
          />
        </div>
      </ModalCrud>
    </FormProvider>
  )
}
