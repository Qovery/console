import {
  type InviteMember,
  type InviteMemberRequest,
  type Member,
  type OrganizationAvailableRole,
} from 'qovery-typescript-axios'
import { IconEnum } from '@qovery/shared/enums'
import {
  Avatar,
  Badge,
  Button,
  DropdownMenu,
  Icon,
  Indicator,
  TablePrimitives,
  Tooltip,
  toast,
  useModalConfirmation,
} from '@qovery/shared/ui'
import { dateMediumLocalFormat, dateUTCString, timeAgo } from '@qovery/shared/util-dates'
import { useCopyToClipboard } from '@qovery/shared/util-hooks'
import { pluralize, upperCaseFirstLetter } from '@qovery/shared/util-js'
import { getMemberRoles, isOrganizationOwner } from '../member-roles'

export interface RowMemberProps {
  member: Member | InviteMember
  transferOwnership?: (user: Member) => void
  editMemberRole?: (member: Member) => void
  deleteMember?: (userId: string) => void
  deleteInviteMember?: (inviteId: string) => void
  resendInvite?: (inviteId: string, data: InviteMemberRequest) => void
  availableRoles?: OrganizationAvailableRole[]
  userIsOwner?: boolean
}

const { Table } = TablePrimitives

const getProviderIcon = (id: string): IconEnum | undefined => {
  if (id.toUpperCase().includes('GITHUB')) {
    return IconEnum.GITHUB
  } else if (id.toUpperCase().includes('GITLAB')) {
    return IconEnum.GITLAB
  } else if (id.toUpperCase().includes('BITBUCKET')) {
    return IconEnum.BITBUCKET
  } else if (id.toUpperCase().includes('GOOGLE')) {
    return IconEnum.GOOGLE
  } else if (id.toUpperCase().includes('WINDOWSLIVE')) {
    return IconEnum.MICROSOFT
  } else {
    return undefined
  }
}

export function RowMember(props: RowMemberProps) {
  const {
    member,
    availableRoles,
    editMemberRole,
    deleteMember,
    deleteInviteMember,
    transferOwnership,
    resendInvite,
    userIsOwner,
  } = props

  const [, copyToClipboard] = useCopyToClipboard()
  const { openModalConfirmation } = useModalConfirmation()

  const invite = 'invitation_status' in member ? member : undefined
  const displayName = ('name' in member && member.name) || member.email
  const name = displayName.split(' ')
  const isOwner = !invite && isOrganizationOwner(member, availableRoles)
  const roles = getMemberRoles(member, availableRoles)
  const hiddenRoles = roles.slice(3)
  const lastActivity = 'last_activity_at' in member ? member.last_activity_at : undefined
  const removeLabel = invite ? 'Revoke invite' : 'Remove member'

  const confirmRemoval = () =>
    openModalConfirmation({
      title: invite ? 'Confirm to remove this invite' : 'Confirm to remove this member',
      confirmationMethod: 'action',
      name: displayName,
      action: () => (invite ? deleteInviteMember?.(invite.id) : deleteMember?.(member.id)),
    })

  return (
    <Table.Row className="divide-x divide-neutral">
      <Table.Cell className="px-0">
        <div className="flex items-center px-4 py-3">
          {name && (
            <Indicator
              className="bottom-1 right-1"
              side="bottom"
              content={
                getProviderIcon(member.id) && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-surface-neutral">
                    <Icon name={getProviderIcon(member.id)} className="p-0.5 text-base" width={20} height={20} />
                  </span>
                )
              }
            >
              <Avatar
                size="sm"
                radius="full"
                src={(member as Member).profile_picture_url}
                fallback={
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-neutral-component">
                    {name[0]?.charAt(0).toUpperCase()}
                    {name[1]?.charAt(0).toUpperCase()}
                  </span>
                }
              />
            </Indicator>
          )}
          <div className="ml-3 truncate text-xs">
            {'name' in member && member.name && <p className="mb-1 truncate font-medium text-neutral">{member.name}</p>}
            <span className="truncate text-neutral-subtle">{member.email}</span>
          </div>
        </div>
      </Table.Cell>
      <Table.Cell>
        <div className="flex items-center gap-1">
          {roles.slice(0, 3).map((role) => (
            <Tooltip key={role.id || role.name} content={role.name} classNameContent="max-w-xs break-words">
              <Badge size="sm" variant="surface" className="min-w-0 shrink" tabIndex={0}>
                <span className="truncate">{role.name}</span>
              </Badge>
            </Tooltip>
          ))}
          {hiddenRoles.length > 0 && (
            <Tooltip
              content={
                <ul>
                  {hiddenRoles.map((role) => (
                    <li key={role.id || role.name}>{role.name}</li>
                  ))}
                </ul>
              }
              classNameContent="max-w-xs break-words"
            >
              <Badge size="sm" variant="surface" className="relative" tabIndex={0}>
                <span aria-hidden="true">+{hiddenRoles.length}</span>
                <span className="sr-only">
                  {hiddenRoles.length} more {pluralize(hiddenRoles.length, 'role')}
                </span>
              </Badge>
            </Tooltip>
          )}
        </div>
      </Table.Cell>
      <Table.Cell className="whitespace-nowrap text-xs text-neutral">
        {invite ? (
          upperCaseFirstLetter(invite.invitation_status)
        ) : lastActivity ? (
          <Tooltip content={dateUTCString(lastActivity)}>
            <span data-testid="last-activity">{timeAgo(new Date(lastActivity))} ago</span>
          </Tooltip>
        ) : (
          '—'
        )}
      </Table.Cell>
      <Table.Cell className="whitespace-nowrap text-xs text-neutral">
        <Tooltip content={dateUTCString(member.created_at)}>
          <span data-testid="created-at">{dateMediumLocalFormat(member.created_at)}</span>
        </Tooltip>
      </Table.Cell>
      <Table.Cell>
        {!isOwner && (
          <div className="flex items-center justify-end gap-1">
            {(invite || userIsOwner) && (
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <Button
                    type="button"
                    aria-label={(invite ? 'Invite actions for ' : 'Member actions for ') + displayName}
                    variant="outline"
                    color="neutral"
                    size="sm"
                    iconOnly
                  >
                    <Icon iconName="ellipsis-v" />
                  </Button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Content align="end">
                  {invite ? (
                    <>
                      <DropdownMenu.Item
                        icon={<Icon iconName="paper-plane" />}
                        onSelect={() => resendInvite?.(invite.id, { email: invite.email, role_id: invite.role_id })}
                      >
                        Resend invite
                      </DropdownMenu.Item>
                      <DropdownMenu.Item
                        icon={<Icon iconName="copy" />}
                        onSelect={() => {
                          copyToClipboard(invite.invitation_link)
                          toast('success', 'Copied to your clipboard!')
                        }}
                      >
                        Copy invitation link
                      </DropdownMenu.Item>
                    </>
                  ) : (
                    <DropdownMenu.Item
                      icon={<Icon iconName="right-left" iconStyle="regular" />}
                      onSelect={() => transferOwnership?.(member)}
                    >
                      Transfer ownership
                    </DropdownMenu.Item>
                  )}
                </DropdownMenu.Content>
              </DropdownMenu.Root>
            )}
            {!invite && (
              <Tooltip content="Edit roles">
                <Button
                  type="button"
                  aria-label={'Edit roles for ' + displayName}
                  variant="outline"
                  color="neutral"
                  size="sm"
                  iconOnly
                  onClick={() => editMemberRole?.(member)}
                >
                  <Icon iconName="pencil" iconStyle="regular" />
                </Button>
              </Tooltip>
            )}
            <Tooltip content={removeLabel}>
              <Button
                type="button"
                aria-label={removeLabel + ' ' + displayName}
                variant="outline"
                color="red"
                size="sm"
                iconOnly
                onClick={confirmRemoval}
              >
                <Icon iconName="trash" iconStyle="regular" />
              </Button>
            </Tooltip>
          </div>
        )}
      </Table.Cell>
    </Table.Row>
  )
}

export default RowMember
