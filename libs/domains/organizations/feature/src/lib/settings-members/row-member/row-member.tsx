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
import { upperCaseFirstLetter } from '@qovery/shared/util-js'
import { getMemberRoles, isOrganizationOwner } from '../member-roles'
import { OverflowTooltip } from '../overflow-tooltip'
import { OwnerActions } from './owner-actions'

export type RowMemberProps = ({ member: Member; invite?: never } | { invite: InviteMember; member?: never }) & {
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
    member: activeMember,
    invite,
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

  const member = activeMember ?? invite
  const displayName = activeMember?.name || member.email
  const name = displayName.split(' ')
  const isOwner = activeMember && isOrganizationOwner(activeMember, availableRoles)
  const roles = getMemberRoles(member, availableRoles)
  const hasOverflow = roles.length > 3
  const visibleRoles = roles.slice(0, 3)
  const lastActivity = activeMember?.last_activity_at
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
        <div className="flex items-center px-4 py-1.5">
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
                src={activeMember?.profile_picture_url}
                fallback={
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-neutral-component">
                    {name[0]?.charAt(0).toUpperCase()}
                    {name[1]?.charAt(0).toUpperCase()}
                  </span>
                }
              />
            </Indicator>
          )}
          <OverflowTooltip
            className="ml-3 min-w-0 text-xs"
            content={
              <>
                {activeMember?.name && <span className="block">{activeMember.name}</span>}
                {member.email}
              </>
            }
          >
            {activeMember?.name && <span className="block truncate font-medium text-neutral">{activeMember.name}</span>}
            <span className="block truncate text-[11px] text-neutral-subtle">{member.email}</span>
          </OverflowTooltip>
        </div>
      </Table.Cell>
      <Table.Cell>
        <OverflowTooltip
          hasHiddenRoles={hasOverflow}
          className="flex w-fit max-w-full items-center gap-1"
          content={
            <ul>
              {roles.map((role) => (
                <li key={role.id || role.name}>{role.name}</li>
              ))}
            </ul>
          }
        >
          {visibleRoles.map((role) => (
            <Badge
              key={role.id || role.name}
              size="sm"
              variant="surface"
              className="min-w-0 shrink text-[11px] font-medium"
            >
              <span className="truncate">{role.name}</span>
            </Badge>
          ))}
          {hasOverflow && (
            <Badge size="sm" variant="surface" className="whitespace-nowrap text-[11px] font-medium">
              +{roles.length - visibleRoles.length}
            </Badge>
          )}
        </OverflowTooltip>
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
        {isOwner ? (
          <OwnerActions displayName={displayName} />
        ) : (
          <div className="flex items-center justify-end gap-1">
            {invite || userIsOwner ? (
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
                    <>
                      <DropdownMenu.Item
                        icon={<Icon iconName="pencil" iconStyle="regular" />}
                        onSelect={() => editMemberRole?.(member)}
                      >
                        Edit roles
                      </DropdownMenu.Item>
                      <DropdownMenu.Item
                        icon={<Icon iconName="right-left" iconStyle="regular" />}
                        onSelect={() => transferOwnership?.(member)}
                      >
                        Transfer ownership
                      </DropdownMenu.Item>
                    </>
                  )}
                </DropdownMenu.Content>
              </DropdownMenu.Root>
            ) : (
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
