import { type Member, type OrganizationAvailableRole } from 'qovery-typescript-axios'
import { useMemo } from 'react'
import { FormProvider, useController, useForm } from 'react-hook-form'
import { MemberRoleEnum } from '@qovery/shared/enums'
import { InputSelect, ModalCrud, useModal } from '@qovery/shared/ui'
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
  const displayName = member.name?.trim() || member.email
  const { initialIds, roleLabels, roleOptions } = useMemo(() => {
    const assigned = getMemberRoles(member, availableRoles)
    const roleLabels = new Map<string, string>()
    for (const role of assigned) {
      if (role.id) roleLabels.set(role.id, role.name)
    }
    for (const role of availableRoles) {
      if (!roleLabels.has(role.id)) roleLabels.set(role.id, getRoleLabel(role))
    }
    return {
      initialIds: assigned.flatMap(({ id }) => (id ? [id] : [])),
      roleLabels,
      roleOptions: Array.from(roleLabels)
        .filter(([, label]) => label.toUpperCase() !== MemberRoleEnum.OWNER)
        .map(([value, label]) => ({ value, label, isDisabled: false })),
    }
  }, [member, availableRoles])
  const methods = useForm({ defaultValues: { roleIds: initialIds }, mode: 'onChange' })
  const { isSubmitting } = methods.formState
  const { field } = useController({ name: 'roleIds', control: methods.control })
  const selected = field.value
  const changed = selected.length !== initialIds.length || selected.some((id) => !initialIds.includes(id))
  const { setModalDismissible } = useModal()
  const { mutateAsync: saveRoles } = useEditMemberRole(roleLabels)
  // react-select keeps the focused option by reference when a selection changes.
  const options =
    selected.length >= MAX_ROLES
      ? roleOptions.map((option) => (selected.includes(option.value) ? option : { ...option, isDisabled: true }))
      : roleOptions
  const canSave = changed && selected.length > 0 && selected.length <= MAX_ROLES
  const selectionHint = !selected.length
    ? 'Select at least one role to save.'
    : options.some((option) => option.isDisabled)
      ? 'Deselect a role to choose another.'
      : undefined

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
        title={
          <span className="flex items-baseline gap-1.5 pr-8" title={displayName}>
            Edit <span className="truncate">{displayName}</span> roles
          </span>
        }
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
          <InputSelect
            label="Roles"
            hint={selectionHint}
            wrapOptionLabels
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
