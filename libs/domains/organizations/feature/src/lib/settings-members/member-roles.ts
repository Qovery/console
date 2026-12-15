import { type InviteMember, type Member, type OrganizationAvailableRole } from 'qovery-typescript-axios'
import { MemberRoleEnum } from '@qovery/shared/enums'

// q-core assigns these fixed IDs to its built-in organization roles.
const defaultRoleLabels = new Map([
  ['00000000-0000-0000-0000-000000000000', 'Owner'],
  ['11111111-1111-1111-1111-111111111111', 'Admin'],
  ['22222222-2222-2222-2222-222222222222', 'DevOps'],
  ['33333333-3333-3333-3333-333333333333', 'Billing'],
  ['44444444-4444-4444-4444-444444444444', 'Viewer'],
])

export function getRoleLabel({ id, name }: { id?: string; name: string }) {
  // The members endpoint labels the owner explicitly but may return the Admin role ID.
  if (name.toUpperCase() === MemberRoleEnum.OWNER) return 'Owner'
  if (id) return defaultRoleLabels.get(id) ?? name
  return Array.from(defaultRoleLabels.values()).find((label) => label.toLowerCase() === name.toLowerCase()) ?? name
}

export function getMemberRoles(member: Member | InviteMember, availableRoles: OrganizationAvailableRole[] = []) {
  if ('roles' in member && member.roles?.length)
    return member.roles.map((role) => ({ ...role, name: getRoleLabel(role) }))

  const legacyName = member.role_name || member.role
  const match = availableRoles.find((role) =>
    member.role_id ? role.id === member.role_id : role.name.toLowerCase() === legacyName?.toLowerCase()
  )
  const name =
    legacyName?.toUpperCase() === MemberRoleEnum.OWNER ? legacyName : match?.name || legacyName || member.role_id
  const id = member.role_id || match?.id
  return name ? [{ id, name: getRoleLabel({ id, name }) }] : []
}

export function isOrganizationOwner(member: Member, availableRoles: OrganizationAvailableRole[] | undefined) {
  return getMemberRoles(member, availableRoles).some((role) => role.name.toUpperCase() === MemberRoleEnum.OWNER)
}
