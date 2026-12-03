import { useAuth0 } from '@auth0/auth0-react'
import { useParams } from '@tanstack/react-router'
import {
  type SortingState,
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table'
import {
  type InviteMember,
  type InviteMemberRequest,
  type Member,
  type OrganizationAvailableRole,
} from 'qovery-typescript-axios'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { match } from 'ts-pattern'
import { useBillingPaywall } from '@qovery/shared/billing/feature'
import { SettingsHeading } from '@qovery/shared/console-shared'
import {
  Button,
  Callout,
  Icon,
  SETTINGS_HEADER_ACTION_CLASS_NAME,
  Section,
  Skeleton as SkeletonPrimitive,
  TableFilter,
  TablePrimitives,
  Truncate,
  useModal,
  useModalConfirmation,
} from '@qovery/shared/ui'
import { useDocumentTitle, useSupportChat } from '@qovery/shared/util-hooks'
import { pluralize } from '@qovery/shared/util-js'
import { type SerializedError } from '@qovery/shared/utils'
import { useAvailableRoles } from '../hooks/use-available-roles/use-available-roles'
import { useCreateInviteMember } from '../hooks/use-create-invite-member/use-create-invite-member'
import { useDeleteInviteMember } from '../hooks/use-delete-invite-member/use-delete-invite-member'
import { useDeleteMember } from '../hooks/use-delete-member/use-delete-member'
import { useInviteMembers } from '../hooks/use-invite-members/use-invite-members'
import { useMembers } from '../hooks/use-members/use-members'
import { useOrganizations } from '../hooks/use-organizations/use-organizations'
import { useTransferOwnershipMemberRole } from '../hooks/use-transfer-ownership-member-role/use-transfer-ownership-member-role'
import CreateModal from './create-modal/create-modal'
import { EditRolesModal } from './edit-roles-modal'
import { getMemberRoles, isOrganizationOwner } from './member-roles'
import RowMember from './row-member/row-member'

const { Table } = TablePrimitives

const memberColumnHelper = createColumnHelper<Member>()
const inviteColumnHelper = createColumnHelper<InviteMember>()

const memberTableClass = 'w-full min-w-[960px] table-fixed [&_td]:h-12'
const columnWidths = ['33%', 'auto', '160px', '144px', '120px']

const Skeleton = () => {
  return (
    <Table.Root className={memberTableClass}>
      <Table.Header>
        <Table.Row className="divide-x divide-neutral text-xs">
          {columnWidths.map((width, index) => (
            <Table.ColumnHeaderCell key={width} style={{ width }} className="h-9 text-neutral-subtle last:text-right">
              <SkeletonPrimitive height={16} width={index === 0 ? 140 : 72} show={true} />
            </Table.ColumnHeaderCell>
          ))}
        </Table.Row>
      </Table.Header>
      <Table.Body className="divide-y divide-neutral">
        {Array.from({ length: 20 }).map((_, rowIndex) => (
          <Table.Row key={rowIndex} className="divide-x divide-neutral">
            <Table.Cell className="px-0">
              <div className="flex h-full items-center justify-between pr-4">
                <div className="flex items-center px-4 py-1.5">
                  <SkeletonPrimitive className="shrink-0" width={32} height={32} rounded show={true} />
                  <div className="ml-3 flex flex-col gap-1">
                    <SkeletonPrimitive width={120} height={16} show={true} />
                    <SkeletonPrimitive width={100} height={16} show={true} />
                  </div>
                </div>
              </div>
            </Table.Cell>
            <Table.Cell className="px-4">
              <SkeletonPrimitive className="shrink-0" width={88} height={20} show={true} />
            </Table.Cell>
            <Table.Cell className="px-4">
              <SkeletonPrimitive className="shrink-0" width={64} height={16} show={true} />
            </Table.Cell>
            <Table.Cell className="px-4">
              <SkeletonPrimitive className="shrink-0" width={64} height={16} show={true} />
            </Table.Cell>
            <Table.Cell>
              <div className="flex justify-end gap-1">
                <SkeletonPrimitive width={28} height={28} show />
                <SkeletonPrimitive width={28} height={28} show />
              </div>
            </Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  )
}

interface MembersTableProps {
  editMemberRole: (member: Member) => void
  deleteMember: (userId: string) => void
  deleteInviteMember: (inviteId: string) => void
  resendInvite: (inviteId: string, data: InviteMemberRequest) => void
  transferOwnership: (user: Member) => void
  members?: Member[]
  inviteMembers?: InviteMember[]
  availableRoles?: OrganizationAvailableRole[]
  userId?: string
}

interface MembersTableWithDataProps extends Omit<MembersTableProps, 'members' | 'inviteMembers' | 'availableRoles'> {
  organizationId: string
}

const MembersTable = (props: MembersTableProps) => {
  const {
    members = [],
    inviteMembers = [],
    deleteInviteMember,
    availableRoles,
    editMemberRole,
    deleteMember,
    transferOwnership,
    userId,
    resendInvite,
  } = props

  const membersCountLabel = `${pluralize(members.length, 'Member', 'Members')} (${members.length})`

  const memberColumns = useMemo(
    () => [
      memberColumnHelper.display({
        id: 'member',
        header: 'Member',
      }),
      memberColumnHelper.accessor((member) => getMemberRoles(member, availableRoles).map(({ name }) => name), {
        id: 'roles',
        getUniqueValues: (member) => getMemberRoles(member, availableRoles).map(({ name }) => name),
        header: 'Roles',
        enableColumnFilter: true,
        enableSorting: false,
        filterFn: 'arrIncludesSome',
        meta: { customFilterValue: ({ filterValue }) => <Truncate text={filterValue.join(', ')} truncateLimit={18} /> },
      }),
      memberColumnHelper.accessor(
        (member) => (member.last_activity_at ? new Date(member.last_activity_at).getTime() : 0),
        {
          id: 'last_activity_at',
          header: 'Last activity',
          enableColumnFilter: false,
          enableSorting: true,
        }
      ),
      memberColumnHelper.accessor((member) => new Date(member.created_at).getTime(), {
        id: 'created_at',
        header: 'Member since',
        enableColumnFilter: false,
        enableSorting: true,
      }),
      memberColumnHelper.display({ id: 'actions', header: 'Actions' }),
    ],
    [availableRoles]
  )

  const inviteColumns = useMemo(
    () => [
      inviteColumnHelper.display({
        id: 'invite_member',
        header: 'Pending members',
      }),
      inviteColumnHelper.display({
        id: 'invite_roles',
        header: 'Roles',
      }),
      inviteColumnHelper.display({
        id: 'invite_status',
        header: 'Status',
      }),
      inviteColumnHelper.accessor((member) => new Date(member.created_at).getTime(), {
        id: 'created_at',
        header: 'Sent since',
        enableColumnFilter: false,
        enableSorting: true,
      }),
      inviteColumnHelper.display({ id: 'actions', header: 'Actions' }),
    ],
    []
  )

  const [memberSorting, setMemberSorting] = useState<SortingState>([])
  const [inviteSorting, setInviteSorting] = useState<SortingState>([])

  const membersWithOwnerFirst = useMemo(() => {
    const index = members.findIndex((member) => isOrganizationOwner(member, availableRoles))
    if (index <= 0) return members
    return [members[index], ...members.slice(0, index), ...members.slice(index + 1)]
  }, [members, availableRoles])

  const membersTable = useReactTable({
    data: membersWithOwnerFirst,
    columns: memberColumns,
    state: {
      sorting: memberSorting,
    },
    onSortingChange: setMemberSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
    // https://github.com/TanStack/table/discussions/3192#discussioncomment-6458134
    defaultColumn: {
      minSize: 0,
      size: Number.MAX_SAFE_INTEGER,
      maxSize: Number.MAX_SAFE_INTEGER,
    },
  })

  const inviteTable = useReactTable({
    data: inviteMembers,
    columns: inviteColumns,
    state: {
      sorting: inviteSorting,
    },
    onSortingChange: setInviteSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    // https://github.com/TanStack/table/discussions/3192#discussioncomment-6458134
    defaultColumn: {
      minSize: 0,
      size: Number.MAX_SAFE_INTEGER,
      maxSize: Number.MAX_SAFE_INTEGER,
    },
  })

  const currentMember = members.find((member) => member.id === userId)
  const userIsOwner = Boolean(currentMember && isOrganizationOwner(currentMember, availableRoles))

  return (
    <>
      <Table.Root className={memberTableClass}>
        <Table.Header>
          {membersTable.getHeaderGroups().map((headerGroup) => (
            <Table.Row key={headerGroup.id} className="divide-x divide-neutral text-xs">
              {headerGroup.headers.map((header, index) => (
                <Table.ColumnHeaderCell
                  key={header.id}
                  style={{ width: columnWidths[index] }}
                  className="h-9 text-neutral-subtle last:text-right"
                >
                  {header.isPlaceholder ? null : index === 0 ? (
                    membersCountLabel
                  ) : header.column.getCanFilter() ? (
                    <TableFilter column={header.column} />
                  ) : header.column.getCanSort() ? (
                    <button
                      type="button"
                      className="flex items-center gap-1"
                      onClick={header.column.getToggleSortingHandler()}
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      {match(header.column.getIsSorted())
                        .with('asc', () => <Icon className="text-xs" iconName="arrow-down" />)
                        .with('desc', () => <Icon className="text-xs" iconName="arrow-up" />)
                        .with(false, () => null)
                        .exhaustive()}
                    </button>
                  ) : (
                    flexRender(header.column.columnDef.header, header.getContext())
                  )}
                </Table.ColumnHeaderCell>
              ))}
            </Table.Row>
          ))}
        </Table.Header>
        <Table.Body className="divide-y divide-neutral">
          {membersTable.getRowModel().rows.map((row) => (
            <RowMember
              key={row.original.id}
              userIsOwner={userIsOwner}
              transferCandidates={
                userIsOwner && row.original.id === userId ? members.filter(({ id }) => id !== userId) : undefined
              }
              member={row.original}
              availableRoles={availableRoles}
              editMemberRole={editMemberRole}
              transferOwnership={transferOwnership}
              deleteMember={deleteMember}
            />
          ))}
        </Table.Body>
      </Table.Root>
      {inviteMembers.length > 0 && (
        <Table.Root className={memberTableClass}>
          <Table.Header>
            {inviteTable.getHeaderGroups().map((headerGroup) => (
              <Table.Row key={headerGroup.id} className="divide-x divide-neutral text-xs">
                {headerGroup.headers.map((header, index) => (
                  <Table.ColumnHeaderCell
                    key={header.id}
                    style={{ width: columnWidths[index] }}
                    className="h-9 text-neutral-subtle last:text-right"
                  >
                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
                      <button
                        type="button"
                        className="flex items-center gap-1"
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {match(header.column.getIsSorted())
                          .with('asc', () => <Icon className="text-xs" iconName="arrow-down" />)
                          .with('desc', () => <Icon className="text-xs" iconName="arrow-up" />)
                          .with(false, () => null)
                          .exhaustive()}
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </Table.ColumnHeaderCell>
                ))}
              </Table.Row>
            ))}
          </Table.Header>
          <Table.Body className="divide-y divide-neutral">
            {inviteTable.getRowModel().rows.map((row) => (
              <RowMember
                key={row.original.id}
                invite={row.original}
                availableRoles={availableRoles}
                deleteInviteMember={deleteInviteMember}
                resendInvite={resendInvite}
              />
            ))}
          </Table.Body>
        </Table.Root>
      )}
    </>
  )
}

const MembersTableWithData = ({
  organizationId,
  editMemberRole,
  deleteMember,
  deleteInviteMember,
  resendInvite,
  transferOwnership,
  userId,
}: MembersTableWithDataProps) => {
  const { data: members = [] } = useMembers({ organizationId, suspense: true })
  const { data: inviteMembers = [] } = useInviteMembers({ organizationId, suspense: true })
  const { data: availableRoles = [] } = useAvailableRoles({ organizationId, suspense: true })

  return (
    <MembersTable
      members={members}
      inviteMembers={inviteMembers}
      availableRoles={availableRoles}
      editMemberRole={editMemberRole}
      deleteMember={deleteMember}
      deleteInviteMember={deleteInviteMember}
      resendInvite={resendInvite}
      transferOwnership={transferOwnership}
      userId={userId}
    />
  )
}

export function SettingsMembers() {
  useDocumentTitle('Members - Organization settings')
  const { organizationId = '' } = useParams({ strict: false })
  const hasPreviousRequestFailed = useRef<boolean>(false)

  const { error: membersError, isSuccess: isSuccessMembers } = useMembers({ organizationId })
  const { data: availableRoles = [] } = useAvailableRoles({ organizationId })
  const { data: organizations } = useOrganizations()
  const organization = organizations?.find(({ id }) => id === organizationId)

  // Members of organizations with an enterprise connection are provisioned through SSO
  const hasEnterpriseConnection = organization?.has_enterprise_connection ?? false
  const canAddMember = organization !== undefined && !hasEnterpriseConnection

  const hasPermissionError = (membersError as SerializedError)?.response?.status === 403
  const shouldShowPermissionError = hasPermissionError || hasPreviousRequestFailed.current
  const { mutateAsync: deleteMember } = useDeleteMember()
  const { mutateAsync: deleteInviteMember } = useDeleteInviteMember()
  const { mutateAsync: transferOwnershipMemberRole } = useTransferOwnershipMemberRole()
  const { mutateAsync: createInviteMember } = useCreateInviteMember()

  const { user } = useAuth0()

  const { openModal, closeModal } = useModal()

  const { openModalConfirmation } = useModalConfirmation()
  const { showChat } = useSupportChat()
  // Every seat of the plan in use: Add member opens the full-page paywall instead of the invite.
  const paywall = useBillingPaywall(
    organizationId,
    { actions: ['member.invite'] },
    { onContactSales: showChat, variant: 'page' }
  )
  const isInviteLocked = paywall.locked('member.invite')

  const onClickEditMemberRole = (member: Member) => {
    openModal({
      content: (
        <EditRolesModal
          member={member}
          organizationId={organizationId}
          availableRoles={availableRoles}
          onClose={closeModal}
        />
      ),
      options: { fakeModal: true },
    })
  }

  const onClickDeleteMember = async (userId: string) => {
    try {
      await deleteMember({ organizationId, userId })
    } catch (error) {
      console.error(error)
    }
  }

  const onClickRevokeMemberInvite = async (inviteId: string) => {
    try {
      await deleteInviteMember({ organizationId, inviteId })
    } catch (error) {
      console.error(error)
    }
  }

  const onClickTransferOwnership = (user: Member) => {
    openModalConfirmation({
      title: 'Confirm ownership transfer',
      description: user.name ? 'Confirm by entering the member name' : 'Confirm by entering the member email',
      name: user.name || user.email,
      action: () => transferOwnershipMemberRole({ organizationId, userId: user.id }),
    })
  }

  const onClickResendInvite = async (inviteId: string, data: InviteMemberRequest) => {
    try {
      await deleteInviteMember({ organizationId, inviteId })
      await createInviteMember({ organizationId, inviteMemberRequest: data })
    } catch (error) {
      console.error(error)
    }
  }

  // A seat left: the intro first when one is due, then the invite. No seat left: the paywall.
  const onAddMember = () =>
    paywall.proceed('member.invite', () =>
      openModal({
        content: <CreateModal organizationId={organizationId} onClose={closeModal} availableRoles={availableRoles} />,
        options: {
          fakeModal: true,
        },
      })
    )

  useEffect(() => {
    if (isSuccessMembers) {
      hasPreviousRequestFailed.current = false
    }

    if (hasPermissionError) {
      hasPreviousRequestFailed.current = true
    }
  }, [hasPermissionError, isSuccessMembers])

  return (
    <div className="w-full">
      <Section className="px-4 pb-32 pt-6 md:px-8">
        <div className="relative">
          <SettingsHeading
            title="Manage your team"
            description={
              hasEnterpriseConnection
                ? 'This section allows you to manage the members of your organization and assign roles to each of them. Members are added automatically from your Identity Provider at first login. Deleted members from your Identity Provider must be manually removed here.'
                : 'This section allows you to manage the members of your organization (add / remove) and assign roles to each of them. You can invite someone to join your organization via email.'
            }
          />

          {canAddMember && (
            <Button
              className={SETTINGS_HEADER_ACTION_CLASS_NAME}
              size="md"
              disabled={paywall.pending}
              onClick={onAddMember}
            >
              <Icon iconName={isInviteLocked ? 'lock' : 'circle-plus'} iconStyle="regular" />
              Add member
            </Button>
          )}
          {paywall.element}
        </div>
        {shouldShowPermissionError && (
          <Callout.Root color="yellow" className="mb-8">
            <Callout.Icon>
              <Icon iconName="circle-info" iconStyle="regular" />
            </Callout.Icon>
            <Callout.Text>
              <Callout.TextHeading>Permission denied</Callout.TextHeading>
              <Callout.TextDescription>
                You do not have the permission to view other members. Please contact your organization administrator.
              </Callout.TextDescription>
            </Callout.Text>
          </Callout.Root>
        )}
        <div className="flex flex-col gap-6">
          <Suspense fallback={<Skeleton />}>
            <MembersTableWithData
              organizationId={organizationId}
              userId={user?.sub}
              editMemberRole={onClickEditMemberRole}
              transferOwnership={onClickTransferOwnership}
              deleteMember={onClickDeleteMember}
              deleteInviteMember={onClickRevokeMemberInvite}
              resendInvite={onClickResendInvite}
            />
          </Suspense>
        </div>
      </Section>
    </div>
  )
}
