import { type InviteMember, type Member, type OrganizationAvailableRole } from 'qovery-typescript-axios'
import { MemberRoleEnum } from '@qovery/shared/enums'

export function getMemberRoles(member: Member | InviteMember, availableRoles: OrganizationAvailableRole[] = []) {
  if ('roles' in member && member.roles?.length) return member.roles

  const legacyName = member.role_name || member.role
  const match = availableRoles.find((role) =>
    member.role_id ? role.id === member.role_id : role.name.toLowerCase() === legacyName?.toLowerCase()
  )
  const name = match?.name || legacyName || member.role_id
  return name
    ? [{ id: member.role_id || match?.id, name: name.toUpperCase() === MemberRoleEnum.OWNER ? 'Owner' : name }]
    : []
}

export function isOrganizationOwner(member: Member, availableRoles: OrganizationAvailableRole[] | undefined) {
  return getMemberRoles(member, availableRoles).some((role) => role.name.toUpperCase() === MemberRoleEnum.OWNER)
}
